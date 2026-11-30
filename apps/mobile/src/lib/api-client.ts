import createClient, { type Client, type Middleware } from 'openapi-fetch';

import type { paths } from '@/generated/api';
import { getAuthToken } from '@/lib/auth-token';
import { getEnvironment } from '@/lib/environment';

const authMiddleware: Middleware = {
  async onRequest({ request }) {
    const isPublicAuth = /\/auth\/(login|.*register)$/.test(
      new URL(request.url).pathname,
    );
    const token =
      request.headers.has('Authorization') || isPublicAuth
        ? null
        : await getAuthToken();

    if (
      token &&
      !request.headers.has('Authorization') &&
      !/\/auth\/(login|.*register)$/.test(new URL(request.url).pathname)
    ) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }

    request.headers.set('Accept', 'application/json');

    return request;
  },
};

let cachedClient: Client<paths> | undefined;

export function getApiClient(): Client<paths> {
  if (cachedClient) return cachedClient;
  const apiClient = createClient<paths>({
    baseUrl: getEnvironment().EXPO_PUBLIC_API_BASE_URL,
    fetch: async (request) => {
      const controller = new AbortController();
      const cancel = () => controller.abort();
      request.signal.addEventListener('abort', cancel);
      if (request.signal.aborted) controller.abort();
      // ponytail: path-based; a per-request timeout option if more upload routes appear.
      const upload =
        request.method === 'POST' &&
        /\/(documents|payment-references|receive|receipt-photo|courier-settlement\/payment|issues)$/.test(
          new URL(request.url).pathname,
        );
      // A top-up start, check or cancel waits on PayMongo: up to 20s a call, three for a cancel.
      const paymongo = (
        request.method === 'POST'
          ? /\/credit-purchases(\/\d+\/cancel)?$/
          : /\/credit-purchases\/\d+$/
      ).test(new URL(request.url).pathname);
      // A photo upload on mobile data can outlast the 15s every other call gets.
      const timer = setTimeout(cancel, upload || paymongo ? 60000 : 15000);
      try {
        return await fetch(request, { signal: controller.signal });
      } finally {
        clearTimeout(timer);
        request.signal.removeEventListener('abort', cancel);
      }
    },
  });

  apiClient.use(authMiddleware);
  cachedClient = apiClient;
  return apiClient;
}

export type { components, paths } from '@/generated/api';
