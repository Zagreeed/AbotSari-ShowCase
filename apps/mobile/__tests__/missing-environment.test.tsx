import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/query-client';
import { SessionProvider } from '@/features/auth/session-provider';
import { SessionRoutes } from '@/app/_layout';
import { authApi } from '@/features/auth/auth-api';
import { getAuthToken } from '@/lib/auth-token';

jest.mock('@/global.css', () => ({}));
// Override the test setup before the real auth modules load. Do not mock the API client.
jest.mock('@/lib/environment', () => {
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  return jest.requireActual('@/lib/environment');
});
jest.mock('@/lib/auth-token', () => ({
  getAuthToken: jest.fn(),
  setAuthToken: jest.fn(),
  clearAuthToken: jest.fn(),
}));

function renderApp() {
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
  return renderRouter({ appDir: './src/app', overrides: { _layout: Root } });
}

it('loads the real route tree and welcome screen without an API URL', async () => {
  jest.mocked(getAuthToken).mockResolvedValue(null);
  renderApp();
  expect(
    await screen.findByRole('button', { name: 'Get started' }),
  ).toBeOnTheScreen();
});

it('reports configuration errors on requests without making a network call', async () => {
  const fetchSpy = jest.spyOn(globalThis, 'fetch');
  try {
    await expect(
      authApi.login('shopper', {
        email: 'ana@example.com',
        password: 'Neighbor1',
      }),
    ).rejects.toMatchObject({
      code: 'API_CONFIGURATION',
      // People see a plain line; the variable to fix is a development-only console warning.
      message: expect.stringContaining('can’t reach its servers'),
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    fetchSpy.mockRestore();
  }
});

it('shows a recoverable session gate when a saved token exists without an API URL', async () => {
  jest.mocked(getAuthToken).mockResolvedValue('saved-token');
  renderApp();
  expect(await screen.findByText(/can’t reach its servers/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeOnTheScreen();
});

it('uses the configured endpoint after configuration becomes available', async () => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://192.168.1.20:8000/api/v1';
  const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ data: { id: 1 }, token: 'issued' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  try {
    await expect(
      authApi.login('shopper', {
        email: 'ana@example.com',
        password: 'Neighbor1',
      }),
    ).resolves.toMatchObject({ token: 'issued' });
    const request = fetchSpy.mock.calls[0]?.[0] as Request;
    expect(request.url).toBe('http://192.168.1.20:8000/api/v1/auth/login');
    expect(request.headers.get('Accept')).toBe('application/json');
    expect(request.headers.has('Authorization')).toBe(false);
  } finally {
    fetchSpy.mockRestore();
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
  }
});
