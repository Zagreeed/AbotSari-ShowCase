import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { router, usePathname } from 'expo-router';
import { goToTab, ShopperTabBar } from '@/features/discovery/shopper-tab-bar';
import { useShopperShell } from '@/stores/shopper-shell-store';
import { useUnreadCount } from '@/features/notifications/notifications-api';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
  },
  usePathname: jest.fn(() => '/shopper/home'),
}));

jest.mock('@/features/notifications/notifications-api', () => ({
  useUnreadCount: jest.fn(() => ({ data: 0 })),
}));

beforeEach(() => {
  jest.clearAllMocks();
  useShopperShell.setState({ homeNavHidden: false, homeReselects: 0 });
  // The unread count is read only while the app is in the foreground.
  (AppState as unknown as { currentState: string }).currentState = 'active';
});

it.each([
  ['/shopper/home', true],
  ['/shopper/bookings', true],
  ['/shopper/alerts', true],
  ['/shopper/profile', true],
  ['/shopper/bookings/9', false],
  ['/shopper/book/3', false],
  ['/store-owner/home', false],
])('shows the bar on %s: %s', (pathname, shown) => {
  jest.mocked(usePathname).mockReturnValue(pathname);
  render(<ShopperTabBar />);
  expect(!!screen.queryByRole('button', { name: 'Bookings' })).toBe(shown);
});

it('steps aside on Home while a store sheet or search owns the screen', () => {
  jest.mocked(usePathname).mockReturnValue('/shopper/home');
  useShopperShell.setState({ homeNavHidden: true });
  render(<ShopperTabBar />);
  expect(screen.queryByRole('button', { name: 'Home' })).toBeNull();
  // The flag belongs to Home alone: it never hides the bar on another page.
  jest.mocked(usePathname).mockReturnValue('/shopper/bookings');
  screen.rerender(<ShopperTabBar />);
  expect(screen.getByRole('button', { name: 'Home' })).toBeOnTheScreen();
});

it('marks the page being shown selected and never disabled', () => {
  jest.mocked(usePathname).mockReturnValue('/shopper/bookings');
  render(<ShopperTabBar />);
  const bookings = screen.getByRole('button', { name: 'Bookings' });
  expect(bookings).toBeSelected();
  expect(bookings).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Alerts' })).toBeEnabled();
});

it('keeps the stack at Home plus one page', () => {
  goToTab('/shopper/home', '/shopper/bookings');
  expect(router.push).toHaveBeenLastCalledWith('/shopper/bookings');
  goToTab('/shopper/bookings', '/shopper/profile');
  expect(router.replace).toHaveBeenLastCalledWith('/shopper/profile');
  goToTab('/shopper/profile', '/shopper/home');
  expect(router.dismissTo).toHaveBeenLastCalledWith('/shopper/home');
  // Pressing the page already showing moves nothing, except Home's re-centre.
  goToTab('/shopper/bookings', '/shopper/bookings');
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledTimes(1);
  goToTab('/shopper/home', '/shopper/home');
  expect(useShopperShell.getState().homeReselects).toBe(1);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});

it('routes a press through the same moves', () => {
  jest.mocked(usePathname).mockReturnValue('/shopper/home');
  render(<ShopperTabBar />);
  fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
  expect(router.push).toHaveBeenCalledWith('/shopper/profile');
  fireEvent.press(screen.getByRole('button', { name: 'Alerts' }));
  expect(router.push).toHaveBeenCalledWith('/shopper/alerts');
});

it('names the unread count on Alerts, and reads it only on shopper tab pages', () => {
  jest
    .mocked(useUnreadCount)
    .mockReturnValue({ data: 2 } as ReturnType<typeof useUnreadCount>);
  jest.mocked(usePathname).mockReturnValue('/shopper/bookings');
  render(<ShopperTabBar />);
  expect(
    screen.getByRole('button', { name: 'Alerts, 2 unread' }),
  ).toBeOnTheScreen();
  expect(useUnreadCount).toHaveBeenLastCalledWith(true);
  jest.mocked(usePathname).mockReturnValue('/store-owner/home');
  screen.rerender(<ShopperTabBar />);
  expect(useUnreadCount).toHaveBeenLastCalledWith(false);
});
