import { submitted } from '../owner-bookings';
import type { OwnerBooking } from '../scan/scan-api';
import { centsOf } from './flow-api';

/**
 * Which booking-flow screen a booking is on, read only from what the server says about it. The
 * client never moves a booking between these: a mutation lands, the booking is re-read, and this
 * picks the screen again.
 */
export type FlowState =
  | 'review' // pending, and the store has the space and credits to take it
  | 'no-credits' // pending, but the server's acceptance_check says the store is short
  | 'expired'
  | 'declined'
  | 'cancelled'
  | 'active' // active or completed: nothing more is owed before arrival
  | 'awaiting' // payment due, nothing submitted yet
  | 'proof' // a submitted wallet payment is waiting for this owner
  | 'returned' // the owner returned a proof; the shopper's correction window is open
  | 'partial' // part of the activation payment is confirmed, a wallet part is still due
  | 'mixed' // Walk-In owing both a wallet part and cash
  | 'cash' // only cash is owed, at the counter
  | 'unknown';

/** What is still owed before activation, per method, in centavos. */
export function owedBy(b: OwnerBooking) {
  const cash = (b.payment_outstanding ?? [])
    .filter((o) => o.payment_method === 'cash')
    .reduce((sum, o) => sum + centsOf(o.amount), 0);
  const wallets = (b.payment_outstanding ?? []).filter(
    (o) => o.payment_method !== 'cash' && centsOf(o.amount) > 0,
  );
  return { cash, wallets };
}

/** Activation money already confirmed, in centavos: the server's allocations, nothing else. */
export const confirmedCents = (b: OwnerBooking) =>
  (b.payment_obligations ?? [])
    .filter((o) => o.direction === 'inbound' && o.due_stage === 'activation')
    .reduce((sum, o) => sum + centsOf(o.allocated_amount), 0);

/**
 * The owner returned a proof and the shopper's one correction window is open, with nothing new
 * submitted yet. Once a corrected proof arrives it is a proof to review again, not a return.
 */
export const correcting = (b: OwnerBooking) =>
  (b.payment_review_state?.rejected_attempts ?? 0) > 0 &&
  !!b.payment_correction_due_at &&
  submitted(b).length === 0;

export function flowState(b: OwnerBooking): FlowState {
  switch (b.status) {
    case 'pending': {
      const check = b.acceptance_check;
      return check &&
        (!check.credits.is_available || !check.capacity.is_available)
        ? 'no-credits'
        : 'review';
    }
    case 'expired':
      return 'expired';
    case 'declined':
      return 'declined';
    case 'cancelled':
      return 'cancelled';
    case 'active':
    case 'completed':
      return 'active';
    case 'payment_required': {
      const { cash, wallets } = owedBy(b);
      const sent = submitted(b);
      // Cash first: its confirm path is the owner's to take, whatever the wallet part is doing.
      if (cash > 0 && wallets.length > 0) return 'mixed';
      if (cash > 0) return 'cash';
      // A returned proof outranks a part already confirmed: the correction window is what's open.
      if (correcting(b)) return 'returned';
      if (confirmedCents(b) > 0) return 'partial';
      if (sent.length > 0) return 'proof';
      return 'awaiting';
    }
    default:
      if (__DEV__)
        console.warn(`[booking-flow] unknown booking status "${b.status}"`);
      return 'unknown';
  }
}

/** On-Demand with a cash fee: nothing is paid before activation, so accepting activates it. */
export const settlesAtClaim = (b: OwnerBooking) =>
  b.booking_type === 'on_demand' && b.service_fee_payment_method === 'cash';
