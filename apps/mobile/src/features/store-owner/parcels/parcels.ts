import type { components } from '@/lib/api-client';
import { cents, dateRangeLabel, decimal } from '@/features/booking/draft';
import { awaitingRepayment, counterDue } from '../booking-flow/money';
import type { OwnerBooking, OwnerParcel } from '../scan/scan-api';
import { parcelsOf } from '../scan/scan-ui';

export type Transaction = components['schemas']['TransactionResource'];

/** "In progress" in the selected tab's ExtraBold `text-body-owner`: the Parcels toggle's widest label. */
export const WIDEST_PARCEL_TAB = 82;

export const parcelsPath = (booking: number) =>
  `/store-owner/parcels/${booking}` as const;
export const receivePath = (booking: number, parcel: number) =>
  `/store-owner/parcels/${booking}/receive/${parcel}` as const;
export const parcelPath = (booking: number, parcel: number) =>
  `/store-owner/parcels/${booking}/parcel/${parcel}` as const;
export const pickupPath = (booking: number) =>
  `/store-owner/parcels/${booking}/pickup` as const;
export const receiptPhotoPath = (booking: number, parcel: number) =>
  `/store-owner/bookings/${booking}/parcels/${parcel}/receipt-photo`;

const count = (b: OwnerBooking, key: 'pending' | 'received') =>
  b.parcel_summary?.[key] ?? 0;

/**
 * In progress groups by booking, never by parcel: a booking holding any parcel is Ready for pickup
 * (a mixed one keeps its dashed slots); one still waiting on every parcel is Awaiting arrival.
 * Nothing here says a parcel is releasable; only the scan's server check does.
 */
export function groupActive(bookings: OwnerBooking[]) {
  return {
    ready: bookings.filter((b) => count(b, 'received') > 0),
    arriving: bookings.filter(
      (b) => count(b, 'received') === 0 && count(b, 'pending') > 0,
    ),
  };
}

/**
 * Cash the owner still has to hand a courier before receiving this parcel: a COD parcel whose
 * courier payment the server has not recorded. Receipt refuses it (`COURIER_SETTLEMENT_REQUIRED`).
 */
export const owesCourier = (p: OwnerParcel) =>
  p.status === 'pending' &&
  p.is_cod &&
  cents(p.cod_amount ?? '0') > 0 &&
  !p.courier_settlement?.paid_at &&
  p.courier_settlement?.status !== 'legacy_grandfathered';

const courierNames = (parcels: OwnerParcel[]) =>
  [...new Set(parcels.map((p) => p.courier_name).filter(Boolean))].join(', ');

/** The one fact a list card ends on. Cash leaving the drawer comes first, then cash coming back. */
export type Foot =
  | { kind: 'pay'; position: number; amount: string }
  | { kind: 'collect'; position: number; amount: string; overdue: boolean }
  | { kind: 'toArrive'; position: number; courier: string | null }
  | { kind: 'received'; at: string }
  | { kind: 'couriers'; names: string }
  | { kind: 'none' };

export function footFor(b: OwnerBooking): Foot {
  const parcels = parcelsOf(b);
  const pay = parcels.find(owesCourier);
  if (pay)
    return {
      kind: 'pay',
      position: pay.position,
      amount: pay.cod_amount ?? '0',
    };
  // A held parcel whose COD the store fronted: the shopper repays it at the pickup scan.
  const owed = parcels.find(
    (p) => p.status === 'received' && awaitingRepayment(p),
  );
  const due = owed ? counterDue(b, owed) : null;
  if (owed && due)
    return {
      kind: 'collect',
      position: owed.position,
      amount: due.total,
      overdue: due.overdue,
    };
  const pending = parcels.find((p) => p.status === 'pending');
  if (pending && count(b, 'received') > 0)
    return {
      kind: 'toArrive',
      position: pending.position,
      courier: pending.courier_name,
    };
  const held = parcels.filter((p) => p.status === 'received');
  if (held.length === 1 && parcels.length === 1 && held[0]?.received_at)
    return { kind: 'received', at: held[0].received_at };
  const names = courierNames(parcels);
  return names ? { kind: 'couriers', names } : { kind: 'none' };
}

/** The booking band: what bounds this booking right now, from the server's own dates. */
export type Band =
  | { kind: 'held'; until: string }
  | { kind: 'window'; label: string }
  | { kind: 'received'; at: string };

export function bandFor(b: OwnerBooking): Band | null {
  const parcels = parcelsOf(b);
  const pending = parcels.filter((p) => p.status === 'pending');
  if (pending.length > 0) {
    if (b.booking_type === 'pre_scheduled') {
      const from = pending
        .map((p) => p.expected_from)
        .filter((d): d is string => !!d)
        .sort()[0];
      const until = pending
        .map((p) => p.expected_until)
        .filter((d): d is string => !!d)
        .sort()
        .at(-1);
      if (from && until)
        return { kind: 'window', label: dateRangeLabel(from, until) };
    }
    const until = pending
      .map((p) => p.reservation_expires_at)
      .filter((d): d is string => !!d)
      .sort()[0];
    return until ? { kind: 'held', until } : null;
  }
  const last = parcels
    .map((p) => p.received_at)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);
  return last ? { kind: 'received', at: last } : null;
}

const manila = (options: Intl.DateTimeFormatOptions) => (iso: string) =>
  new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    ...options,
  }).format(new Date(iso));
const manilaDay = manila({ day: 'numeric', month: 'long' });
/** "Sep 20": a record's day chip. */
export const dayChip = manila({ day: 'numeric', month: 'short' });
/** "2:35 PM": a moment within a day already named. */
export const timeOfDay = manila({ hour: 'numeric', minute: '2-digit' });

export const manilaDate = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(
    new Date(iso),
  );

export type HistoryDay = {
  /** "12 November", or "Date not recorded". */
  day: string;
  /** The Philippine Y-m-d the rows ended on, or null when no row carries a date. */
  date: string | null;
  rows: Transaction[];
  /** Every row of the day is loaded: a later page can only hold older days. */
  complete: boolean;
  /**
   * The day's `earned.total`s summed, only when the day is complete and every row is counted.
   * A total over half a day, or over a row whose fee isn't confirmed, would be a wrong number.
   */
  total: string | null;
};

/**
 * History groups under the day each booking ended, newest first as the server sorts it. `more` is
 * whether another page exists: the last day shown may continue on it, so it carries no total.
 */
export function historyDays(rows: Transaction[], more = false): HistoryDay[] {
  const days: Omit<HistoryDay, 'complete' | 'total'>[] = [];
  for (const row of rows) {
    const at = row.completed_at ?? row.terminal_at;
    const day = at ? manilaDay(at) : 'Date not recorded';
    const last = days.at(-1);
    if (last?.day === day) last.rows.push(row);
    else days.push({ day, date: at ? manilaDate(at) : null, rows: [row] });
  }
  return days.map((d, i) => {
    const complete = i < days.length - 1 || !more;
    const counted = d.rows.every((r) => r.earned);
    return {
      ...d,
      complete,
      total:
        complete && counted
          ? decimal(
              d.rows.reduce((sum, r) => sum + cents(r.earned?.total ?? '0'), 0),
            )
          : null,
    };
  });
}

/** "3 parcels", or "1 medium parcel" for a lone parcel whose size the server gave. */
export function parcelCountLabel(parcels: { size_category: string }[]) {
  if (parcels.length !== 1) return `${parcels.length} parcels`;
  const size = parcels[0]?.size_category;
  return size === 'small' || size === 'medium'
    ? `1 ${size} parcel`
    : '1 parcel';
}

/** One moment in a completed booking's record, from a server timestamp and nothing else. */
export type RecordEvent = {
  at: string;
  kind:
    | 'accepted'
    | 'activated'
    | 'courierPaid'
    | 'received'
    | 'repaid'
    | 'claimed'
    | 'completed';
  parcel?: OwnerParcel;
};

export function recordOf(b: OwnerBooking): RecordEvent[] {
  const events: RecordEvent[] = [];
  if (b.accepted_at) events.push({ at: b.accepted_at, kind: 'accepted' });
  if (b.activated_at) events.push({ at: b.activated_at, kind: 'activated' });
  for (const parcel of parcelsOf(b)) {
    const paid = parcel.courier_settlement?.paid_at;
    if (paid) events.push({ at: paid, kind: 'courierPaid', parcel });
    if (parcel.received_at)
      events.push({ at: parcel.received_at, kind: 'received', parcel });
    const repaid = parcel.deferred_cod?.reimbursed_at;
    if (repaid) events.push({ at: repaid, kind: 'repaid', parcel });
    if (parcel.claimed_at)
      events.push({ at: parcel.claimed_at, kind: 'claimed', parcel });
  }
  if (b.completed_at) events.push({ at: b.completed_at, kind: 'completed' });
  // A stable sort keeps the server's order for moments that share a timestamp.
  return events.sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
}

/** The record grouped by the Philippine day each moment happened on. */
export function recordDays(events: RecordEvent[]) {
  const days: { day: string; events: RecordEvent[] }[] = [];
  for (const event of events) {
    const day = dayChip(event.at);
    const last = days.at(-1);
    if (last?.day === day) last.events.push(event);
    else days.push({ day, events: [event] });
  }
  return days;
}

/** COD the courier was paid on this booking: courier-bound money, never the store's earnings. */
export const courierPaidTotal = (b: OwnerBooking) =>
  decimal(
    parcelsOf(b).reduce(
      (sum, p) =>
        sum +
        (p.courier_settlement?.paid_at
          ? cents(p.courier_settlement.actual_cod_amount ?? '0')
          : 0),
      0,
    ),
  );
