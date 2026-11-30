import { queryOptions } from '@tanstack/react-query';

import type { components } from '@/generated/api';
import { api, call } from '@/lib/api-client';

export type AdminUser = components['schemas']['UserResource'];

/** Same 202 for any email (KNOWN-PROBLEMS P10): the answer never says whether the email is an administrator. */
export const requestCode = (email: string) =>
  call(api().POST('/admin/auth/login', { body: { email } })).then(
    (body) => body.data,
  );

export const verifyCode = (
  challengeId: string,
  otp: string,
  deviceName: string,
) =>
  call(
    api().POST('/admin/auth/verify-otp', {
      body: { challenge_id: challengeId, otp, device_name: deviceName },
    }),
  ).then((body) => ({
    user: body.data as AdminUser,
    token: body.token,
    expiresAt: body.expires_at,
  }));

/** Deletes the token server-side. Called once, never retried. */
export const signOutRequest = () => call(api().POST('/admin/auth/logout'));

export const meQuery = queryOptions({
  queryKey: ['admin', 'me'],
  queryFn: () =>
    call(api().GET('/admin/me')).then((body) => body.data as AdminUser),
  staleTime: Infinity,
});
