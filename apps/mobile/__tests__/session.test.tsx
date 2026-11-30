import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { SessionProvider, useSession } from '@/features/auth/session-provider';
import { authApi, AuthApiError, type Account } from '@/features/auth/auth-api';
import { clearAuthToken, getAuthToken, setAuthToken } from '@/lib/auth-token';
import { createQueryClient } from '@/lib/query-client';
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
  name: 'Ana',
  first_name: 'Ana',
  last_name: '',
  email: 'ana@example.com',
  email_verified: true,
  email_verified_at: '2026-09-05T00:00:00Z',
  mobile_number: '+639171234567',
  role: 'shopper',
  is_active: true,
};
const values = { email: 'ana@example.com', password: 'Neighbor1' };
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getAuthToken).mockResolvedValue(null);
  jest.mocked(setAuthToken).mockResolvedValue();
  jest.mocked(clearAuthToken).mockResolvedValue();
  jest.mocked(authApi.logout).mockResolvedValue({ message: 'Logged out.' });
});
async function mount() {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false, gcTime: Infinity } });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
  const hook = renderHook(() => useSession(), { wrapper });
  await waitFor(() => expect(hook.result.current.phase).not.toBe('restoring'));
  return { ...hook, client };
}
it('keeps an offline saved session behind a retry gate without deleting credentials', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('saved');
  jest.mocked(authApi.me).mockRejectedValue(new AuthApiError('Offline'));
  const { result } = await mount();
  expect(result.current.phase).toBe('error');
  expect(clearAuthToken).not.toHaveBeenCalled();
});
it('removes expired credentials and private cached data', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('expired');
  jest.mocked(authApi.me).mockRejectedValue(new AuthApiError('Expired', 401));
  const { result, client } = await mount();
  expect(result.current.phase).toBe('signed-out');
  expect(clearAuthToken).toHaveBeenCalled();
  expect(client.getQueryData(['auth', 'account'])).toBeUndefined();
});
it('does not start a session when secure persistence fails, and revokes the issued token', async () => {
  jest
    .mocked(authApi.login)
    .mockResolvedValue({ data: account, token: 'issued' });
  jest.mocked(setAuthToken).mockRejectedValue(new Error('locked'));
  const { result } = await mount();
  await act(async () => {
    await expect(result.current.signIn('shopper', values)).rejects.toThrow();
  });
  expect(result.current.phase).toBe('signed-out');
  expect(authApi.logout).toHaveBeenCalledWith('issued');
});
it('refuses and revokes an account of the other role than the sign-in page', async () => {
  jest
    .mocked(authApi.login)
    .mockResolvedValue({ data: account, token: 'issued' });
  const { result } = await mount();
  await act(async () => {
    await expect(
      result.current.signIn('store-owner', values),
    ).rejects.toMatchObject({ code: 'ACCOUNT_ROLE_MISMATCH', status: 403 });
  });
  expect(result.current.phase).toBe('signed-out');
  expect(setAuthToken).not.toHaveBeenCalled();
  expect(authApi.logout).toHaveBeenCalledWith('issued');
});
it('signs out locally when server revocation fails', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('saved');
  jest.mocked(authApi.me).mockResolvedValue(account);
  jest.mocked(authApi.logout).mockRejectedValue(new AuthApiError('Offline'));
  const { result, client } = await mount();
  client.setQueryData(['private', 'old'], { private: true });
  await act(async () => {
    await result.current.logout();
  });
  expect(result.current.phase).toBe('signed-out');
  expect(result.current.actor).toBe('shopper');
  expect(result.current.notice).toMatch(/couldn’t reach AbotSari/);
  expect(client.getQueryData(['private', 'old'])).toBeUndefined();
  expect(clearAuthToken).toHaveBeenCalled();
});
it('keeps failed credential deletion behind a recovery gate', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('saved');
  jest.mocked(authApi.me).mockResolvedValue(account);
  jest.mocked(clearAuthToken).mockRejectedValue(new Error('locked'));
  const { result } = await mount();
  await act(async () => {
    await result.current.logout();
  });
  expect(result.current.phase).toBe('error');
  expect(result.current.notice).toMatch(/remove the saved session/);
});
it('ignores a login response arriving after logout and prevents duplicate login requests', async () => {
  let resolve!: (value: { data: Account; token: string }) => void;
  jest.mocked(authApi.login).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const { result } = await mount();
  let request!: Promise<void>;
  act(() => {
    request = result.current.signIn('shopper', values);
  });
  await act(async () => {
    await result.current.signIn('shopper', values);
    await result.current.logout();
    resolve({ data: account, token: 'late' });
    await request;
  });
  expect(authApi.login).toHaveBeenCalledTimes(1);
  expect(result.current.phase).toBe('signed-out');
  expect(setAuthToken).not.toHaveBeenCalled();
});
it('refreshes authoritative account state after uncertain verification', async () => {
  const unverified = {
    ...account,
    email_verified: false,
    email_verified_at: null,
  };
  jest.mocked(getAuthToken).mockResolvedValue('saved');
  jest
    .mocked(authApi.me)
    .mockResolvedValueOnce(unverified)
    .mockResolvedValueOnce(account);
  jest.mocked(authApi.verify).mockRejectedValue(new AuthApiError('Timeout'));
  const { result } = await mount();
  await act(async () => {
    await result.current.verify('123456');
  });
  await waitFor(() => expect(result.current.user?.email_verified).toBe(true));
  expect(authApi.verify).toHaveBeenCalledTimes(1);
  expect(authApi.me).toHaveBeenCalledTimes(2);
});
it('uses server Retry-After to block resends', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('saved');
  jest
    .mocked(authApi.me)
    .mockResolvedValue({ ...account, email_verified: false });
  jest
    .mocked(authApi.resend)
    .mockRejectedValue(new AuthApiError('Throttled', 429, {}, '', 120));
  const { result } = await mount();
  await act(async () => {
    await expect(result.current.resend()).rejects.toThrow('Throttled');
  });
  expect(result.current.resendAt).toBeGreaterThan(Date.now() + 110000);
  await act(async () => {
    await result.current.resend();
  });
  expect(authApi.resend).toHaveBeenCalledTimes(1);
});
