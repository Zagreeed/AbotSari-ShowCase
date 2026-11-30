import { ownerStage } from '@/features/store-owner/journey/owner-stage';
import type { OwnerBooking } from '@/features/store-owner/scan/scan-api';

const booking = (extra: Record<string, unknown>) =>
  ({
    booking_type: 'pre_scheduled',
    service_fee_payment_method: 'gcash',
    status: 'pending',
    accepted_at: null,
    parcels: [{ status: 'pending' }, { status: 'pending' }],
    ...extra,
  }) as unknown as OwnerBooking;

/** On-Demand with a cash fee settles everything at pickup: no Payment stage. */
const juan = (extra: Record<string, unknown>) =>
  booking({
    booking_type: 'on_demand',
    service_fee_payment_method: 'cash',
    ...extra,
  });

describe('ownerStage', () => {
  it.each([
    ['pending', booking({}), 'Request', false, false],
    ['expired', booking({ status: 'expired' }), 'Request', true, false],
    ['declined', booking({ status: 'declined' }), 'Request', true, false],
    [
      'cancelled before acceptance',
      booking({ status: 'cancelled' }),
      'Request',
      true,
      false,
    ],
    [
      'cancelled after acceptance',
      booking({ status: 'cancelled', accepted_at: '2026-09-28T02:12:00Z' }),
      'Payment',
      true,
      false,
    ],
    [
      'payment required',
      booking({ status: 'payment_required' }),
      'Payment',
      false,
      false,
    ],
    [
      'active, all still arriving',
      booking({ status: 'active' }),
      'Arrival',
      false,
      false,
    ],
    [
      'active, one in, one coming',
      booking({
        status: 'active',
        parcels: [{ status: 'received' }, { status: 'pending' }],
      }),
      'Arrival',
      false,
      false,
    ],
    [
      'active, every parcel in or claimed',
      booking({
        status: 'active',
        parcels: [{ status: 'received' }, { status: 'claimed' }],
      }),
      'Pickup',
      false,
      false,
    ],
    [
      'active, only a summary served',
      booking({
        status: 'active',
        parcels: undefined,
        parcel_summary: {
          total: 2,
          pending: 0,
          received: 2,
          claimed: 0,
          expired: 0,
        },
      }),
      'Pickup',
      false,
      false,
    ],
    ['completed', booking({ status: 'completed' }), 'Done', false, true],
  ])('%s', (_, b, stage, ended, done) => {
    const s = ownerStage(b);
    expect(s.stages).toEqual([
      'Request',
      'Payment',
      'Arrival',
      'Pickup',
      'Done',
    ]);
    expect(s.stages[s.current]).toBe(stage);
    expect(s.ended).toBe(ended);
    expect(s.done).toBe(done);
  });

  it('a booking settled at pickup has no Payment stage', () => {
    expect(ownerStage(juan({})).stages).toEqual([
      'Request',
      'Arrival',
      'Pickup',
      'Done',
    ]);
    const active = ownerStage(juan({ status: 'active' }));
    expect(active.stages[active.current]).toBe('Arrival');
    // Cancelled after acceptance ends where it stood: Arrival, since there is no Payment.
    const cancelled = ownerStage(
      juan({ status: 'cancelled', accepted_at: '2026-09-28T02:12:00Z' }),
    );
    expect(cancelled.stages[cancelled.current]).toBe('Arrival');
  });
});
