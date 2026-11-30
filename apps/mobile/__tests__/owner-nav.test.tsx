import { fireEvent, render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { OwnerNav, OwnerTabBar } from '@/features/store-owner/owner-nav';
import { useAlertStore } from '@/stores/alert-store';
import { theme } from '@/theme/tokens';

jest.mock('expo-router', () => ({ router: {}, usePathname: jest.fn() }));

const handlers = () => ({
  onHome: jest.fn(),
  onBookings: jest.fn(),
  onScan: jest.fn(),
  onParcels: jest.fn(),
  onStore: jest.fn(),
});

beforeEach(() => useAlertStore.setState({ message: '' }));
afterEach(() => jest.restoreAllMocks());

it('names every destination and marks the page being shown', () => {
  render(<OwnerNav active="home" {...handlers()} />);
  for (const name of ['Home', 'Bookings', 'Scan', 'Parcels', 'My store'])
    expect(screen.getByRole('tab', { name })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Scan' })).not.toBeSelected();
  expect(screen.getByRole('tab', { name: 'Home' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'My store' })).not.toBeSelected();
});

it('goes to Bookings, My store, Scan and Parcels', () => {
  const nav = handlers();
  render(<OwnerNav active="home" {...nav} />);
  fireEvent.press(screen.getByRole('tab', { name: 'My store' }));
  expect(nav.onStore).toHaveBeenCalled();
  fireEvent.press(screen.getByRole('tab', { name: 'Scan' }));
  expect(nav.onScan).toHaveBeenCalled();
  fireEvent.press(screen.getByRole('tab', { name: 'Bookings' }));
  expect(nav.onBookings).toHaveBeenCalled();
  fireEvent.press(screen.getByRole('tab', { name: 'Parcels' }));
  expect(nav.onParcels).toHaveBeenCalled();
  expect(useAlertStore.getState().message).toBe('');
});

it('marks Parcels selected on the parcels page', () => {
  render(<OwnerNav active="parcels" {...handlers()} />);
  expect(screen.getByRole('tab', { name: 'Parcels' })).toBeSelected();
});

it('marks Scan selected on the scan page', () => {
  render(<OwnerNav active="scan" {...handlers()} />);
  expect(screen.getByRole('tab', { name: 'Scan' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'Home' })).not.toBeSelected();
});

it('keeps only the selected label at large text, and every accessible name', () => {
  jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
    width: 360,
    height: 780,
    scale: 3,
    fontScale: theme.layout.largeFontScale,
  });
  render(<OwnerNav active="store" {...handlers()} />);
  expect(screen.getByText('My store')).toBeOnTheScreen();
  // Scan is a critical owner action: its label never hides.
  expect(screen.getByText('Scan')).toBeOnTheScreen();
  expect(screen.queryByText('Bookings')).toBeNull();
  expect(screen.getByRole('tab', { name: 'Bookings' })).toBeOnTheScreen();
});

it('hides on Earnings, which leaves by its back arrow', () => {
  const { usePathname } = jest.requireMock('expo-router');
  usePathname.mockReturnValue('/store-owner/earnings');
  render(<OwnerTabBar />);
  expect(screen.queryByRole('tab', { name: 'My store' })).toBeNull();
});

it('counts what is waiting on Bookings and Parcels, never zero, capped at 9+', () => {
  const { rerender } = render(
    <OwnerNav
      active="home"
      {...handlers()}
      badges={{ bookings: 4, parcels: 0 }}
    />,
  );
  expect(
    screen.getByRole('tab', { name: 'Bookings, 4 need attention' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('4', { includeHiddenElements: true }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Parcels' })).toBeOnTheScreen();
  rerender(
    <OwnerNav
      active="home"
      {...handlers()}
      badges={{ bookings: undefined, parcels: 12 }}
    />,
  );
  expect(
    screen.getByText('9+', { includeHiddenElements: true }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('tab', { name: 'Parcels, 12 need attention' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Bookings' })).toBeOnTheScreen();
});
