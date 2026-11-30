// Every account-access state, rendered from the server's answers. The api-client is mocked at the
// transport (`POST`/`GET` results), so `auth-api.ts`'s real status and field mapping runs.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router as nav } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/query-client';
import { SessionProvider } from '@/features/auth/session-provider';
import { SessionRoutes } from '@/app/_layout';
import type { Account } from '@/features/auth/auth-api';
import { clearAuthToken, getAuthToken, setAuthToken } from '@/lib/auth-token';

jest.mock('@/global.css', () => ({}));
const mockPost = jest.fn();
const mockGet = jest.fn();
jest.mock('@/lib/api-client', () => ({
  getApiClient: () => ({ POST: mockPost, GET: mockGet }),
}));
jest.mock('@/lib/auth-token', () => ({
  getAuthToken: jest.fn(),
  setAuthToken: jest.fn(),
  clearAuthToken: jest.fn(),
}));

const unverified: Account = {
  id: 1,
  name: 'Maria Santos',
  first_name: 'Maria',
  last_name: 'Santos',
  email: 'maria@example.com',
  email_verified: false,
  email_verified_at: null,
  mobile_number: '+639171234567',
  role: 'store_owner',
  is_active: true,
};

/** An openapi-fetch result: `data` on 2xx, `error` otherwise. */
function reply(status: number, body: unknown = {}, headers = {}) {
  const ok = status >= 200 && status < 300;
  return Promise.resolve({
    data: ok ? body : undefined,
    error: ok ? undefined : body,
    response: new Response(null, { status, headers }),
  });
}
type Route = (body: Record<string, unknown> | undefined) => unknown;
let routes: Record<string, Route> = {};
beforeEach(() => {
  jest.clearAllMocks();
  routes = { '/auth/logout': () => reply(200, { message: 'Logged out.' }) };
  jest.mocked(getAuthToken).mockResolvedValue(null);
  jest.mocked(setAuthToken).mockResolvedValue();
  jest.mocked(clearAuthToken).mockResolvedValue();
  mockPost.mockImplementation((path: string, init?: { body?: never }) => {
    const route = routes[path];
    if (!route) throw new Error('Unexpected POST ' + path);
    return route(init?.body);
  });
  mockGet.mockImplementation((path: string) => {
    const route = routes['GET ' + path];
    if (!route) throw new Error('Unexpected GET ' + path);
    return route(undefined);
  });
});

async function renderApp(initialUrl: string) {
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
const press = (name: string, role: 'button' | 'link' = 'button') =>
  act(async () => fireEvent.press(screen.getByRole(role, { name })));
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);

describe('sign in', () => {
  async function signIn(actor = 'store-owner') {
    const router = await renderApp('/sign-in/' + actor);
    type('Email address', 'maria@example.com');
    type('Password', 'Sari2026Store');
    await press('Sign in');
    return router;
  }

  it('shows the non-enumerating 401 and keeps the email', async () => {
    routes['/auth/login'] = () =>
      reply(401, { message: 'Invalid credentials.' });
    await signIn();
    expect(
      await screen.findByText(
        'The email or password is incorrect, or your session has expired.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('maria@example.com')).toBeOnTheScreen();
    expect(setAuthToken).not.toHaveBeenCalled();
    // One press, one request: a failure is never retried on its own.
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['store-owner', 'store_owner'],
    ['shopper', 'shopper'],
  ])('tells the server the %s page was used', async (actor, role) => {
    routes['/auth/login'] = () =>
      reply(401, { message: 'Invalid credentials.' });
    await signIn(actor);
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(
        '/auth/login',
        expect.objectContaining({ body: expect.objectContaining({ role }) }),
      ),
    );
  });

  it('refuses a shopper account on the store owner page and names the right page', async () => {
    routes['/auth/login'] = () =>
      reply(403, {
        message: 'This account belongs to a different sign-in.',
        errors: { domain: ['ACCOUNT_ROLE_MISMATCH'] },
      });
    const router = await signIn('store-owner');
    expect(
      await screen.findByText(
        'This is an Online Shopper account. Go back and choose Online Shopper to sign in.',
      ),
    ).toBeOnTheScreen();
    expect(setAuthToken).not.toHaveBeenCalled();
    expect(router.getPathname()).toBe('/sign-in/store-owner');
  });

  it('shows the throttle notice on a 429', async () => {
    routes['/auth/login'] = () =>
      reply(429, { message: 'Too Many Attempts.' }, { 'Retry-After': '60' });
    await signIn('shopper');
    expect(
      await screen.findByText(
        'Too many attempts. Please wait before trying again.',
      ),
    ).toBeOnTheScreen();
  });

  it('says the server could not be reached when offline, keeping the input', async () => {
    routes['/auth/login'] = () =>
      Promise.reject(new TypeError('Network request failed'));
    await signIn();
    expect(
      await screen.findByText(
        'We could not reach AbotSari. Check your connection and try again.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Sari2026Store')).toBeOnTheScreen();
  });

  it('saves the token and routes an unverified account to verification', async () => {
    routes['/auth/login'] = () =>
      reply(200, { data: unverified, token: 'issued' });
    const router = await signIn();
    await waitFor(() =>
      expect(router.getPathname()).toBe('/verify-email/store-owner'),
    );
    expect(setAuthToken).toHaveBeenCalledWith('issued');
    expect(screen.getByText('maria@example.com')).toBeOnTheScreen();
  });

  it('opens forgot password from the link', async () => {
    const router = await renderApp('/sign-in/shopper');
    await press('Forgot password?', 'link');
    expect(router.getPathname()).toBe('/forgot-password');
    expect(
      screen.getByRole('header', { name: 'Let’s get you back in' }),
    ).toBeOnTheScreen();
  });
});

describe('register', () => {
  async function register() {
    const router = await renderApp('/sign-up/store-owner');
    for (const [label, value] of [
      ['First name', 'Maria'],
      ['Last name', 'Santos'],
      ['Philippine mobile number, country code +63', '917 123 4567'],
      ['Email address', 'maria@example.com'],
      ['Password', 'Sari2026Store'],
      ['Confirm password', 'Sari2026Store'],
    ] as const)
      type(label, value);
    fireEvent.press(screen.getByRole('checkbox'));
    await press('Create owner account');
    return router;
  }

  it('shows the 422 notice and the server error under its field', async () => {
    routes['/auth/store-owners/register'] = () =>
      reply(422, {
        message: 'The email has already been taken.',
        errors: { email: ['The email has already been taken.'] },
      });
    await register();
    expect(
      await screen.findByText('Check the highlighted fields and try again.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('The email has already been taken.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Maria')).toBeOnTheScreen();
  });

  it('creates the account and starts the resend cooldown on verify', async () => {
    routes['/auth/store-owners/register'] = (body) => {
      expect(body).toMatchObject({
        first_name: 'Maria',
        last_name: 'Santos',
        mobile_number: '+639171234567',
      });
      return reply(201, { data: unverified, token: 'registered' });
    };
    const router = await register();
    await waitFor(() =>
      expect(router.getPathname()).toBe('/verify-email/store-owner'),
    );
    expect(
      screen.getByRole('button', { name: /Resend code in 0[01]:/ }),
    ).toBeDisabled();
  });
});

describe('verify email', () => {
  async function openVerify() {
    jest.mocked(getAuthToken).mockResolvedValue('saved');
    routes['GET /me'] = () => reply(200, { data: unverified });
    const router = await renderApp('/verify-email/store-owner');
    await waitFor(() =>
      expect(router.getPathname()).toBe('/verify-email/store-owner'),
    );
    return router;
  }
  async function enter(code = '482917') {
    type('6-digit verification code', code);
    await press('Verify email');
  }

  it('keeps Verify disabled until all six digits are in', async () => {
    await openVerify();
    expect(screen.getByRole('button', { name: 'Verify email' })).toBeDisabled();
    expect(
      screen.getByText('Enter all 6 digits to continue.'),
    ).toBeOnTheScreen();
  });

  it('shows a wrong code without an attempts count', async () => {
    routes['/auth/verify-contact'] = () =>
      reply(422, { errors: { domain: ['VERIFICATION_CODE_INVALID'] } });
    await openVerify();
    await enter();
    expect(
      await screen.findByText(
        'That code is incorrect. Check your email and try again.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/attempts left/)).toBeNull();
  });

  it('makes Resend the main action once the code has expired', async () => {
    routes['/auth/verify-contact'] = () =>
      reply(409, { errors: { domain: ['VERIFICATION_CODE_EXPIRED'] } });
    await openVerify();
    await enter();
    expect(
      await screen.findByText('That code has expired. Request a new code.'),
    ).toBeOnTheScreen();
    // The 409 may hide an earlier success, so the session re-read /me before saying so.
    expect(mockGet).toHaveBeenCalledWith('/me', expect.anything());
    expect(screen.getByRole('button', { name: 'Verify email' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Resend code' })).toBeEnabled();
  });

  it('locks the code cells after five attempts, then a resend unlocks them', async () => {
    routes['/auth/verify-contact'] = () =>
      reply(429, { errors: { domain: ['VERIFICATION_ATTEMPTS_EXCEEDED'] } });
    routes['/auth/resend-verification'] = () =>
      reply(200, { message: 'A new verification code was sent.' });
    await openVerify();
    await enter();
    expect(
      await screen.findByText(
        'You have used all five attempts. Request a new code.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('6-digit verification code')).toHaveProp(
      'editable',
      false,
    );
    expect(
      screen.getByText('Request a new code to try again.'),
    ).toBeOnTheScreen();
    await press('Resend code');
    expect(
      await screen.findByText(
        'A new code was sent. Enter the new code from your email.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('6-digit verification code')).toHaveProp(
      'editable',
      true,
    );
    expect(
      screen.getByRole('button', { name: /Resend code in/ }),
    ).toBeDisabled();
  });

  it('verifies and leaves the verification group', async () => {
    routes['/auth/verify-contact'] = () =>
      reply(200, {
        data: {
          ...unverified,
          email_verified: true,
          email_verified_at: '2026-10-13T00:00:00Z',
        },
      });
    const router = await openVerify();
    await enter();
    await waitFor(() =>
      expect(router.getPathname()).not.toBe('/verify-email/store-owner'),
    );
  });

  it('signs out, revoking the token and clearing SecureStore', async () => {
    const router = await openVerify();
    await press('Sign out');
    await waitFor(() =>
      expect(router.getPathname()).toBe('/sign-in/store-owner'),
    );
    expect(mockPost).toHaveBeenCalledWith('/auth/logout', expect.anything());
    expect(clearAuthToken).toHaveBeenCalled();
  });
});

describe('forgot password', () => {
  it('shows a format error from the server under the field', async () => {
    routes['/auth/forgot-password'] = () =>
      reply(422, {
        errors: { email: ['The email field must be a valid email address.'] },
      });
    await renderApp('/forgot-password?actor=store-owner');
    type('Email address', 'maria@example.com');
    await press('Send reset link');
    expect(
      await screen.findByText('The email field must be a valid email address.'),
    ).toBeOnTheScreen();
  });

  it('shows reset-sent only after the 202, and Send another link keeps the email', async () => {
    routes['/auth/forgot-password'] = (body) => {
      expect(body).toEqual({ email: 'maria@example.com' });
      return reply(202, {
        message:
          'If the account exists, password reset instructions have been sent.',
      });
    };
    const router = await renderApp('/forgot-password?actor=store-owner');
    type('Email address', 'Maria@Example.com ');
    await press('Send reset link');
    expect(await screen.findByText('Reset link requested')).toBeOnTheScreen();
    await press('Send another link');
    expect(screen.getByDisplayValue('maria@example.com')).toBeOnTheScreen();
    await press('Send reset link');
    await press('Back to sign in');
    expect(router.getPathname()).toBe('/sign-in/store-owner');
    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  it('shows the throttle notice on a 429', async () => {
    routes['/auth/forgot-password'] = () => reply(429, {});
    await renderApp('/forgot-password?actor=shopper');
    type('Email address', 'juan@example.com');
    await press('Send reset link');
    expect(
      await screen.findByText(
        'Too many attempts. Please wait before trying again.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Reset link requested')).toBeNull();
  });
});

describe('reset password', () => {
  const link =
    '/reset-password?token=abc123&email=maria%40example.com&actor=store-owner';
  async function save() {
    type('New password', 'NewPass2026');
    type('Confirm new password', 'NewPass2026');
    await press('Save new password');
  }

  it('saves the password and confirms it on sign in', async () => {
    routes['/auth/reset-password'] = (body) => {
      expect(body).toEqual({
        email: 'maria@example.com',
        token: 'abc123',
        password: 'NewPass2026',
        password_confirmation: 'NewPass2026',
      });
      return reply(200, { message: 'Password reset successfully.' });
    };
    const router = await renderApp(link);
    expect(screen.getByTestId('reset-password-store-owner')).toBeOnTheScreen();
    await save();
    await waitFor(() =>
      expect(router.getPathname()).toBe('/sign-in/store-owner'),
    );
    expect(
      screen.getByText('Your new password is saved. Sign in with it now.'),
    ).toBeOnTheScreen();
  });

  it('turns a 422 on email into the invalid-link state', async () => {
    routes['/auth/reset-password'] = () =>
      reply(422, {
        errors: { email: ['This password reset token is invalid.'] },
      });
    const router = await renderApp(link);
    await save();
    expect(
      await screen.findByText('This password reset token is invalid.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Save new password' }),
    ).toBeDisabled();
    await press('Request a new link');
    expect(router.getPathname()).toBe('/forgot-password');
    expect(screen.getByDisplayValue('maria@example.com')).toBeOnTheScreen();
  });

  it('shows a password rule failure under the field', async () => {
    routes['/auth/reset-password'] = () =>
      reply(422, {
        errors: {
          password: ['The given password has appeared in a data leak.'],
        },
      });
    await renderApp(link);
    await save();
    expect(
      await screen.findByText(
        'The given password has appeared in a data leak.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Save new password' }),
    ).toBeEnabled();
  });

  it('says a dropped reset may have gone through, and a used link then points to sign in', async () => {
    let calls = 0;
    routes['/auth/reset-password'] = () =>
      ++calls === 1
        ? Promise.reject(new TypeError('Network request failed'))
        : reply(422, {
            errors: { email: ['This password reset token is invalid.'] },
          });
    const router = await renderApp(link);
    await save();
    expect(
      await screen.findByText(
        'We don’t know yet if your new password was saved. Try again, or sign in with it.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByDisplayValue('NewPass2026')).toHaveLength(2);
    await press('Save new password');
    expect(
      await screen.findByText(
        'If your last try went through, your new password is already saved. Sign in with it, or request a new link.',
      ),
    ).toBeOnTheScreen();
    await press('Go to sign in');
    await waitFor(() =>
      expect(router.getPathname()).toBe('/sign-in/store-owner'),
    );
  });

  it('signs in after a warm forgot → link → reset without landing back on Check your email', async () => {
    routes['/auth/forgot-password'] = () => reply(202, { message: 'Sent.' });
    routes['/auth/reset-password'] = () =>
      reply(200, { message: 'Password reset successfully.' });
    routes['/auth/login'] = () =>
      reply(200, { data: unverified, token: 'issued' });
    const router = await renderApp('/sign-in/store-owner');
    await press('Forgot password?', 'link');
    type('Email address', 'maria@example.com');
    await press('Send reset link');
    expect(await screen.findByText('Reset link requested')).toBeOnTheScreen();
    // The link opens while the app is still running, on top of the sent page.
    act(() => nav.push(link));
    expect(
      await screen.findByTestId('reset-password-store-owner'),
    ).toBeOnTheScreen();
    await save();
    await waitFor(() =>
      expect(router.getPathname()).toBe('/sign-in/store-owner'),
    );
    type('Email address', 'maria@example.com');
    type('Password', 'NewPass2026');
    await press('Sign in');
    await waitFor(() =>
      expect(router.getPathname()).toBe('/verify-email/store-owner'),
    );
    expect(screen.queryByText('Reset link requested')).toBeNull();
  });

  it('opens on a phone that is still signed in, and signs that dead session out after saving', async () => {
    jest.mocked(getAuthToken).mockResolvedValue('stale');
    routes['GET /me'] = () => reply(200, { data: unverified });
    routes['/auth/reset-password'] = () =>
      reply(200, { message: 'Password reset successfully.' });
    // Every token was revoked by the reset, so the sign-out call itself is refused.
    routes['/auth/logout'] = () => reply(401, { message: 'Unauthenticated.' });
    const router = await renderApp(link);
    expect(screen.getByTestId('reset-password-store-owner')).toBeOnTheScreen();
    await save();
    await waitFor(() =>
      expect(router.getPathname()).toBe('/sign-in/store-owner'),
    );
    expect(clearAuthToken).toHaveBeenCalled();
    expect(
      screen.getByText('Your new password is saved. Sign in with it now.'),
    ).toBeOnTheScreen();
  });

  it('treats a link without its token as invalid, without calling the server', async () => {
    await renderApp('/reset-password?email=maria%40example.com');
    expect(
      screen.getByText('This password reset link is incomplete.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Save new password' }),
    ).toBeDisabled();
    expect(mockPost).not.toHaveBeenCalled();
  });
});

it('walks welcome and choose role into the shopper sign in', async () => {
  const router = await renderApp('/');
  expect(
    screen.getByRole('header', { name: 'Your neighborhood, within reach.' }),
  ).toBeOnTheScreen();
  await press('Get started');
  expect(screen.queryByText(/later version/)).toBeNull();
  await press('Continue as shopper');
  expect(router.getPathname()).toBe('/sign-in/shopper');
  expect(screen.queryByText(/not available/)).toBeNull();
});
