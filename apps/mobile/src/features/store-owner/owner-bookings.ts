import { cents, decimal } from '@/features/booking/draft';
import { isMethod, type PaymentMethod } from '@/features/booking/wallets';
import { theme } from '@/theme/tokens';
import type { OwnerBooking } from './scan/scan-api';

// The Bookings page reads everything off the server's booking rows; these only sort and add up
// what the rows already say. Nothing here decides a status, a deadline or an amount owed.

export type OpenReference = NonNullable<
  OwnerBooking['open_payment_references']
>[number];
export type Wallet = PaymentMethod;

const refs = (b: OwnerBooking) => b.open_payment_references ?? [];
export const submitted = (b: OwnerBooking) =>
  refs(b).filter((r) => r.status === 'submitted');
export const cashDue = (b: OwnerBooking) =>
  refs(b).find((r) => r.status === 'cash_due');

/** Ready to verify: a receipt is in. Every other `payment_required` booking waits on the shopper. */
export function splitPayments(bookings: OwnerBooking[]) {
  const ready: OwnerBooking[] = [];
  const waiting: OwnerBooking[] = [];
  for (const b of bookings) (submitted(b).length ? ready : waiting).push(b);
  return { ready, waiting };
}

/** Adds server decimal strings in centavos; a missing value adds nothing. */
const total = (values: (string | null | undefined)[]) =>
  decimal(values.reduce((sum, v) => sum + (v ? cents(v) : 0), 0));

/** What the store is asked to advance: the Deferred COD each parcel requests. */
export const requestedAdvance = (b: OwnerBooking) =>
  total((b.parcels ?? []).map((p) => p.deferred_cod?.cod_amount));

/** COD the shopper prefunds by wallet, paid together with the parcel fee. */
export const codFunding = (b: OwnerBooking) =>
  total((b.payment_breakdown?.parcels ?? []).map((p) => p.digital_cod_amount));

/** What the shopper still owes before activation, per method, as the server counts it. */
const owed = (b: OwnerBooking) => b.payment_outstanding ?? [];

/**
 * The amount a Payments row expects. A ready row: the receipts to verify. A waiting row: everything
 * still owed, cash and wallets together. `null` when the server reports nothing owed.
 */
export function expected(b: OwnerBooking): string | null {
  const sent = submitted(b);
  const amounts = sent.length
    ? sent.map((r) => r.expected_amount)
    : owed(b).map((o) => o.amount);
  return amounts.length ? total(amounts) : null;
}

/** The methods a Payments row is about, each once: the receipts sent, else everything owed. */
export function wallets(b: OwnerBooking): Wallet[] {
  const sent = submitted(b);
  const methods = sent.length
    ? sent.map((r) => r.payment_method)
    : owed(b).map((o) => o.payment_method);
  return [...new Set<string>(methods)].filter(isMethod);
}

/** A waiting row is about cash at the counter only when no wallet is still owed. */
export const onlyCashOwed = (b: OwnerBooking) =>
  owed(b).length > 0 && owed(b).every((o) => o.payment_method === 'cash');

/**
 * On a ready row, what is owed beyond the receipts in hand: another wallet nothing was sent for,
 * or cash. Its clock keeps running (the server only pauses once every method is covered).
 */
export const owedBesides = (b: OwnerBooking) => {
  const sent = new Set<string>(submitted(b).map((r) => r.payment_method));
  return owed(b).filter((o) => !sent.has(o.payment_method));
};

export const isZero = (amount: string) => cents(amount) === 0;

/** "Payments" in the selected tab's ExtraBold `text-body-owner`, and "88" in its count badge: a tab's widest content. */
export const WIDEST_TAB_LABEL = 74;
export const WIDEST_COUNT = 16;

/**
 * How the Requests / Payments toggle fits: with its icons, without them, or one tab above the
 * other once even the label and count outgrow half the column (200% text). Measured, not cut by
 * width, so the owner's 393pt phone at Large text keeps the mock's icons.
 */
export function toggleLayout(
  width: number,
  fontScale: number,
  /** The widest tab label, in points at 1x; Parcels has no count badge. */
  widest = WIDEST_TAB_LABEL + WIDEST_COUNT,
  badge = true,
): 'icons' | 'plain' | 'stacked' {
  const { space, icon, layout } = theme;
  const gutter = width < layout.wideGutterWidth ? space[4] : space[6];
  // Half the column less the track's p-1 and the gap-1 between tabs, then the tab's own px-2.
  const tab = (width - 2 * gutter - 3 * space[1]) / 2 - 2 * space[2];
  // The label, gap-2, and the count badge with its px-2 either side.
  const content = widest * fontScale + (badge ? space[2] + 2 * space[2] : 0);
  if (content + icon.medium + space[2] <= tab) return 'icons';
  return content <= tab ? 'plain' : 'stacked';
}
