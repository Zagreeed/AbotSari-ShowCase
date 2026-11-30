import { Platform } from 'react-native';
import { getApiClient } from '@/lib/api-client';
import type { components } from '@/lib/api-client';
import { EnvironmentError } from '@/lib/environment';
import { authActorConfig } from './auth-config';
import type {
  AuthActor,
  ResetPasswordValues,
  SignInValues,
  SignUpValues,
} from './auth-types';
export type Account = components['schemas']['UserResource'];
export type AuthResponse = { data: Account; token: string };
export class AuthApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public fields: Record<string, string> = {},
    public code = '',
    public retryAfter = 0,
    /** A 409 deactivation's blockers (`errors.reasons`), mapped to copy by the account page. */
    public reasons: string[] = [],
  ) {
    super(message);
    this.name = 'AuthApiError';
  }
}
const fieldNames: Record<string, string> = {
  first_name: 'firstName',
  last_name: 'lastName',
  mobile_number: 'mobileNumber',
  password_confirmation: 'passwordConfirmation',
};
async function unwrap<T>(
  request: () => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: Awaited<ReturnType<typeof request>>;
  try {
    result = await request();
  } catch (error) {
    if (error instanceof EnvironmentError)
      throw new AuthApiError(error.message, 0, {}, 'API_CONFIGURATION');
    throw new AuthApiError(
      'We could not reach AbotSari. Check your connection and try again.',
    );
  }
  if (result.data !== undefined && result.response.ok) return result.data;
  const error = result.error as
    { message?: string; errors?: Record<string, string[]> } | undefined;
  const fields: Record<string, string> = {};
  for (const [key, messages] of Object.entries(error?.errors ?? {}))
    if (
      key !== 'domain' &&
      key !== 'reasons' &&
      typeof messages[0] === 'string'
    )
      fields[fieldNames[key] ?? key] = messages[0];
  const code = error?.errors?.domain?.[0] ?? '';
  const messages: Record<string, string> = {
    VERIFICATION_CODE_INVALID:
      'That code is incorrect. Check your email and try again.',
    VERIFICATION_CODE_EXPIRED: 'That code has expired. Request a new code.',
    VERIFICATION_ATTEMPTS_EXCEEDED:
      'You have used all five attempts. Request a new code.',
    ACCOUNT_INACTIVE:
      'This account is inactive. Sign out to use another account.',
  };
  const status = result.response.status;
  const message =
    messages[code] ??
    (status === 401
      ? 'The email or password is incorrect, or your session has expired.'
      : status === 429
        ? 'Too many attempts. Please wait before trying again.'
        : status >= 500
          ? 'AbotSari is temporarily unavailable. Please try again shortly.'
          : status === 422
            ? 'Check the highlighted fields and try again.'
            : status === 403
              ? 'This account cannot continue. Sign out to use another account.'
              : 'Something went wrong. Please try again.');
  const retry = result.response.headers.get('Retry-After');
  const retryAfter = retry
    ? Number.isFinite(Number(retry))
      ? Number(retry)
      : Math.max(0, Math.ceil((Date.parse(retry) - Date.now()) / 1000))
    : 0;
  throw new AuthApiError(
    message,
    status,
    fields,
    code,
    Number.isFinite(retryAfter) ? retryAfter : 0,
    error?.errors?.reasons ?? [],
  );
}
export const ROLE_MISMATCH = 'ACCOUNT_ROLE_MISMATCH';
const headers = (token: string) => ({ Authorization: 'Bearer ' + token });
const deviceName = 'AbotSari ' + Platform.OS;
export const authApi = {
  /** `role` is the page's actor: the server refuses the other role's account with a 403. */
  login: (actor: AuthActor, values: SignInValues) =>
    unwrap<AuthResponse>(() =>
      getApiClient().POST('/auth/login', {
        body: {
          ...values,
          device_name: deviceName,
          role: actor === 'shopper' ? 'shopper' : 'store_owner',
        },
      }),
    ).catch((error: unknown) => {
      if (error instanceof AuthApiError && error.code === ROLE_MISMATCH)
        throw new AuthApiError(
          authActorConfig[actor].roleMismatch,
          error.status,
          {},
          error.code,
        );
      throw error;
    }),
  register: (actor: AuthActor, values: SignUpValues) =>
    unwrap<AuthResponse>(() =>
      getApiClient().POST(
        actor === 'shopper'
          ? '/auth/shoppers/register'
          : '/auth/store-owners/register',
        {
          body: {
            first_name: values.firstName,
            last_name: values.lastName,
            email: values.email,
            mobile_number: values.mobileNumber,
            password: values.password,
            password_confirmation: values.passwordConfirmation,
            device_name: deviceName,
          },
        },
      ),
    ),
  me: async (token: string, signal?: AbortSignal) =>
    (
      await unwrap<{ data: Account }>(() =>
        getApiClient().GET('/me', { headers: headers(token), signal }),
      )
    ).data,
  verify: async (token: string, code: string) =>
    (
      await unwrap<{ data: Account }>(() =>
        getApiClient().POST('/auth/verify-contact', {
          headers: headers(token),
          body: { code },
        }),
      )
    ).data,
  resend: (token: string) =>
    unwrap(() =>
      getApiClient().POST('/auth/resend-verification', {
        headers: headers(token),
      }),
    ),
  logout: (token: string) =>
    unwrap(() =>
      getApiClient().POST('/auth/logout', { headers: headers(token) }),
    ),
  /** The signed-in account, read with the stored token (the client adds it). */
  account: async (signal?: AbortSignal) =>
    (
      await unwrap<{ data: Account }>(() =>
        getApiClient().GET('/me', { signal }),
      )
    ).data,
  /** A 422 carries the server's messages on firstName / lastName / mobileNumber. */
  updateProfile: async (values: {
    firstName: string;
    lastName: string;
    mobileNumber: string;
  }) =>
    (
      await unwrap<{ data: Account }>(() =>
        getApiClient().PATCH('/me', {
          body: {
            first_name: values.firstName,
            last_name: values.lastName,
            mobile_number: values.mobileNumber,
          },
        }),
      )
    ).data,
  /** Revokes every session of this account, this phone's included. */
  logoutAll: () => unwrap(() => getApiClient().POST('/auth/logout-all')),
  /** A 409 `ACCOUNT_DEACTIVATION_BLOCKED` carries its blockers in `reasons`. */
  deactivate: () => unwrap(() => getApiClient().POST('/me/deactivate')),
  /** Always 202 for a well-formed email, whether or not an account has it. */
  forgotPassword: (email: string) =>
    unwrap(() =>
      getApiClient().POST('/auth/forgot-password', { body: { email } }),
    ),
  /** Revokes every session. A bad, used or expired link is a 422 on `email`. */
  resetPassword: (values: ResetPasswordValues) =>
    unwrap(() =>
      getApiClient().POST('/auth/reset-password', {
        body: {
          email: values.email,
          token: values.token,
          password: values.password,
          password_confirmation: values.passwordConfirmation,
        },
      }),
    ),
};
export function authError(error: unknown): AuthApiError {
  return error instanceof AuthApiError
    ? error
    : new AuthApiError(
        'Your session could not be saved securely. Please try again.',
      );
}
