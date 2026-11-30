import { z } from 'zod';
import type { Booking, CreateBooking, Method, Quote } from './booking-api';
import { categoryValues } from './parcel-category';
import { isWallet, WALLETS, type EWallet } from './wallets';
export type BookingType = 'walk_in' | 'pre_scheduled' | 'on_demand';
export const bookingTypes: { value: BookingType; label: string }[] = [
  { value: 'walk_in', label: 'Walk-In' },
  { value: 'pre_scheduled', label: 'Pre-Scheduled' },
  { value: 'on_demand', label: 'On-Demand' },
];
// Barangay and city are often already spelled out inside the address line, so joining all
// three blindly repeats them and costs a whole extra line.
// Shopper-facing wording for BookingStatus. Internal enum names never reach the UI.
export const statusNames: Record<string, string> = {
  pending: 'Waiting for store acceptance',
  payment_required: 'Payment required',
  active: 'Booking active',
  cancelled: 'Booking cancelled',
  declined: 'Request declined',
  expired: 'Request expired',
  completed: 'Booking completed',
};
// Shopper-facing wording for ParcelStatus. Custody, in the shopper's terms rather than the
// backend's: an unrecognised value must not leak the enum, and must not read as progress.
export const parcelStatusNames: Record<string, string> = {
  pending: 'Awaiting delivery',
  received: 'Held by the store',
  claimed: 'Released to you',
  expired: 'Reservation expired',
};
// Shopper-facing wording for ParcelSize. An unrecognised value must not leak the enum.
export const sizeNames: Record<string, string> = {
  small: 'Small',
  medium: 'Medium',
};
// How a submitted amount differs from the one owed, read as language. The row states the
// direction; the amount beside it is already the absolute difference.
export const varianceNames: Record<string, string> = {
  underpayment: 'Short by',
  overpayment: 'Over by',
};
export const storeAddress = (...parts: (string | null | undefined)[]) =>
  parts
    .map((part) => part?.trim())
    .filter((part): part is string => !!part)
    .filter((part, i, kept) => !kept.slice(0, i).some((e) => e.includes(part)))
    .join(', ');
export { methodName } from './wallets';
export function cents(value: string | number): number {
  const text = String(value);
  if (!/^\d+(\.\d{1,2})?$/.test(text))
    throw new Error('Enter an amount with at most two decimal places.');
  const [whole, fraction = ''] = text.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount)) throw new Error('Amount is too large.');
  return amount;
}
export const decimal = (amount: number) =>
  `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, '0')}`;
/**
 * What the shopper still owes to activate a booking, read off the server's obligations. The status
 * screen and the bookings list both use this, so the two can never disagree about what is due.
 * `cashOnly` means no wallet is owed at all: the whole balance is cash at the counter.
 */
export function activationDue(b: Booking) {
  const due = (b.payment_obligations ?? []).filter(
    (o) =>
      o.direction === 'inbound' &&
      o.due_stage === 'activation' &&
      cents(o.outstanding_amount) > 0,
  );
  const providers = [
    ...new Set(due.map((o) => o.payment_method).filter(isWallet)),
  ];
  const cashOnly =
    providers.length === 0 && due.some((o) => o.payment_method === 'cash');
  return { due, providers, cashOnly };
}
/**
 * What the shopper hands over in cash at the counter to claim what the store holds, read off the
 * server: each held parcel whose COD the store fronted, and the booking's claim-stage fee once,
 * while no claim has paid it. The premium comes from the breakdown, because its charge is only
 * created when the store records the repayment. Each line's `total` is the server's cash total for
 * claiming that parcel next, which carries the fee while it is still owed.
 */
export function counterDue(b: Booking) {
  const parcels = b.parcels ?? [];
  const lines = parcels.flatMap((p) => {
    const d = p.deferred_cod;
    if (
      p.status !== 'received' ||
      !d ||
      (d.status !== 'paid_by_store' && d.status !== 'defaulted')
    )
      return [];
    const byCash = d.reimbursement_breakdown.options.find(
      (o) => o.payment_method === 'cash',
    );
    if (!byCash) return [];
    return [
      {
        parcel: p,
        principal: d.reimbursement_breakdown.principal_amount,
        premium: byCash.premium_fee,
        premiumRate: d.reimbursement_breakdown.premium_rate,
        total: byCash.total_due,
        dueAt: d.reimbursement_due_at,
        overdue: d.is_overdue || d.status === 'defaulted',
      },
    ];
  });
  const fee = parcels.some((p) => p.status === 'received')
    ? ((b.payment_obligations ?? []).find(
        (o) =>
          o.parcel_id === null &&
          o.type === 'service_fee' &&
          o.due_stage === 'claim' &&
          o.direction === 'inbound' &&
          cents(o.outstanding_amount) > 0,
      )?.outstanding_amount ?? null)
    : null;
  const total = lines.reduce(
    (sum, l) => sum + cents(l.principal) + cents(l.premium),
    fee ? cents(fee) : 0,
  );
  return { lines, fee, total };
}
export const peso = (amount: string | number) =>
  `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const philippineTime = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(value)) + ' PHT'
    : 'Not provided';
// Calendar dates travel as YYYY-MM-DD in Philippine time; noon UTC keeps day arithmetic clear of
// any offset.
const dayMs = 86400000;
const dayNumber = (date: string) => Date.parse(`${date}T12:00:00Z`) / dayMs;
export const manilaToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(
    new Date(),
  );
export const addDays = (date: string, days: number) =>
  new Date((dayNumber(date) + days) * dayMs).toISOString().slice(0, 10);
export const daysBetween = (from: string, until: string) =>
  dayNumber(until) - dayNumber(from);
const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(dayNumber(value));
// Mirrors `booking.expected_window_max_days`; the server re-checks it.
export const expectedWindowMaxDays = 14;
const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', ...options }).format(
    new Date(`${date}T12:00:00Z`),
  );
export const calendarDate = (date: string) =>
  dayLabel(date, { month: 'short', day: 'numeric', year: 'numeric' });
/** "Jun 10 – 17, 2026", "Jun 28 – Jul 3, 2026", or one date when the window is a single day. */
export function dateRangeLabel(
  from: string | null | undefined,
  until: string | null | undefined,
) {
  if (!from || !until || !isDate(from) || !isDate(until)) return 'Not provided';
  if (from === until) return calendarDate(from);
  const sameYear = from.slice(0, 4) === until.slice(0, 4);
  const sameMonth = sameYear && from.slice(5, 7) === until.slice(5, 7);
  const start = dayLabel(from, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  // Hermes has no formatRange, and a day-plus-year format renders oddly, so the shared-month
  // end is composed from its day and year.
  const end = sameMonth
    ? `${dayLabel(until, { day: 'numeric' })}, ${until.slice(0, 4)}`
    : calendarDate(until);
  return `${start} – ${end}`;
}
// Countdown for a server-issued expiry. The client only formats the remaining time; it never
// decides that a credential is still valid.
export const remainingTime = (ms: number) => {
  if (ms <= 0) return 'Expired';
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};
export const parcelSchema = z.object({
  size: z.enum(['small', 'medium']),
  isCod: z.boolean(),
  codAmount: z.string(),
  courier: z.string().max(100),
  tracking: z.string().max(100),
  description: z.string().max(1000),
  // Null until the shopper picks one; the server requires it on every new parcel.
  category: z.enum(categoryValues).nullable(),
  expectedFrom: z.string(),
  expectedUntil: z.string(),
  // Null until the shopper picks one. A funding mode is a money decision, so it is asked
  // rather than assumed — a default here is also wrong whenever the store omits that method.
  funding: z.enum(['cash', 'digital', 'mixed', 'deferred']).nullable(),
  provider: z.enum(WALLETS as [EWallet, ...EWallet[]]),
  digitalAmount: z.string(),
});
export type ParcelDraft = z.infer<typeof parcelSchema>;
export type Draft = {
  type: BookingType | null;
  parcels: ParcelDraft[];
  method: Method | null;
  notes: string;
};
export const emptyParcel = (): ParcelDraft => ({
  size: 'small',
  isCod: false,
  codAmount: '',
  courier: '',
  tracking: '',
  description: '',
  category: null,
  expectedFrom: '',
  expectedUntil: '',
  funding: null,
  provider: 'gcash',
  digitalAmount: '',
});
export const emptyDraft = (): Draft => ({
  type: null,
  parcels: [emptyParcel()],
  method: null,
  notes: '',
});
/**
 * Whether this booking settles entirely in cash at the counter: On-Demand, with at least one COD
 * parcel and every COD parcel Deferred. The store fronts the courier, so nothing is owed online
 * before activation and the service fee is handed over with the reimbursement at the claim. One
 * prefunded parcel beside a Deferred one cancels it — that shopper has online money by
 * demonstration. `StoreEligibilityService::evaluate()` is the authority; this mirrors it so the
 * wizard never offers a method the server would reject.
 */
export function deferredCashFee(draft: Draft): boolean {
  const cod = draft.parcels.filter((p) => p.isCod);
  return (
    draft.type === 'on_demand' &&
    cod.length > 0 &&
    cod.every((p) => p.funding === 'deferred')
  );
}

export type ParcelErrors = Partial<Record<keyof ParcelDraft, string>>;

export function parcelErrors(
  parcel: ParcelDraft,
  type: BookingType | null,
  horizon: number,
  funding = false,
): ParcelErrors {
  const errors: ParcelErrors = {};
  const parsed = parcelSchema.safeParse(parcel);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof ParcelDraft;
      errors[field] ??= issue.message;
    }
  }
  if (parcel.isCod && !errors.codAmount) {
    try {
      if (!parcel.codAmount.trim()) errors.codAmount = 'Enter the COD amount.';
      else if (cents(parcel.codAmount) <= 0)
        errors.codAmount = 'Enter a COD amount above ₱0.';
      else if (cents(parcel.codAmount) > 99999999900)
        errors.codAmount = 'That COD amount is too large. Check it again.';
      // Whole pesos only, as the server requires, so no total a shopper pays has centavos.
      else if (cents(parcel.codAmount) % 100 !== 0)
        errors.codAmount = 'Enter a whole peso amount, without centavos.';
    } catch {
      errors.codAmount = 'Enter the COD amount in whole pesos, like 1500.';
    }
  }
  if (
    funding &&
    parcel.isCod &&
    parcel.funding === 'mixed' &&
    !errors.codAmount
  ) {
    try {
      if (
        cents(parcel.digitalAmount) <= 0 ||
        cents(parcel.digitalAmount) >= cents(parcel.codAmount)
      )
        errors.digitalAmount =
          'The digital portion must be positive and smaller than the COD amount.';
      else if (cents(parcel.digitalAmount) % 100 !== 0)
        errors.digitalAmount = 'Enter a whole peso amount, without centavos.';
    } catch {
      errors.digitalAmount =
        'Enter a valid COD amount with at most two decimal places.';
    }
  }
  if (!parcel.category) errors.category = 'Choose what’s inside this parcel.';
  if (type === 'pre_scheduled') {
    const today = manilaToday();
    const { expectedFrom: from, expectedUntil: until } = parcel;
    if (!isDate(from))
      errors.expectedFrom = 'Choose the earliest arrival date.';
    else if (daysBetween(today, from) < 0)
      errors.expectedFrom = 'The earliest arrival date cannot be in the past.';
    if (!isDate(until))
      errors.expectedUntil = 'Choose the latest arrival date.';
    else if (isDate(from) && daysBetween(from, until) < 0)
      errors.expectedUntil =
        'The latest date must be on or after the earliest.';
    else if (daysBetween(today, until) > horizon)
      errors.expectedUntil = `Choose a latest date within ${horizon} days.`;
    else if (isDate(from) && daysBetween(from, until) > expectedWindowMaxDays)
      errors.expectedUntil = `Keep the window to ${expectedWindowMaxDays} days or fewer.`;
  }
  if (funding && parcel.isCod && !parcel.funding)
    errors.funding = 'Choose how this parcel’s COD will be funded.';
  if (
    funding &&
    parcel.isCod &&
    parcel.funding === 'deferred' &&
    type !== 'on_demand'
  )
    errors.funding = 'Deferred COD is available for On-Demand only.';
  if (
    funding &&
    parcel.isCod &&
    type !== 'walk_in' &&
    (parcel.funding === 'cash' || parcel.funding === 'mixed')
  )
    errors.funding =
      type === 'on_demand'
        ? 'On-Demand COD is funded online or through Deferred COD.'
        : 'Pre-Scheduled COD is funded online.';
  return errors;
}

export function validateParcel(
  parcel: ParcelDraft,
  type: BookingType | null,
  horizon: number,
  funding = false,
): string | null {
  return Object.values(parcelErrors(parcel, type, horizon, funding))[0] ?? null;
}
export function payload(
  draft: Draft,
  store: number,
  terms: string,
): CreateBooking {
  if (!draft.type || !draft.method)
    throw new Error('Choose a booking type and service-fee method.');
  if (draft.parcels.some((p) => !p.category))
    throw new Error('Choose what is inside every parcel.');
  return {
    store_id: store,
    booking_type: draft.type,
    service_fee_payment_method: draft.method,
    terms_version: terms as CreateBooking['terms_version'],
    notes: draft.notes,
    parcels: draft.parcels.map((p) => ({
      size_category: p.size,
      is_cod: p.isCod,
      courier_name: p.courier || null,
      tracking_number: p.tracking || null,
      description: p.description || null,
      content_category: p.category!,
      ...(draft.type === 'pre_scheduled'
        ? { expected_from: p.expectedFrom, expected_until: p.expectedUntil }
        : {}),
      ...(p.isCod
        ? {
            cod_amount: decimal(cents(p.codAmount)),
            deferred_cod_requested: p.funding === 'deferred',
            ...(p.funding && p.funding !== 'deferred'
              ? {
                  cod_funding: {
                    mode: p.funding,
                    ...(p.funding !== 'cash'
                      ? { digital_payment_provider: p.provider }
                      : {}),
                    ...(p.funding === 'mixed'
                      ? {
                          digital_cod_amount: decimal(cents(p.digitalAmount)),
                          cash_cod_amount: decimal(
                            cents(p.codAmount) - cents(p.digitalAmount),
                          ),
                        }
                      : {}),
                  },
                }
              : {}),
          }
        : {}),
    })),
  };
}
export function groupedQuote(
  quote: Quote,
  method: Method,
): Partial<Record<Method, number>> {
  // Only the methods this booking actually uses, plus cash, which COD always sums into.
  const groups: Partial<Record<Method, number>> = { cash: 0 };
  const add = (m: Method, amount: number) =>
    (groups[m] = (groups[m] ?? 0) + amount);
  add(method, cents(quote.combined_service_fee));
  for (const p of quote.payment_breakdown.cod.parcels) {
    add('cash', cents(p.cash_expected_total));
    if (isWallet(p.digital_payment_provider))
      add(p.digital_payment_provider, cents(p.digital_expected_total));
  }
  return groups;
}
