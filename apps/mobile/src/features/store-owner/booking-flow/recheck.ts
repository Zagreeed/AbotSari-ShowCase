import type { UseQueryResult } from '@tanstack/react-query';
import type { OwnerBooking } from '../scan/scan-api';
import type { OwnerReference } from './flow-api';
import { confirmedCents } from './flow-state';
import type { Rechecker } from './use-flow-mutation';

/** Everything a booking decision can move: its status, its money, and its open payments. */
const stamp = (b: OwnerBooking) =>
  [
    b.status,
    b.updated_at,
    confirmedCents(b),
    (b.open_payment_references ?? [])
      .map((r) => `${r.id}:${r.status}`)
      .join(','),
  ].join('|');

/**
 * After an unknown result: re-read the booking and compare it with the copy that was on screen
 * when the decision was sent. A failed re-read is not an answer, so it says so rather than guessing.
 */
export const recheckBooking = (
  query: UseQueryResult<OwnerBooking, Error>,
): Rechecker => ({
  snapshot: () => (query.data ? stamp(query.data) : null),
  check: async (before) => {
    const fresh = await query.refetch();
    if (!fresh.data || fresh.isError) return 'failed';
    return before !== null && stamp(fresh.data) === before ? 'same' : 'changed';
  },
});

/** The same for a payment: a confirm or reject moves it off `submitted`. */
export const recheckReference = (
  query: UseQueryResult<OwnerReference, Error>,
): Rechecker => ({
  snapshot: () => null,
  check: async () => {
    const fresh = await query.refetch();
    if (!fresh.data || fresh.isError) return 'failed';
    return fresh.data.status === 'submitted' ? 'same' : 'changed';
  },
});
