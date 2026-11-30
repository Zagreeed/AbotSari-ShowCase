import { useEffect, useState } from 'react';
import { getAuthToken } from '@/lib/auth-token';
import { getEnvironment } from '@/lib/environment';

/**
 * The `<Image>` source for a private API file, such as an application document or a payment QR.
 * It is an array on purpose: React Native's Android Image forwards `headers` only from an array
 * source and drops them from a single object, so the photo was requested without the bearer token,
 * refused, and drew nothing. `cache: 'default'` suits files that rarely change, such as a store's
 * storefront photo; evidence and QR images keep `'reload'`.
 */
export const privateImage = (
  path: string,
  token: string,
  cache: 'reload' | 'default' = 'reload',
) => [
  {
    uri: `${getEnvironment().EXPO_PUBLIC_API_BASE_URL}${path}`,
    headers: { Authorization: `Bearer ${token}` },
    cache,
  },
];

/** The bearer token for `privateImage`, which `Image` fetches itself rather than through the api client. */
export function useAuthToken() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    void getAuthToken().then(setToken);
  }, []);
  return token;
}
