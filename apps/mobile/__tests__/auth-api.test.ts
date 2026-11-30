import { authApi, AuthApiError } from '@/features/auth/auth-api';
import { getApiClient } from '@/lib/api-client';
jest.mock('@/lib/api-client', () => ({
  getApiClient: () => ({ POST: mockPost, GET: mockGet }),
}));
const mockPost = jest.fn();
const mockGet = jest.fn();
const apiClient = getApiClient();
const payload = {
  firstName: 'Ana',
  lastName: 'Santos',
  email: 'ana@example.com',
  mobileNumber: '+639171234567',
  password: 'Neighbor1',
  passwordConfirmation: 'Neighbor1',
  acceptedTerms: true,
};
beforeEach(() => jest.clearAllMocks());
it.each([
  ['shopper', '/auth/shoppers/register'],
  ['store-owner', '/auth/store-owners/register'],
] as const)(
  'maps %s registration to the canonical endpoint without role or client consent fields',
  async (actor, path) => {
    jest.mocked(apiClient.POST).mockResolvedValue({
      data: { data: {}, token: 'issued' },
      response: new Response(null, { status: 201 }),
    } as never);
    await authApi.register(actor, payload);
    expect(apiClient.POST).toHaveBeenCalledWith(path, {
      body: {
        first_name: 'Ana',
        last_name: 'Santos',
        email: 'ana@example.com',
        mobile_number: '+639171234567',
        password: 'Neighbor1',
        password_confirmation: 'Neighbor1',
        device_name: expect.any(String),
      },
    });
  },
);
it('maps backend validation errors to form names', async () => {
  jest.mocked(apiClient.POST).mockResolvedValue({
    error: {
      errors: {
        mobile_number: ['This mobile number is already registered.'],
      },
    },
    response: new Response(null, { status: 422 }),
  } as never);
  await expect(authApi.register('shopper', payload)).rejects.toMatchObject({
    status: 422,
    fields: { mobileNumber: 'This mobile number is already registered.' },
  });
});
it('exposes domain errors and server throttling without presenting raw payloads', async () => {
  jest.mocked(apiClient.POST).mockResolvedValue({
    error: { errors: { domain: ['VERIFICATION_ATTEMPTS_EXCEEDED'] } },
    response: new Response(null, {
      status: 429,
      headers: { 'Retry-After': '90' },
    }),
  } as never);
  await expect(authApi.verify('saved', '123456')).rejects.toMatchObject({
    status: 429,
    code: 'VERIFICATION_ATTEMPTS_EXCEEDED',
    retryAfter: 90,
  });
});
it('normalizes transport failure for safe recovery', async () => {
  jest
    .mocked(apiClient.GET)
    .mockRejectedValue(new Error('private internal detail'));
  await expect(authApi.me('saved')).rejects.toBeInstanceOf(AuthApiError);
  await expect(authApi.me('saved')).rejects.toThrow('Check your connection');
});
it('identifies backend failures without blaming the device connection', async () => {
  jest.mocked(apiClient.POST).mockResolvedValue({
    error: { message: 'Internal Server Error' },
    response: new Response(null, { status: 500 }),
  } as never);
  await expect(
    authApi.login('shopper', {
      email: 'ana@example.com',
      password: 'Neighbor1',
    }),
  ).rejects.toMatchObject({
    status: 500,
    message: 'AbotSari is temporarily unavailable. Please try again shortly.',
  });
});
