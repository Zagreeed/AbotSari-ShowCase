import {
  cents,
  counterDue,
  decimal,
  emptyDraft,
  addDays,
  dateRangeLabel,
  emptyParcel,
  groupedQuote,
  manilaToday,
  payload,
  validateParcel,
} from '@/features/booking/draft';
import type { Booking, Quote } from '@/features/booking/booking-api';

// Two held parcels whose COD the store fronted: each is owed its principal and premium, and the
// booking's claim-stage fee once — both breakdowns quote it, since either could be claimed first.
it('adds up the cash owed at the counter, counting the booking fee once', () => {
  const deferred = (status: string, principal: string, premium: string) => ({
    status,
    is_overdue: status === 'defaulted',
    reimbursement_due_at: '2026-10-28T07:00:00Z',
    reimbursement_breakdown: {
      principal_amount: principal,
      premium_rate: '3.00',
      options: [
        {
          payment_method: 'cash',
          premium_fee: premium,
          service_fee: '50.00',
          total_due: decimal(cents(principal) + cents(premium) + 5000),
        },
      ],
    },
  });
  const fee = (outstanding: string) => ({
    parcel_id: null,
    type: 'service_fee',
    direction: 'inbound',
    due_stage: 'claim',
    outstanding_amount: outstanding,
  });
  const booking = (outstanding: string, third = 'pending') =>
    ({
      parcels: [
        {
          id: 1,
          position: 1,
          status: 'received',
          deferred_cod: deferred('paid_by_store', '800.00', '24.00'),
        },
        {
          id: 2,
          position: 2,
          status: 'received',
          deferred_cod: deferred('defaulted', '200.00', '6.00'),
        },
        // Not held yet, so not claimable yet: its repayment is not owed at the counter today.
        {
          id: 3,
          position: 3,
          status: third,
          deferred_cod: deferred('paid_by_store', '100.00', '3.00'),
        },
      ],
      payment_obligations: [fee(outstanding)],
    }) as unknown as Booking;

  const due = counterDue(booking('50.00'));
  expect(due.lines.map((l) => [l.parcel.id, l.total, l.overdue])).toEqual([
    [1, '874.00', false],
    [2, '256.00', true],
  ]);
  expect(due.fee).toBe('50.00');
  // 800 + 24 + 200 + 6 + the 50 fee once: never 874 + 256.
  expect(decimal(due.total)).toBe('1080.00');

  // Once a claim has paid the fee, it is not owed again.
  expect(counterDue(booking('0.00')).fee).toBeNull();
  expect(decimal(counterDue(booking('0.00')).total)).toBe('1030.00');

  // Nothing held means nothing at the counter, fee included.
  const none = counterDue({
    parcels: [
      {
        id: 1,
        position: 1,
        status: 'pending',
        deferred_cod: deferred('paid_by_store', '800.00', '24.00'),
      },
    ],
    payment_obligations: [fee('50.00')],
  } as unknown as Booking);
  expect(none).toEqual({ lines: [], fee: null, total: 0 });
});

it('uses exact centavos and preserves decimal strings in mixed funding requests', () => {
  expect(cents('0.29')).toBe(29);
  expect(decimal(132000)).toBe('1320.00');
  expect(() => cents('0.001')).toThrow();
  const draft = {
    ...emptyDraft(),
    type: 'on_demand' as const,
    method: 'gcash' as const,
    parcels: [
      {
        ...emptyParcel(),
        category: 'other' as const,
        isCod: true,
        codAmount: '1250.29',
        funding: 'mixed' as const,
        digitalAmount: '1000.10',
      },
    ],
  };
  expect(payload(draft, 4, 'v1').parcels[0]).toMatchObject({
    cod_amount: '1250.29',
    cod_funding: {
      mode: 'mixed',
      digital_cod_amount: '1000.10',
      cash_cod_amount: '250.19',
    },
  });
  expect(payload(draft, 4, 'v1').parcels[0]).not.toHaveProperty(
    'expected_from',
  );
  expect(payload(draft, 4, 'v1').parcels[0]!.content_category).toBe('other');
});
it('never sends a parcel whose contents were not chosen', () => {
  const draft = {
    ...emptyDraft(),
    type: 'walk_in' as const,
    method: 'cash' as const,
  };
  expect(() => payload(draft, 4, 'v1')).toThrow(/inside every parcel/);
  expect(validateParcel(emptyParcel(), 'walk_in', 30)).toMatch(/inside/);
});
it('checks the expected arrival window the way the server does', () => {
  const today = manilaToday();
  const window = (from: number, until: number) =>
    validateParcel(
      {
        ...emptyParcel(),
        category: 'other',
        expectedFrom: addDays(today, from),
        expectedUntil: addDays(today, until),
      },
      'pre_scheduled',
      30,
    );
  expect(window(0, 0)).toBeNull();
  expect(window(2, 16)).toBeNull();
  expect(window(2, 17)).toMatch(/14 days/);
  expect(window(5, 3)).toMatch(/on or after/);
  expect(window(-1, 3)).toMatch(/past/);
  expect(window(25, 31)).toMatch(/within 30/);
});
it('labels a window compactly within a month and in full across months', () => {
  expect(dateRangeLabel('2026-06-10', '2026-06-17')).toBe('Jun 10 – 17, 2026');
  expect(dateRangeLabel('2026-06-28', '2026-07-03')).toBe(
    'Jun 28 – Jul 3, 2026',
  );
  expect(dateRangeLabel('2026-12-30', '2027-01-02')).toBe(
    'Dec 30, 2026 – Jan 2, 2027',
  );
  expect(dateRangeLabel('2026-06-10', '2026-06-10')).toBe('Jun 10, 2026');
  expect(dateRangeLabel(null, '2026-06-10')).toBe('Not provided');
});
it('prohibits local invalid schedules, funding portions, and nonpositive COD', () => {
  const p = {
    ...emptyParcel(),
    category: 'other' as const,
    isCod: true,
    codAmount: '0',
  };
  expect(validateParcel(p, 'walk_in', 30)).toMatch(/above ₱0/);
  expect(
    validateParcel(
      { ...p, codAmount: '100', funding: 'mixed', digitalAmount: '100' },
      'on_demand',
      30,
      true,
    ),
  ).toMatch(/smaller/);
  expect(
    validateParcel(
      { ...p, codAmount: '100', funding: 'deferred' },
      'walk_in',
      30,
      true,
    ),
  ).toMatch(/On-Demand/);
});
it('asks for a COD funding mode rather than picking one, and never sends an unpicked one', () => {
  const parcel = {
    ...emptyParcel(),
    category: 'other' as const,
    isCod: true,
    codAmount: '100',
  };
  expect(emptyParcel().funding).toBeNull();
  // Step 3 does not ask the question, so it does not fail on it; step 4 does.
  expect(validateParcel(parcel, 'walk_in', 30)).toBeNull();
  expect(validateParcel(parcel, 'walk_in', 30, true)).toMatch(/Choose how/);
  // A prepaid parcel is never asked.
  expect(
    validateParcel({ ...parcel, isCod: false }, 'walk_in', 30, true),
  ).toBeNull();
  const body = payload(
    {
      ...emptyDraft(),
      type: 'walk_in' as const,
      method: 'cash' as const,
      parcels: [parcel],
    },
    1,
    'v1',
  );
  expect(body.parcels[0]).not.toHaveProperty('cod_funding');
  expect(body.parcels[0]).toMatchObject({ deferred_cod_requested: false });
});
it('omits funding for Deferred COD and omits COD principal for prepaid parcels', () => {
  const draft = {
    ...emptyDraft(),
    type: 'on_demand' as const,
    method: 'cash' as const,
    parcels: [
      { ...emptyParcel(), category: 'other' as const },
      {
        ...emptyParcel(),
        category: 'other' as const,
        isCod: true,
        codAmount: '100',
        funding: 'deferred' as const,
      },
    ],
  };
  const body = payload(draft, 1, 'v1');
  expect(body.parcels[0]).not.toHaveProperty('cod_amount');
  expect(body.parcels[1]).toMatchObject({
    cod_amount: '100.00',
    deferred_cod_requested: true,
  });
  expect(body.parcels[1]).not.toHaveProperty('cod_funding');
});
it('reconciles provider groups from server prices without converting service fees or deferred principal', () => {
  const quote = {
    combined_service_fee: '45.00',
    payment_breakdown: {
      cod: {
        parcels: [
          {
            cash_expected_total: '0.00',
            digital_expected_total: '1275.00',
            digital_payment_provider: 'gcash',
          },
          {
            cash_expected_total: '20.00',
            digital_expected_total: '10.20',
            digital_payment_provider: 'maya',
          },
          {
            cash_expected_total: '0.00',
            digital_expected_total: '0.00',
            digital_payment_provider: null,
            cod_amount: '500.00',
          },
        ],
      },
    },
  } as unknown as Quote;
  expect(groupedQuote(quote, 'gcash')).toEqual({
    cash: 2000,
    gcash: 132000,
    maya: 1020,
  });
});
