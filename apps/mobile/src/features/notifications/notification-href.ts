import type { Href } from 'expo-router';
import type { AuthActor } from '@/features/auth/auth-types';
import { bookingPath } from '@/features/store-owner/booking-flow/flow-ui';
import { addDays, manilaToday } from '@/features/booking/draft';
import {
  manilaDate,
  parcelsPath,
} from '@/features/store-owner/parcels/parcels';

/** The inbox's day heading for a notification, by its Manila calendar day. */
export function dayGroup(
  iso: string | null | undefined,
  today = manilaToday(),
) {
  if (!iso) return 'Earlier';
  const day = manilaDate(iso);
  if (day === today) return 'Today';
  return day === addDays(today, -1) ? 'Yesterday' : 'Earlier';
}

export const alertsPath = (actor: AuthActor) =>
  actor === 'store-owner' ? '/store-owner/alerts' : '/shopper/alerts';

/** Owner events about a parcel in the shop open its parcel record; the rest open the booking. */
const PARCEL_TYPES = ['parcel.', 'deferred_cod.', 'courier_settlement.'];

/**
 * Where a tapped notification leads. The type only picks a screen; that screen re-reads the
 * record, so a stale or replayed push can never show a state the server has not confirmed.
 */
export function notificationHref(
  actor: AuthActor,
  type: string,
  bookingId: number | null | undefined,
): Href {
  if (actor === 'shopper')
    return bookingId ? `/shopper/bookings/${bookingId}` : alertsPath(actor);
  if (!bookingId)
    // Application, listing, credit and capacity news all live on Home.
    return type.startsWith('store') || type.startsWith('credit_purchase')
      ? '/store-owner/home'
      : alertsPath(actor);
  return PARCEL_TYPES.some((prefix) => type.startsWith(prefix))
    ? parcelsPath(bookingId)
    : bookingPath(bookingId);
}

/** A push's `data` holds strings only; anything unparsable is treated as absent. */
export function pushTarget(data: unknown) {
  const record = (data ?? {}) as Record<string, unknown>;
  const id = (value: unknown) => {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  };
  return {
    notificationId: id(record.notification_id),
    bookingId: id(record.booking_id),
    type: typeof record.type === 'string' ? record.type : '',
  };
}
