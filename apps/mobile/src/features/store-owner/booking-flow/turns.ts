import { copy } from '@/i18n/copy';
import type { Turn, TurnClock } from '../journey/journey-kit';
import { ownerStage } from '../journey/owner-stage';
import { bandFor } from '../parcels/parcels';
import type { OwnerBooking } from '../scan/scan-api';
import { clock, parcelsOf } from '../scan/scan-ui';

/**
 * The deadlines the turn band counts down to, each from its own server field and nothing else. The
 * reply window has no published start, so it draws no arc; the payment window runs from acceptance.
 */
export const replyClock = (b: OwnerBooking): TurnClock | undefined =>
  b.response_deadline_at
    ? {
        deadline: b.response_deadline_at,
        live: (time) => copy('Reply in {{time}}', { time }),
        offline: (time) => copy('Reply by {{time}}', { time }),
        closed: 'Reply window closed',
        announce: (minutes) =>
          copy('{{minutes}} minutes left to reply', { minutes }),
      }
    : undefined;

/** A paused review is not a wait anyone can act on, so it has no clock. */
export const payClock = (b: OwnerBooking): TurnClock | undefined =>
  b.payment_deadline_at && !b.payment_review_state?.is_paused
    ? {
        deadline: b.payment_deadline_at,
        start: b.accepted_at,
        live: (time) => copy('{{time}} left to pay', { time }),
        offline: (time) => copy('Pay by {{time}}', { time }),
        closed: 'Payment window closed',
      }
    : undefined;

/** The one correction window: its start is not published, so no arc. */
export const correctionClock = (b: OwnerBooking): TurnClock | undefined =>
  b.payment_correction_due_at
    ? {
        deadline: b.payment_correction_due_at,
        live: (time) => copy('{{time}} left to fix it', { time }),
        offline: (time) => copy('Fix it by {{time}}', { time }),
        closed: 'Correction window closed',
      }
    : undefined;

export const shopperTurn = (b: OwnerBooking) =>
  copy('{{name}}’s turn', { name: b.shopper?.first_name ?? 'Shopper' });

const listed = (ns: number[]) =>
  ns.length < 2
    ? String(ns[0] ?? '')
    : `${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}`;

/**
 * Whose turn an active or completed booking is on, from parcel statuses alone: the courier's while
 * any parcel is still coming, then the shopper's until every parcel is handed over.
 */
export function parcelTurn(b: OwnerBooking): Turn {
  if (b.status === 'completed')
    return {
      tone: 'ok',
      title: 'Booking completed',
      line: b.completed_at
        ? copy('at {{time}}', { time: clock(b.completed_at) })
        : undefined,
    };
  const list = parcelsOf(b);
  const total = list.length;
  const pending = list.filter((p) => p.status === 'pending');
  const held = list.filter((p) => p.status === 'received');
  if (ownerStage(b).stages[ownerStage(b).current] === 'Arrival') {
    const band = bandFor(b);
    return {
      tone: 'wait',
      whose: 'Courier’s turn',
      title:
        pending.length === total
          ? total === 1
            ? 'On the way'
            : total === 2
              ? 'Both on the way'
              : copy('All {{n}} on the way', { n: total })
          : pending.length === 1
            ? copy('Parcel {{n}} coming', { n: pending[0]!.position })
            : copy('{{n}} still coming', { n: pending.length }),
      line:
        band?.kind === 'held'
          ? copy('Space held until {{time}}', { time: clock(band.until) })
          : band?.kind === 'window'
            ? band.label
            : undefined,
    };
  }
  const claimed = list.some((p) => p.status === 'claimed');
  return {
    tone: 'wait',
    whose: shopperTurn(b),
    title: claimed
      ? copy('{{n}} to hand over', { n: held.length })
      : 'Ready for pickup',
    line: claimed
      ? held.length === 1
        ? copy('Parcel {{n}}', { n: held[0]!.position })
        : copy('Parcels {{list}}', {
            list: listed(held.map((p) => p.position)),
          })
      : held.length === 1 && total === 1
        ? held[0]!.received_at
          ? copy('Here since {{time}}', { time: clock(held[0]!.received_at) })
          : undefined
        : held.length === 2
          ? 'Both at your store'
          : copy('All {{n}} at your store', { n: held.length }),
  };
}

/**
 * The pickup scan's window: `verified_at` to `expires_at`. At zero the band says so, but the
 * release stays the server's call (CLAIM_VERIFICATION_EXPIRED): a phone's clock drifts.
 */
export const verifyClock = (v: {
  verified_at?: string | null;
  expires_at?: string | null;
}): TurnClock | undefined =>
  v.expires_at
    ? {
        deadline: v.expires_at,
        start: v.verified_at,
        live: (time) => copy('{{time}} left on this scan', { time }),
        offline: (time) => copy('Scan good until {{time}}', { time }),
        closed: 'This scan has expired',
        announce: (minutes) =>
          minutes <= 1
            ? 'One minute left on this scan'
            : copy('{{minutes}} minutes left on this scan', { minutes }),
      }
    : undefined;
