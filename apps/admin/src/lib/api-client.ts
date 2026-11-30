import createClient, { type Client, type Middleware } from 'openapi-fetch';

import type { paths } from '@/generated/api';

import { ApiError, NETWORK_MESSAGE, toApiError } from './api-error';
import { apiBaseUrl } from './env';
import { endSession } from './session';
import { getToken } from './token';

const PUBLIC = /\/admin\/auth\/(login|verify-otp)$/;
const LOGOUT = /\/admin\/auth\/logout$/;

const auth: Middleware = {
  onRequest({ request }) {
    request.headers.set('Accept', 'application/json');
    const token = PUBLIC.test(new URL(request.url).pathname)
      ? null
      : getToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    return request;
  },
  onResponse({ request, response }) {
    // An expired token is 401 (Sanctum); a revoked or deactivated admin is 403 (EnsureAdministrator).
    // Sign-out handles its own answer, so it never bounces the admin to "session ended".
    const path = new URL(request.url).pathname;
    if (
      request.headers.has('Authorization') &&
      !LOGOUT.test(path) &&
      (response.status === 401 || response.status === 403)
    ) {
      endSession(response.status === 403 ? 'revoked' : 'expired');
    }
    return response;
  },
};

let client: Client<paths> | undefined;

export function api(): Client<paths> {
  if (client) return client;
  client = createClient<paths>({
    baseUrl: apiBaseUrl(),
    fetch: async (request) => {
      const controller = new AbortController();
      const cancel = () => controller.abort();
      request.signal.addEventListener('abort', cancel);
      if (request.signal.aborted) controller.abort();
      const timer = setTimeout(cancel, 15_000);
      try {
        return await fetch(request, { signal: controller.signal });
      } finally {
        clearTimeout(timer);
        request.signal.removeEventListener('abort', cancel);
      }
    },
  });
  client.use(auth);
  return client;
}

/**
 * Awaits an openapi-fetch call and returns its data, or throws an ApiError: the server's answer
 * for a non-2xx, status 0 when no answer came back.
 */
export async function call<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: Awaited<typeof request>;
  try {
    result = await request;
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError')
      throw new ApiError(0, NETWORK_MESSAGE);
    if (cause instanceof ApiError) throw cause;
    throw new ApiError(0, NETWORK_MESSAGE);
  }
  if (!result.response.ok) throw toApiError(result.response, result.error);
  return result.data as T;
}
