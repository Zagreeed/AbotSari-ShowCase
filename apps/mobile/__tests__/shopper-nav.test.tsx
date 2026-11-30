import {
  render,
  screen,
  fireEvent,
  within,
} from '@testing-library/react-native';
import { Bell, ClipboardText, House, User } from 'phosphor-react-native';
import {
  ShopperNav,
  type ShopperDestination,
  type ShopperDestinationKey,
} from '@/features/discovery/shopper-nav';
import { measure } from '../scripts/measure-text';

const press = { home: jest.fn(), bookings: jest.fn(), profile: jest.fn() };
const destinations: ShopperDestination[] = [
  { key: 'home', label: 'Home', Icon: House, onPress: press.home },
  {
    key: 'bookings',
    label: 'Bookings',
    Icon: ClipboardText,
    onPress: press.bookings,
  },
  {
    key: 'alerts',
    label: 'Alerts',
    Icon: Bell,
    unavailableHint: 'Alerts are not available yet.',
  },
  { key: 'profile', label: 'Profile', Icon: User, onPress: press.profile },
];
const names = ['Home', 'Bookings', 'Alerts', 'Profile'];

const show = (active: ShopperDestinationKey = 'home') =>
  render(<ShopperNav destinations={destinations} active={active} />);

beforeEach(() => jest.clearAllMocks());

it('names every destination even though only the selected one shows text', () => {
  show('bookings');
  for (const name of names)
    expect(screen.getByRole('button', { name })).toBeOnTheScreen();
  // The label is the accessible name, so it must not disappear with the visible text.
  expect(screen.getByText('Bookings')).toBeOnTheScreen();
  for (const hidden of ['Home', 'Alerts', 'Profile'])
    expect(screen.queryByText(hidden)).toBeNull();
});

it.each(['home', 'bookings', 'profile'] as const)(
  'marks only %s selected',
  (active) => {
    show(active);
    const selected = names.filter(
      (name) =>
        screen.getByRole('button', { name }).props.accessibilityState?.selected,
    );
    expect(selected).toEqual([
      destinations.find((d) => d.key === active)!.label,
    ]);
  },
);

it('disables Alerts and says why, rather than failing silently', () => {
  show();
  const alerts = screen.getByRole('button', { name: 'Alerts' });
  expect(alerts).toBeDisabled();
  expect(alerts).toHaveProp(
    'accessibilityHint',
    'Alerts are not available yet.',
  );
  fireEvent.press(alerts);
  expect(press.home).not.toHaveBeenCalled();
});

it('names the unread count and dots Alerts only while another page shows', () => {
  const withUnread = destinations.map((d) =>
    d.key === 'alerts' ? { ...d, onPress: jest.fn(), unread: 3 } : d,
  );
  render(<ShopperNav destinations={withUnread} active="home" />);
  const alerts = screen.getByRole('button', { name: 'Alerts, 3 unread' });
  // The dot is decoration: hidden from screen readers, the count is in the name.
  expect(screen.queryByTestId('unread-dot')).toBeNull();
  expect(
    within(alerts).getByTestId('unread-dot', { includeHiddenElements: true }),
  ).toBeTruthy();
  screen.rerender(<ShopperNav destinations={withUnread} active="alerts" />);
  expect(
    screen.getByRole('button', { name: 'Alerts, 3 unread' }),
  ).toBeOnTheScreen();
  expect(
    screen.queryByTestId('unread-dot', { includeHiddenElements: true }),
  ).toBeNull();
});

it('routes a press to its own destination', () => {
  show();
  fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
  expect(press.profile).toHaveBeenCalledTimes(1);
  expect(press.bookings).not.toHaveBeenCalled();
});

it('hides the duplicate icon from the accessibility tree', () => {
  show('profile');
  const icon = within(
    screen.getByRole('button', { name: 'Profile' }),
  ).UNSAFE_getByProps({ accessibilityElementsHidden: true });
  expect(icon.props.importantForAccessibility).toBe('no-hide-descendants');
});

// The whole point of giving the label to the selected destination alone: the four-way
// split gave every label 72pt, which breaks "Bookings" mid-word at 130% text.
describe('the selected label fits its pill', () => {
  // bar(screen - 32 gutters - 8 padding) - 3 inactive targets - gaps, then px-3 + icon + gap-2
  const labelColumn = (screen: number) =>
    screen - 40 - 48 * 3 - 12 - 24 - 24 - 8;
  it.each([
    [360, 1],
    [360, 1.3],
    [390, 1.3],
    [390, 2],
  ])('at %ipt and %sx font scale', (screen, scale) => {
    const widest = Math.max(...names.map((n) => measure(n, 14 * scale, 600)));
    expect({ screen, scale, fits: widest <= labelColumn(screen) }).toEqual({
      screen,
      scale,
      fits: true,
    });
  });
});
