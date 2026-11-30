import { useQuery } from '@tanstack/react-query';
import { result } from '@/features/booking/booking-api';
import { cents, decimal } from '@/features/booking/draft';
import { getApiClient, type components } from '@/lib/api-client';
import type { OwnerBooking } from '../scan/scan-api';

export type OwnerReference = components['schemas']['PaymentReferenceResource'];
export type Allocation = { payment_obligation_id: number; amount: string };

const client = () => getApiClient();
const header = (key: string) => ({ header: { 'Idempotency-Key': key } });

/**
 * Every decision the owner makes on a booking or a payment. Each carries its Idempotency-Key and
 * none is retried, here or by Query: an uncertain result is re-read before anything is sent again.
 * The booking QR is sent only for a Walk-In decision; the server refuses it on any other type.
 */
export const flowApi = {
  accept: (booking: number, key: string, qr?: string) =>
    result(
      client().POST('/store-owner/bookings/{booking}/accept', {
        params: { path: { booking }, ...header(key) },
        body: qr ? { booking_qr: qr } : {},
      }),
    ).then((r) => r.data),
  decline: (booking: number, reason: string, key: string, qr?: string) =>
    result(
      client().POST('/store-owner/bookings/{booking}/decline', {
        params: { path: { booking }, ...header(key) },
        body: qr ? { reason, booking_qr: qr } : { reason },
      }),
    ).then((r) => r.data),
  /** The counted amount, and the obligations it pays when it is not the exact amount due. */
  cash: (
    booking: number,
    key: string,
    submitted: string,
    allocations?: Allocation[],
  ) =>
    result(
      client().POST('/store-owner/bookings/{booking}/cash-confirmations', {
        params: { path: { booking }, ...header(key) },
        // The contract types these decimals as numbers; two-decimal strings parse back exactly.
        body: allocations
          ? {
              submitted_amount: Number(submitted),
              allocations: allocations.map((a) => ({
                ...a,
                amount: Number(a.amount),
              })),
            }
          : { submitted_amount: Number(submitted) },
      }),
    ).then((r) => r.data),
  confirm: (reference: number, key: string) =>
    result(
      client().POST(
        '/store-owner/payment-references/{paymentReference}/confirm',
        { params: { path: { paymentReference: reference }, ...header(key) } },
      ),
    ).then((r) => r.data),
  reject: (reference: number, reason: string, key: string) =>
    result(
      client().POST(
        '/store-owner/payment-references/{paymentReference}/reject',
        {
          params: { path: { paymentReference: reference }, ...header(key) },
          body: { reason },
        },
      ),
    ).then((r) => r.data),
};

export const ownerReferenceKey = (id: number) =>
  ['store-owner', 'payment-references', id] as const;

/** One submitted payment as the owner reviews it: amounts, variance, reference, proof. */
export function useOwnerReference(id: number) {
  return useQuery({
    queryKey: ownerReferenceKey(id),
    queryFn: () =>
      result(
        client().GET('/store-owner/payment-references/{paymentReference}', {
          params: { path: { paymentReference: id } },
        }),
      ).then((r) => r.data),
    enabled: Number.isInteger(id) && id > 0,
  });
}

/** The proof the owner last returned on this booking, with the reason the shopper was given. */
export function useReturnedProof(booking: number, enabled: boolean) {
  return useQuery({
    queryKey: ['store-owner', 'payment-references', 'returned', booking],
    queryFn: () =>
      result(
        client().GET('/store-owner/payment-references', {
          params: {
            query: { booking_id: booking, status: 'rejected', per_page: 1 },
          },
        }),
      ).then((r) => r.data[0] ?? null),
    enabled,
  });
}

/** Centavos of a server amount, unsigned (a variance's direction is its classification); missing is zero. */
export const centsOf = (value: string | null | undefined) =>
  value ? cents(value.replace('-', '')) : 0;

/** The inbound activation obligations still open for one method, oldest first, as the server orders them. */
export const openActivation = (b: OwnerBooking, method: string) =>
  (b.payment_obligations ?? [])
    .filter(
      (o) =>
        o.direction === 'inbound' &&
        o.due_stage === 'activation' &&
        o.payment_method === method &&
        centsOf(o.outstanding_amount) > 0,
    )
    .sort((a, c) => a.id - c.id);

/**
 * The allocation lines for a counted cash amount. The exact amount needs none: the server pays
 * every open cash obligation itself. A short count pays them oldest first, the order the server's
 * own exact allocation uses, so the part still owed is the latest obligation. An over-count pays
 * each in full; the server records the surplus.
 */
export function cashAllocations(
  b: OwnerBooking,
  counted: number,
): Allocation[] | undefined {
  const open = openActivation(b, 'cash');
  const due = open.reduce((sum, o) => sum + centsOf(o.outstanding_amount), 0);
  if (counted === due) return undefined;
  let left = Math.min(counted, due);
  const lines: Allocation[] = [];
  for (const o of open) {
    if (left <= 0) break;
    const take = Math.min(left, centsOf(o.outstanding_amount));
    lines.push({ payment_obligation_id: o.id, amount: decimal(take) });
    left -= take;
  }
  return lines;
}
