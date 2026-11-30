import type { components, paths } from '@/lib/api-client';
import { copy } from '@/i18n/copy';
import { addDays } from '@/features/booking/draft';
import { theme } from '@/theme/tokens';

type Json<T> = T extends {
  responses: { 200: { content: { 'application/json': infer B } } };
}
  ? B
  : never;
export type Summary = Json<
  paths['/store-owner/dashboard/summary']['get']
>['data'];
export type Availability = Json<
  paths['/store-owner/store/availability']['get']
>['data'];
export type Earnings = Json<paths['/store-owner/earnings']['get']>['data'];
export type OperatingHours =
  components['schemas']['StoreSettingsResource']['operating_hours'];
export type OwnerBooking = components['schemas']['BookingResource'];

/**
 * Why the store is not taking new bookings, in the owner's words. The keys are the reasons
 * `StoreEligibilityService::evaluate` can return; anything else falls back to a neutral line
 * rather than being shown raw or read as fine.
 */
const REASONS: Record<string, string> = {
  listing_inactive: 'Your store listing is turned off.',
  setup_incomplete: 'Finish store setup and open your store.',
  owner_inactive: 'Your account is inactive.',
  owner_unavailable: 'Your account could not be found.',
  application_unapproved: 'Your store application is not approved.',
  settings_unavailable: 'Your store settings are missing.',
  payment_methods_unavailable: 'No payment method is turned on.',
  capacity_full: 'Every parcel space is held or reserved.',
  parcel_credits_exhausted: 'You have no parcel credits left.',
};
export function reasonText(reason: string) {
  const text = REASONS[reason];
  if (text) return text;
  // A reason the app has no words for yet: shown neutrally, and reported so it gets some.
  if (__DEV__)
    console.warn(`[owner-home] unmapped unavailable reason "${reason}"`);
  return 'Part of your store setup is stopping new bookings.';
}

/** The store sign. Open only when the server says so; otherwise named by the first reason that explains it. */
export function signFor(availability: Availability) {
  const reasons = availability.unavailable_reasons;
  if (availability.is_bookable)
    return { open: true, label: 'Open for bookings' };
  if (reasons.includes('capacity_full'))
    return { open: false, label: 'At full capacity' };
  if (reasons.includes('parcel_credits_exhausted'))
    return { open: false, label: 'Out of parcel credits' };
  return { open: false, label: 'New bookings paused' };
}

/** A pending On-Demand request whose response window the server says is still open. */
export function liveRequest(pending: OwnerBooking[] | undefined, now: number) {
  return pending?.find(
    (b) =>
      b.status === 'pending' &&
      !!b.response_deadline_at &&
      Date.parse(b.response_deadline_at) > now,
  );
}

export type Lead =
  | { kind: 'urgent'; booking: OwnerBooking; deadline: string }
  | { kind: 'requests'; count: number }
  | { kind: 'full'; capacity: number }
  | { kind: 'no-credits'; available: number; reserved: number }
  | { kind: 'paused'; reasons: string[] }
  | { kind: 'clear' };

/**
 * The one thing Home asks of the owner, in priority order: an On-Demand request on a clock, any
 * other request, then why new bookings are stopped. "All caught up" is only claimed when every
 * count it rests on has actually loaded as zero.
 */
export function leadFor({
  summary,
  availability,
  pending,
  paymentsToVerify,
  now,
}: {
  summary: Summary;
  availability: Availability;
  pending: OwnerBooking[] | undefined;
  paymentsToVerify: number | undefined;
  now: number;
}): Lead | null {
  const live = liveRequest(pending, now);
  if (live?.response_deadline_at)
    return {
      kind: 'urgent',
      booking: live,
      deadline: live.response_deadline_at,
    };
  if (summary.pending_requests > 0)
    return { kind: 'requests', count: summary.pending_requests };
  const reasons = availability.unavailable_reasons;
  if (reasons.includes('capacity_full'))
    return { kind: 'full', capacity: availability.max_parcel_capacity };
  if (reasons.includes('parcel_credits_exhausted'))
    return {
      kind: 'no-credits',
      available: availability.available_credits,
      reserved: availability.reserved_credits,
    };
  if (!availability.is_bookable) return { kind: 'paused', reasons };
  // Parcels on the way or on the shelf, and bookings still owed, are work too: the tallies show
  // them, so no lead at all rather than a false "all caught up".
  if (
    paymentsToVerify === 0 &&
    summary.payment_required_bookings === 0 &&
    summary.pending_parcels === 0 &&
    summary.held_parcels === 0
  )
    return { kind: 'clear' };
  return null;
}

/** "Payments", the widest word in any tally label, at caption semibold (measured). */
export const WIDEST_TALLY_WORD = 68;

/**
 * Tally tiles a row: three while the widest label word still fits a tile (a third of the column
 * less the two gap-3s, then the border and p-3), else one. 393pt at Large text (1.15) holds three.
 */
export function talliesPerRow(width: number, fontScale: number) {
  const { space, border, layout } = theme;
  const label =
    (width - 2 * space[4] - 2 * space[3]) / 3 -
    2 * border.hairline -
    2 * space[3];
  return fontScale < layout.largeFontScale &&
    WIDEST_TALLY_WORD * fontScale <= label
    ? 3
    : 1;
}

/** Held, reserved and free spaces. Free never goes below zero, whatever the counts say. */
export function capacity(availability: Availability) {
  const { max_parcel_capacity: max, held_parcels: held } = availability;
  const reserved = availability.reserved_parcels;
  return { max, held, reserved, free: Math.max(max - held - reserved, 0) };
}

/** Bookings holding at least one received parcel: the shoppers who can come and collect. */
export function atStoreRows(bookings: OwnerBooking[] | undefined) {
  return (bookings ?? [])
    .map((b) => ({
      id: b.id,
      name: b.shopper
        ? `${b.shopper.first_name} ${b.shopper.last_initial}`
        : copy('Shopper'),
      type: b.booking_type,
      count: (b.parcels ?? []).filter((p) => p.status === 'received').length,
    }))
    .filter((row) => row.count > 0);
}

export const isoWeekday = (date: string) =>
  new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

/** Monday of the Philippine week containing `today`, through `today`, as the API's Y-m-d dates. */
export const weekRange = (today: string) => ({
  from: addDays(today, 1 - isoWeekday(today)),
  to: today,
});

/** "8 PM" or "8:30 PM" from the store's wall-clock `H:i` / `H:i:s`. */
export function clockTime(value: string) {
  const [h = 0, m = 0] = value.split(':').map(Number);
  const hour = h % 12 || 12;
  const suffix = h < 12 ? 'AM' : 'PM';
  return m
    ? `${hour}:${String(m).padStart(2, '0')} ${suffix}`
    : `${hour} ${suffix}`;
}

/** Today's hours line, or null when the store has none set for today. */
export function hoursToday(hours: OperatingHours | undefined, today: string) {
  const day = hours?.find((h) => h.weekday === isoWeekday(today));
  if (!day) return null;
  if (day.is_closed) return copy('Closed today');
  return day.closes_at
    ? copy('Until {{time}}', { time: clockTime(day.closes_at) })
    : null;
}

const manilaHour = (now: Date) =>
  Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(now),
  );

/** A time-of-day greeting in Filipino, on the Philippine clock. */
export function greeting(now: Date, name: string | undefined) {
  const hour = manilaHour(now);
  const message =
    hour < 12
      ? 'Magandang umaga, {{name}}.'
      : hour < 18
        ? 'Magandang hapon, {{name}}.'
        : 'Magandang gabi, {{name}}.';
  if (!name)
    return copy(
      hour < 12
        ? 'Magandang umaga.'
        : hour < 18
          ? 'Magandang hapon.'
          : 'Magandang gabi.',
    );
  return copy(message, { name });
}

/** "Monday, 28 September", on the Philippine calendar. */
export const dateLine = (now: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);
