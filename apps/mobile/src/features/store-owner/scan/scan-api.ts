import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getApiClient, type components } from '@/lib/api-client';
import { result } from '@/features/booking/booking-api';

export type OwnerBooking = components['schemas']['BookingResource'];
export type OwnerParcel = components['schemas']['ParcelResource'];
export type Verification = components['schemas']['ClaimVerificationResource'];

const client = () => getApiClient();
const header = (key: string) => ({ header: { 'Idempotency-Key': key } });

/** Every scan call. None of them is retried here or by Query: the screens decide what happens next. */
export const scanApi = {
  /** `null` is the server's own "invalid": wrong code, expired, another store's, or not releasable now. */
  verify: async (qr: string): Promise<Verification | null> => {
    const { data } = await result(
      client().POST('/store-owner/claim-verifications', {
        body: { qr_payload: qr },
      }),
    );
    return 'id' in data ? data : null;
  },
  /** `null` is the server's `valid: false`; it never says why, so neither do we. */
  preview: async (qr: string) => {
    const { data } = await result(
      client().POST('/store-owner/booking-acceptances', {
        body: { booking_qr: qr },
      }),
    );
    return 'booking_id' in data && data.valid ? data : null;
  },
  complete: (verification: number, key: string) =>
    result(
      client().POST(
        '/store-owner/claim-verifications/{verification}/complete',
        {
          params: { path: { verification }, ...header(key) },
        },
      ),
    ).then((r) => r.data),
  /** The shopper paid back a Deferred COD in cash at the counter; the server prices it. */
  confirmReimbursement: (booking: number, parcel: number, key: string) =>
    result(
      client().POST(
        '/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/confirm-reimbursement',
        {
          params: { path: { booking, parcel }, ...header(key) },
          body: { payment_method: 'cash' },
        },
      ),
    ).then((r) => r.data),
  /** A claim-settled booking's cash fee, collected at the counter with no repayment to carry it. */
  collectClaimFee: (booking: number, key: string) =>
    result(
      client().POST('/store-owner/bookings/{booking}/claim-fee', {
        params: { path: { booking }, ...header(key) },
      }),
    ).then((r) => r.data),
};

export const ownerBookingKey = (id: number) =>
  ['store-owner', 'bookings', id] as const;

/** The owner's view of one booking: the shopper's name, every parcel, and where the booking stands. */
export function useOwnerBooking(id: number) {
  return useQuery({
    queryKey: ownerBookingKey(id),
    queryFn: () =>
      result(
        client().GET('/store-owner/bookings/{booking}', {
          params: { path: { booking: id } },
        }),
      ).then((r) => r.data),
    enabled: Number.isInteger(id) && id > 0,
  });
}

/**
 * After a scan mutation lands, every owner figure it can move — the booking, Home's counts, the
 * parcel space — is stale. One prefix covers them all.
 */
export function useRefreshOwner() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['store-owner'] });
}
