import { fireEvent, screen, waitFor, act } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/query-client';
import { SessionProvider } from '@/features/auth/session-provider';
import { SessionRoutes } from '@/app/_layout';
import { authApi, type Account } from '@/features/auth/auth-api';
import { getAuthToken, clearAuthToken, setAuthToken } from '@/lib/auth-token';
jest.mock('@/global.css', () => ({}));
jest.mock('@/features/auth/auth-api', () => ({
  ...jest.requireActual('@/features/auth/auth-api'),
  authApi: {
    login: jest.fn(),
    register: jest.fn(),
    me: jest.fn(),
    verify: jest.fn(),
    resend: jest.fn(),
    logout: jest.fn(),
  },
}));
jest.mock('@/lib/auth-token', () => ({
  getAuthToken: jest.fn(),
  setAuthToken: jest.fn(),
  clearAuthToken: jest.fn(),
}));
const account: Account = {
  id: 1,
  name: 'Ana Santos',
  first_name: 'Ana',
  last_name: 'Santos',
  email: 'ana@example.com',
  email_verified: true,
  email_verified_at: '2026-09-05T00:00:00Z',
  mobile_number: '+639171234567',
  role: 'shopper',
  is_active: true,
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAuthToken).mockResolvedValue(null);
  jest.mocked(setAuthToken).mockResolvedValue();
  jest.mocked(clearAuthToken).mockResolvedValue();
  jest.mocked(authApi.logout).mockResolvedValue({ message: 'Logged out.' });
});
async function renderApp(initialUrl = '/') {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false, gcTime: Infinity } });
  function Root() {
    return (
      <QueryClientProvider client={client}>
        <SessionProvider>
          <SessionRoutes />
        </SessionProvider>
      </QueryClientProvider>
    );
  }
  const router = renderRouter(
    { appDir: './src/app', overrides: { _layout: Root } },
    { initialUrl },
  );
  await waitFor(() =>
    expect(screen.queryByLabelText('Restoring your session')).toBeNull(),
  );
  return router;
}
it('navigates welcome, full role screen, login and registration', async () => {
  const router = await renderApp();
  fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
  expect(router.getPathname()).toBe('/choose-role');
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue as store owner' }),
  );
  expect(router.getPathname()).toBe('/sign-in/store-owner');
  fireEvent.press(
    await screen.findByRole('button', {
      name: 'Create owner account',
    }),
  );
  expect(router.getPathname()).toBe('/sign-up/store-owner');
  fireEvent.press(screen.getByRole('link', { name: 'Sign in' }));
  expect(router.getPathname()).toBe('/sign-in/store-owner');
});
it.each(['shopper', 'store_owner'] as const)(
  'routes valid %s accounts by server role, then logs out',
  async (role) => {
    const user = { ...account, role };
    jest
      .mocked(authApi.login)
      .mockResolvedValue({ data: user, token: 'token' });
    const router = await renderApp('/sign-in/shopper');
    fireEvent.changeText(
      screen.getByLabelText('Email address'),
      'ana@example.com',
    );
    fireEvent.changeText(screen.getByLabelText('Password'), 'Neighbor1');
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Sign in' })),
    );
    const actor = role === 'shopper' ? 'shopper' : 'store-owner';
    await waitFor(() =>
      expect(router.getPathname()).toBe('/' + actor + '/home'),
    );
    // Logout lives on the account page: Profile for a shopper, My store for an owner.
    if (actor === 'shopper') {
      fireEvent.press(await screen.findByRole('button', { name: 'Profile' }));
      // Log out opens its confirm sheet; nothing logs out on the first tap.
      fireEvent.press(await screen.findByTestId('logout'));
      expect(screen.getByText('Log out of AbotSari?')).toBeTruthy();
      expect(authApi.logout).not.toHaveBeenCalled();
    } else {
      fireEvent.press(await screen.findByRole('tab', { name: 'My store' }));
      await waitFor(() =>
        expect(router.getPathname()).toBe('/store-owner/store'),
      );
      // The account disc opens the account sheet, which is the confirmation; it works before
      // the store has loaded.
      fireEvent.press(screen.getByTestId('account-disc'));
      expect(screen.getByText('Log out of AbotSari?')).toBeTruthy();
    }
    await act(async () =>
      fireEvent.press(
        actor === 'shopper'
          ? screen.getByTestId('logout-confirm')
          : screen.getByRole('button', { name: 'Log out' }),
      ),
    );
    await waitFor(() => expect(router.getPathname()).toBe('/sign-in/' + actor));
    expect(clearAuthToken).toHaveBeenCalled();
    expect(authApi.logout).toHaveBeenCalledWith('token');
  },
);
it('restores unverified sessions into verification and routes home only after server confirmation', async () => {
  const user = { ...account, email_verified: false, email_verified_at: null };
  jest.mocked(getAuthToken).mockResolvedValue('saved');
  jest.mocked(authApi.me).mockResolvedValue(user);
  jest.mocked(authApi.verify).mockResolvedValue(account);
  const router = await renderApp('/shopper/home');
  await waitFor(() =>
    expect(router.getPathname()).toBe('/verify-email/shopper'),
  );
  fireEvent.changeText(
    screen.getByLabelText('6-digit verification code'),
    '123456',
  );
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Verify email' })),
  );
  await waitFor(() => expect(router.getPathname()).toBe('/shopper/home'));
});
it('rejects signed-out protected deep links', async () => {
  const router = await renderApp('/store-owner/home');
  await waitFor(() => expect(router.getPathname()).toBe('/'));
  expect(screen.getByRole('button', { name: 'Get started' })).toBeOnTheScreen();
});

it('redirects a restored store owner away from shopper discovery', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('saved-owner');
  jest
    .mocked(authApi.me)
    .mockResolvedValue({ ...account, role: 'store_owner' });
  const router = await renderApp('/shopper/home');
  await waitFor(() => expect(router.getPathname()).toBe('/store-owner/home'));
  expect(screen.queryByTestId('home-shopper')).toBeNull();
  expect(screen.getByTestId('home-store-owner')).toBeOnTheScreen();
});

it('opens the owner Bookings tab from the bottom navigation', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('saved-owner');
  jest
    .mocked(authApi.me)
    .mockResolvedValue({ ...account, role: 'store_owner' });
  const router = await renderApp('/store-owner/home');
  fireEvent.press(await screen.findByRole('tab', { name: 'Bookings' }));
  await waitFor(() =>
    expect(router.getPathname()).toBe('/store-owner/bookings'),
  );
  expect(screen.getByTestId('bookings-store-owner')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Bookings' })).toBeSelected();
});

it.each(['shopper', 'store-owner'] as const)(
  'registers and verifies a %s account before opening home',
  async (actor) => {
    const role = actor === 'shopper' ? 'shopper' : 'store_owner';
    const user = { ...account, role } as Account;
    jest.mocked(authApi.register).mockResolvedValue({
      data: { ...user, email_verified: false, email_verified_at: null },
      token: 'registered',
    });
    jest.mocked(authApi.verify).mockResolvedValue(user);
    const router = await renderApp('/sign-up/' + actor);
    await screen.findByLabelText('First name');
    for (const [label, value] of [
      ['First name', 'Ana'],
      ['Last name', 'Santos'],
      ['Email address', 'ana@example.com'],
      ['Philippine mobile number, country code +63', '09171234567'],
      ['Password', 'Neighbor1'],
      ['Confirm password', 'Neighbor1'],
    ]) {
      fireEvent.changeText(screen.getByLabelText(label!), value!);
    }
    fireEvent.press(screen.getByRole('checkbox'));
    await act(async () =>
      fireEvent.press(
        screen.getByRole('button', {
          name:
            actor === 'shopper'
              ? 'Create shopper account'
              : 'Create owner account',
        }),
      ),
    );
    await waitFor(() =>
      expect(router.getPathname()).toBe('/verify-email/' + actor),
    );
    expect(authApi.register).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({
        mobileNumber: '+639171234567',
        email: 'ana@example.com',
      }),
    );
    fireEvent.changeText(
      screen.getByLabelText('6-digit verification code'),
      '123456',
    );
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Verify email' })),
    );
    await waitFor(() =>
      expect(router.getPathname()).toBe('/' + actor + '/home'),
    );
  },
);
