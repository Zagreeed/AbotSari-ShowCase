import type { OwnerBooking } from '../scan/scan-api';
import { settlesAtClaim } from '../booking-flow/flow-state';

/**
 * The owner's five stages for a booking, read only from the server's `status` and `parcel_summary`.
 * A booking that settles every fee at pickup (On-Demand, cash fee) has no Payment stage.
 */
export const OWNER_STAGES = [
  'Request',
  'Payment',
  'Arrival',
  'Pickup',
  'Done',
] as const;
export type OwnerStageName = (typeof OWNER_STAGES)[number];

export type OwnerStage = {
  stages: OwnerStageName[];
  /** Index into `stages` of where the booking stands. */
  current: number;
  /** Expired, declined or cancelled: the stages after `current` are not drawn. */
  ended: boolean;
  /** Completed: every stage turns to the handed-over look. */
  done: boolean;
};

export function ownerStage(b: OwnerBooking): OwnerStage {
  const stages = OWNER_STAGES.filter(
    (s) => s !== 'Payment' || !settlesAtClaim(b),
  );
  const at = (name: OwnerStageName) => stages.indexOf(name);
  const afterAccept = at(settlesAtClaim(b) ? 'Arrival' : 'Payment');
  switch (b.status) {
    case 'pending':
      return { stages, current: 0, ended: false, done: false };
    case 'expired':
    case 'declined':
      return { stages, current: 0, ended: true, done: false };
    case 'cancelled':
      // A cancelled booking ended where it was: before acceptance, or after it.
      return {
        stages,
        current: b.accepted_at ? afterAccept : 0,
        ended: true,
        done: false,
      };
    case 'payment_required':
      return { stages, current: at('Payment'), ended: false, done: false };
    case 'active': {
      // Any parcel still to arrive keeps the booking at Arrival; once every one is in, it's Pickup.
      const arriving = b.parcels
        ? b.parcels.some((p) => p.status === 'pending')
        : (b.parcel_summary?.pending ?? 1) > 0;
      return {
        stages,
        current: at(arriving ? 'Arrival' : 'Pickup'),
        ended: false,
        done: false,
      };
    }
    case 'completed':
      return { stages, current: at('Done'), ended: false, done: true };
    default:
      return { stages, current: 0, ended: false, done: false };
  }
}
