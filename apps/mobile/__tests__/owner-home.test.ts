import {
  atStoreRows,
  capacity,
  clockTime,
  hoursToday,
  leadFor,
  signFor,
  talliesPerRow,
  weekRange,
  type Availability,
  type OwnerBooking,
  type Summary,
} from '@/features/store-owner/owner-home';

const NOW = Date.parse('2026-10-01T02:00:00Z');
const summary = (over: Partial<Summary> = {}) =>
  ({
    pending_requests: 0,
    pending_parcels: 3,
    held_parcels: 4,
    ...over,
  }) as Summary;
const availability = (over: Partial<Availability> = {}) =>
  ({
    store_id: 1,
    max_parcel_capacity: 20,
    held_parcels: 4,
    reserved_parcels: 10,
    is_bookable: true,
    unavailable_reasons: [],
    credit_balance: 16,
    reserved_credits: 10,
    available_credits: 6,
    ...over,
  }) as Availability;
const onDemand = (deadline: string) =>
  ({
    id: 9,
    status: 'pending',
    response_deadline_at: deadline,
  }) as OwnerBooking;
const lead = (over: Partial<Parameters<typeof leadFor>[0]> = {}) =>
  leadFor({
    summary: summary(),
    availability: availability(),
    pending: [],
    paymentsToVerify: 0,
    now: NOW,
    ...over,
  });

describe('leadFor', () => {
  it('puts a live On-Demand request first', () => {
    expect(
      lead({
        summary: summary({ pending_requests: 2 }),
        pending: [onDemand('2026-10-01T02:06:42Z')],
      }),
    ).toMatchObject({ kind: 'urgent', deadline: '2026-10-01T02:06:42Z' });
  });
  it('drops an On-Demand request whose window has closed to a plain count', () => {
    expect(
      lead({
        summary: summary({ pending_requests: 1 }),
        pending: [onDemand('2026-10-01T01:59:59Z')],
      }),
    ).toEqual({ kind: 'requests', count: 1 });
  });
  it('names full capacity before missing credits, and both before a pause', () => {
    const reasons = [
      'listing_inactive',
      'parcel_credits_exhausted',
      'capacity_full',
    ];
    expect(
      lead({
        availability: availability({
          is_bookable: false,
          unavailable_reasons: reasons,
        }),
      }),
    ).toEqual({
      kind: 'full',
      capacity: 20,
    });
    expect(
      lead({
        availability: availability({
          is_bookable: false,
          unavailable_reasons: reasons.slice(0, 2),
          available_credits: 0,
        }),
      }),
    ).toEqual({ kind: 'no-credits', available: 0, reserved: 10 });
    expect(
      lead({
        availability: availability({
          is_bookable: false,
          unavailable_reasons: ['listing_inactive'],
        }),
      }),
    ).toEqual({ kind: 'paused', reasons: ['listing_inactive'] });
  });
  it('claims all caught up only once every count has loaded as zero', () => {
    const idle = summary({
      pending_parcels: 0,
      held_parcels: 0,
      payment_required_bookings: 0,
    });
    expect(lead({ summary: idle })).toEqual({ kind: 'clear' });
    expect(lead({ summary: idle, paymentsToVerify: undefined })).toBeNull();
    expect(lead({ summary: idle, paymentsToVerify: 2 })).toBeNull();
    // Parcels on the way or on the shelf, or a booking still owed, are not "caught up".
    expect(lead()).toBeNull();
    expect(lead({ summary: { ...idle, held_parcels: 1 } })).toBeNull();
    expect(
      lead({ summary: { ...idle, payment_required_bookings: 1 } }),
    ).toBeNull();
  });
});

it('reads the sign from the server, never from the counts', () => {
  expect(signFor(availability())).toEqual({
    open: true,
    label: 'Open for bookings',
  });
  expect(
    signFor(
      availability({
        is_bookable: false,
        unavailable_reasons: ['parcel_credits_exhausted'],
      }),
    ).label,
  ).toBe('Out of parcel credits');
  expect(
    signFor(
      availability({
        is_bookable: false,
        unavailable_reasons: ['something_new'],
      }),
    ).label,
  ).toBe('New bookings paused');
});

it('never shows negative free space', () => {
  expect(capacity(availability())).toEqual({
    max: 20,
    held: 4,
    reserved: 10,
    free: 6,
  });
  expect(
    capacity(availability({ held_parcels: 15, reserved_parcels: 10 })).free,
  ).toBe(0);
});

it('lists only bookings with a received parcel', () => {
  const rows = atStoreRows([
    {
      id: 1,
      shopper: { first_name: 'Ana', last_initial: 'R.' },
      parcels: [
        { status: 'received' },
        { status: 'received' },
        { status: 'pending' },
      ],
    },
    {
      id: 2,
      shopper: { first_name: 'Paolo', last_initial: 'L.' },
      parcels: [{ status: 'pending' }],
    },
  ] as unknown as OwnerBooking[]);
  expect(rows).toEqual([{ id: 1, name: 'Ana R.', count: 2 }]);
});

it.each([
  ['2026-10-01', '2026-09-28'], // Thursday
  ['2026-09-28', '2026-09-28'], // Monday
  ['2026-10-04', '2026-09-28'], // Sunday closes the same ISO week
])('starts the week of %s on Monday %s', (today, monday) => {
  expect(weekRange(today)).toEqual({ from: monday, to: today });
});

it('reads today’s hours by ISO weekday', () => {
  const hours = [
    {
      weekday: 3,
      is_closed: false,
      opens_at: '07:00:00',
      closes_at: '20:00:00',
    },
    { weekday: 4, is_closed: true, opens_at: null, closes_at: null },
  ];
  expect(hoursToday(hours, '2026-09-30')).toBe('Until 8 PM'); // Wednesday
  expect(hoursToday(hours, '2026-10-01')).toBe('Closed today'); // Thursday
  expect(hoursToday(hours, '2026-10-02')).toBeNull();
  expect(clockTime('08:30')).toBe('8:30 AM');
  expect(clockTime('00:00:00')).toBe('12 AM');
});

it.each([
  [360, 1, 3], // the mock's own width
  [393, 1.15, 3], // the owner's phone at Large text: "Payments" 78pt in an 86pt label
  [360, 1.15, 1], // 78pt in 75: the word would break, so the tiles stack
  [430, 1.3, 1], // layout.largeFontScale always stacks
])('holds %ipt at %fx text to %i tally tile(s) a row', (width, scale, n) => {
  expect(talliesPerRow(width, scale)).toBe(n);
});
