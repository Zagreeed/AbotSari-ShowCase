import { fireEvent, render, screen } from '@testing-library/react-native';
import type { Booking } from '@/features/booking/booking-api';
import {
  BookingTracker,
  bookingStages,
} from '@/features/booking/booking-tracker';

const booking = (patch: Partial<Booking> = {}) =>
  ({
    id: 21,
    store_id: 3,
    booking_type: 'on_demand',
    status: 'pending',
    service_fee_payment_method: 'gcash',
    created_at: '2026-09-28T01:00:00.000Z',
    accepted_at: null,
    activated_at: null,
    completed_at: null,
    parcel_summary: {
      total: 1,
      pending: 1,
      received: 0,
      claimed: 0,
      expired: 0,
    },
    parcels: [{ id: 1, position: 1, received_at: null }],
    allowed_actions: [],
    ...patch,
  }) as unknown as Booking;

const shape = (b: Booking) => {
  const { stages, focus } = bookingStages(b);
  return {
    stages: stages.map((stage) => `${stage.label}:${stage.state}`),
    focus: focus?.key ?? null,
  };
};

it.each([
  [
    'a pending request waits on the store',
    booking(),
    [
      'Booked:done',
      'Accepted:current',
      'Paid:upcoming',
      'Ready:upcoming',
      'Done:upcoming',
    ],
    'accepted',
  ],
  [
    'an accepted request waits on payment',
    booking({
      status: 'payment_required',
      accepted_at: '2026-09-28T01:05:00.000Z',
    }),
    [
      'Booked:done',
      'Accepted:done',
      'Paid:current',
      'Ready:upcoming',
      'Done:upcoming',
    ],
    'paid',
  ],
  [
    'an active booking waits for its parcel',
    booking({
      status: 'active',
      accepted_at: '2026-09-28T01:05:00.000Z',
      activated_at: '2026-09-28T01:20:00.000Z',
    }),
    [
      'Booked:done',
      'Accepted:done',
      'Paid:done',
      'Ready:current',
      'Done:upcoming',
    ],
    'ready',
  ],
  [
    'a held parcel moves the booking on to pickup',
    booking({
      status: 'active',
      accepted_at: '2026-09-28T01:05:00.000Z',
      activated_at: '2026-09-28T01:20:00.000Z',
      parcel_summary: {
        total: 1,
        pending: 0,
        received: 1,
        claimed: 0,
        expired: 0,
      },
      parcels: [
        { id: 1, position: 1, received_at: '2026-09-28T03:00:00.000Z' },
      ],
    } as Partial<Booking>),
    ['Booked:done', 'Accepted:done', 'Paid:done', 'Ready:done', 'Done:current'],
    'done',
  ],
  [
    'a completed booking has nothing left to do',
    booking({ status: 'completed', completed_at: '2026-09-28T05:00:00.000Z' }),
    ['Booked:done', 'Accepted:done', 'Paid:done', 'Ready:done', 'Done:done'],
    'done',
  ],
  [
    'a cash-at-claim request has no payment stage before activation',
    booking({ service_fee_payment_method: 'cash' }),
    ['Booked:done', 'Accepted:current', 'Ready:upcoming', 'Done:upcoming'],
    'accepted',
  ],
  [
    'a declined request keeps only what its timestamps prove, then its ending',
    booking({ status: 'declined', declined_at: '2026-09-28T01:04:00.000Z' }),
    ['Booked:done', 'Declined:ended'],
    'ended',
  ],
  [
    'a booking cancelled during payment keeps its acceptance',
    booking({
      status: 'cancelled',
      accepted_at: '2026-09-28T01:05:00.000Z',
      cancelled_at: '2026-09-28T01:30:00.000Z',
    }),
    ['Booked:done', 'Accepted:done', 'Cancelled:ended'],
    'ended',
  ],
])('%s', (_name, b, stages, focus) => {
  expect(shape(b)).toEqual({ stages, focus });
});

it('never dresses a status it does not know up as progress', () => {
  expect(shape(booking({ status: 'quarantined' as never }))).toEqual({
    stages: [
      'Booked:done',
      'Accepted:upcoming',
      'Paid:upcoming',
      'Ready:upcoming',
      'Done:upcoming',
    ],
    focus: null,
  });
});

it('names the wallet only once the server has said which one', () => {
  const named = bookingStages(booking()).stages.find((s) => s.key === 'paid');
  expect(named?.description).toBe('With GCash, once the store accepts.');
  const open = bookingStages(
    booking({ service_fee_payment_method: null as never }),
  ).stages.find((s) => s.key === 'paid');
  expect(open?.description).toBe('By e-wallet, once the store accepts.');
});

it('says where the booking is, then opens every stage with its server time', () => {
  render(
    <BookingTracker
      booking={booking({
        status: 'payment_required',
        accepted_at: '2026-09-28T01:05:00.000Z',
      })}
    />,
  );
  expect(
    screen.getByLabelText(
      /^Booking progress: step 3 of 5, Pay the service fee online, in progress/,
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Store accepted')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Show all steps' }));
  expect(screen.getByRole('button', { name: 'Hide all steps' })).toBeExpanded();
  // A reached stage shows the server's own time; one still to come says what it involves.
  expect(
    screen.getByLabelText(/^Store accepted, done\. Sep 28, 2026/),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      /^Pick up your parcel, not started\. Show your claim QR at the store/,
    ),
  ).toBeOnTheScreen();
});
