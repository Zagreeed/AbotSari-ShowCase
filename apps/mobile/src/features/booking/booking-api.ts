import { getApiClient, type components, type paths } from '@/lib/api-client';
import { filePart } from './booking-native';
import type { PaymentMethod } from './wallets';
import type { BookingType } from './draft';
export type Booking = components['schemas']['BookingResource'];
export type Store = components['schemas']['PublicStoreResource'];
export type BookingOptions = components['schemas']['BookingOptionsResource'];
export type CreateBooking = components['schemas']['CreateBookingRequest'];
export type Quote =
  paths['/stores/{store}/booking-quote']['post']['responses'][200]['content']['application/json']['data'];
export type Payment = components['schemas']['PaymentReferenceResource'];
export type Obligation = components['schemas']['PaymentObligationResource'];
export type Rating = components['schemas']['RatingResource'];
export type RatingBody = components['schemas']['StoreRatingRequest'];
export type Method = PaymentMethod;
export type BookingListFilters = Pick<
  NonNullable<paths['/bookings']['get']['parameters']['query']>,
  'scope' | 'status' | 'from' | 'sort'
>;
export class BookingApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public fields: Record<string, string[]> = {},
    /** The business-rule code the server sends as `errors.domain[0]`, when there is one. */
    public code?: string,
    /** Seconds the server's `Retry-After` asks for on a 429. Never a client guess. */
    public retryAfter?: number,
  ) {
    super(message);
  }
  get uncertain() {
    return this.status === 0 || this.status >= 500;
  }
}
/** The connection dropped before an answer came back: whether it went through is unknown. */
export const INTERRUPTED =
  'The connection dropped. Check whether it went through before you try again.';

/**
 * What the screen says for a refusal. A business-rule refusal (it has a code) and a 422 carry
 * messages written for people; Laravel's own texts ("Unauthenticated.", "Server Error", "No query
 * results for model …") never reach the screen.
 */
function refusalMessage(
  status: number,
  message: string | undefined,
  code: string | undefined,
) {
  if (message && (code || status === 422)) return message;
  if (status === 401) return 'Your session has ended. Sign in again.';
  if (status === 403) return 'Your account can’t do this.';
  if (status === 404) return 'We couldn’t find this. It may have been removed.';
  if (status === 429)
    return 'Too many tries just now. Wait a minute, then try again.';
  if (status >= 500)
    return 'Something went wrong on our side. Try again in a moment.';
  return 'This didn’t load. Refresh to try again.';
}

/** Any failure as a BookingApiError; a thrown non-API error is an interrupted call, never shown raw. */
export const asApiError = (caught: unknown) =>
  caught instanceof BookingApiError ? caught : new BookingApiError(INTERRUPTED);

export async function result<T>(
  promise: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let response;
  try {
    response = await promise;
  } catch {
    throw new BookingApiError(INTERRUPTED);
  }
  if (response.response.ok && response.data !== undefined) return response.data;
  const error = response.error as
    { message?: string; errors?: Record<string, string[]> } | undefined;
  const wait = Number(response.response.headers?.get('Retry-After'));
  const code = error?.errors?.domain?.[0];
  throw new BookingApiError(
    refusalMessage(response.response.status, error?.message, code),
    response.response.status,
    error?.errors,
    code,
    Number.isFinite(wait) && wait > 0 ? wait : undefined,
  );
}
export const bookingApi = {
  options: () =>
    result(getApiClient().GET('/booking-options')).then((r) => r.data),
  store: (store: number) =>
    result(
      getApiClient().GET('/stores/{store}', { params: { path: { store } } }),
    ).then((r) => r.data),
  availability: (
    store: number,
    query?: { parcel_count?: number; booking_type?: BookingType },
  ) =>
    result(
      getApiClient().GET('/stores/{store}/availability', {
        params: { path: { store }, query },
      }),
    ).then((r) => r.data),
  ratings: (store: number, page = 1) =>
    result(
      getApiClient().GET('/stores/{store}/ratings', {
        params: { path: { store }, query: { page, per_page: 15 } },
      }),
    ),
  quote: (store: number, body: CreateBooking) =>
    result(
      getApiClient().POST('/stores/{store}/booking-quote', {
        params: { path: { store } },
        body,
      }),
    ).then((r) => r.data),
  create: (body: CreateBooking, key: string) =>
    result(
      getApiClient().POST('/bookings', {
        body,
        params: { header: { 'Idempotency-Key': key } },
      }),
    ).then((r) => r.data),
  list: (page = 1, filters: BookingListFilters = {}) =>
    result(
      getApiClient().GET('/bookings', {
        params: { query: { ...filters, page, per_page: 15 } },
      }),
    ),
  detail: (booking: number) =>
    result(
      getApiClient().GET('/bookings/{booking}', {
        params: { path: { booking } },
      }),
    ).then((r) => r.data),
  qr: (booking: number) =>
    result(
      getApiClient().GET('/bookings/{booking}/booking-qr', {
        params: { path: { booking } },
      }),
    ).then((r) => r.data),
  /**
   * OS-16. The parcel's active claim credential, minted server-side the moment the owner records
   * receipt. `qr_payload` is nullable and the ~10-minute expiry is the server's, not ours: this
   * only ever renders what the API returned.
   */
  claimQr: (booking: number, parcel: number) =>
    result(
      getApiClient().GET('/bookings/{booking}/parcels/{parcel}/claim-qr', {
        params: { path: { booking, parcel } },
      }),
    ).then((r) => r.data),
  /**
   * OS-17. Invalidates the current credential and issues the next generation. Rate limited to 5
   * an hour by the server, which answers CLAIM_QR_RATE_LIMITED past that.
   */
  regenerateClaimQr: (booking: number, parcel: number, key: string) =>
    result(
      getApiClient().POST(
        '/bookings/{booking}/parcels/{parcel}/claim-qr/regenerate',
        {
          params: {
            path: { booking, parcel },
            header: { 'Idempotency-Key': key },
          },
        },
      ),
    ).then((r) => r.data),
  paymentPage: (booking: number, page = 1) =>
    result(
      getApiClient().GET('/bookings/{booking}/payment-references', {
        params: { path: { booking }, query: { page, per_page: 15 } },
      }),
    ),
  payments: (booking: number) =>
    result(
      getApiClient().GET('/bookings/{booking}/payment-references', {
        params: { path: { booking } },
      }),
    ).then((r) => r.data),
  cancel: (booking: number, reason: string, key: string) =>
    result(
      getApiClient().POST('/bookings/{booking}/cancel', {
        params: { path: { booking }, header: { 'Idempotency-Key': key } },
        body: { reason },
      }),
    ).then((r) => r.data),
  operation: (
    scope: 'booking.create' | 'payment.booking.submit' | 'booking.cancel',
    key: string,
  ) =>
    result(
      getApiClient().GET('/shopper-operations', {
        params: { query: { scope, key } },
      }),
    ).then((r) => r.data),
  closeOperation: (
    scope: 'booking.create' | 'payment.booking.submit' | 'booking.cancel',
    key: string,
  ) =>
    result(
      getApiClient().POST('/shopper-operations/close', {
        body: { scope, key },
      }),
    ).then((r) => r.data),
  /**
   * One rating per booking. A repeat answers 409 RATING_ALREADY_EXISTS rather than posting twice,
   * so an attempt whose result was lost can be resolved by re-reading the booking's `rating`.
   */
  rate: (booking: number, body: RatingBody) =>
    result(
      getApiClient().POST('/bookings/{booking}/rating', {
        params: { path: { booking } },
        body,
      }),
    ).then((r) => r.data),
  /** Allowed until the rating's `editable_until`; after it the server answers 409. */
  editRating: (booking: number, body: RatingBody) =>
    result(
      getApiClient().PATCH('/bookings/{booking}/rating', {
        params: { path: { booking } },
        body,
      }),
    ).then((r) => r.data),
  pay: (
    booking: number,
    body: components['schemas']['SubmitPaymentReferenceRequest'],
    key: string,
    proof?: { uri: string; name: string; type: string },
  ) =>
    result(
      getApiClient().POST('/bookings/{booking}/payment-references', {
        params: { path: { booking }, header: { 'Idempotency-Key': key } },
        body,
        bodySerializer: () => {
          const form = new FormData();
          form.append('payment_method', body.payment_method ?? 'gcash');
          form.append('submitted_amount', String(body.submitted_amount));
          if (body.external_reference)
            form.append('external_reference', body.external_reference);
          body.allocations?.forEach((a, i) => {
            form.append(
              `allocations[${i}][payment_obligation_id]`,
              String(a.payment_obligation_id),
            );
            form.append(`allocations[${i}][amount]`, String(a.amount));
          });
          if (proof) form.append('proof', filePart(proof), proof.name);
          return form;
        },
      }),
    ).then((r) => r.data),
};
