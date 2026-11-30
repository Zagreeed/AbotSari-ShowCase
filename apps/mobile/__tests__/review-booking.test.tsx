import type { ComponentProps } from 'react';
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { ReviewBookingStep } from '@/features/booking/review-booking-step';
import { emptyDraft, emptyParcel, type Draft } from '@/features/booking/draft';
import type { Quote } from '@/features/booking/booking-api';

type Props = ComponentProps<typeof ReviewBookingStep>;
type Mode = 'prepaid' | 'cash' | 'digital' | 'mixed' | 'deferred';
const cases = {
  prepaid: ['0.00', '0.00', '0.00', '0.00', '25.00'],
  cash: ['500.00', '500.00', '0.00', '0.00', '525.00'],
  digital: ['500.00', '0.00', '500.00', '10.00', '535.00'],
  mixed: ['500.00', '300.00', '200.00', '4.00', '529.00'],
  deferred: ['500.00', '0.00', '0.00', '0.00', '25.00'],
} as const;

function fixture(
  mode: Mode = 'prepaid',
  zeroFee = false,
  alongsidePrefunded = false,
) {
  const [principal, cash, digital, fee, total] = cases[mode];
  const draft: Draft = {
    ...emptyDraft(),
    type: mode === 'deferred' ? 'on_demand' : 'walk_in',
    method: mode === 'deferred' && !alongsidePrefunded ? 'cash' : 'gcash',
    parcels: [
      {
        ...emptyParcel(),
        category: 'other' as const,
        isCod: mode !== 'prepaid',
        codAmount: principal,
        funding: mode === 'prepaid' ? 'cash' : mode,
        provider: 'maya',
        digitalAmount: digital,
      },
      // A prefunded parcel beside the Deferred one: the shopper has online money by
      // demonstration, so the fee stays online and both reimbursement methods survive.
      ...(alongsidePrefunded
        ? [
            {
              ...emptyParcel(),
              category: 'other' as const,
              isCod: true,
              codAmount: '100.00',
              funding: 'digital' as const,
              provider: 'gcash' as const,
              digitalAmount: '100.00',
            },
          ]
        : []),
    ],
  };
  const quote = {
    combined_service_fee: '25.00',
    line_items: [
      { parcel_index: 0, size_category: 'small', allocated_fee: '25.00' },
    ],
    payment_breakdown: {
      cod: {
        parcels: [
          {
            parcel_index: 0,
            cod_amount: principal,
            cash_cod_amount: cash,
            digital_cod_amount: digital,
            digital_payment_provider: Number(digital) ? 'maya' : null,
            cod_conversion_rate: zeroFee ? '0.00' : '2.00',
            cod_conversion_fee: zeroFee ? '0.00' : fee,
            cash_expected_total: cash,
            digital_expected_total: zeroFee
              ? digital
              : mode === 'digital'
                ? '510.00'
                : mode === 'mixed'
                  ? '204.00'
                  : '0.00',
          },
        ],
      },
      totals: {
        service_fee: '25.00',
        cod_conversion_fee: zeroFee ? '0.00' : fee,
        grand_total:
          zeroFee && (mode === 'digital' || mode === 'mixed')
            ? '525.00'
            : total,
      },
    },
    deferred_reimbursement_estimates:
      mode === 'deferred'
        ? [
            {
              parcel_index: 0,
              principal_amount: '500.00',
              cash: {
                total_due: '500.00',
                conversion_rate: '0.00',
                conversion_fee: '0.00',
              },
              digital: alongsidePrefunded
                ? {
                    total_due: zeroFee ? '500.00' : '510.00',
                    conversion_rate: zeroFee ? '0.00' : '2.00',
                    conversion_fee: zeroFee ? '0.00' : '10.00',
                  }
                : null,
            },
          ]
        : [],
    is_available: true,
    unavailable_reasons: [],
  } as unknown as Quote;
  return { draft, quote };
}

function mount(overrides: Partial<Props> = {}) {
  const props: Props = {
    ...fixture(),
    storeName: 'Aling Nena Store',
    valid: true,
    refreshing: false,
    changed: false,
    submitting: false,
    terms: 'Complete policy.\nSecond paragraph.',
    acknowledged: false,
    acknowledgementDisabled: false,
    onAcknowledgement: jest.fn(),
    onEditPayment: jest.fn(),
    onEditParcel: jest.fn(),
    onRemoveParcel: jest.fn(),
    onAddParcel: jest.fn(),
    onEditNote: jest.fn(),
    onRefreshQuote: jest.fn(),
    ...overrides,
  };
  return { props, ...render(<ReviewBookingStep {...props} />) };
}
/** A line of the price board, by its label, with the amount on the same row. */
function line(label: string) {
  let row = screen.getByText(label).parent;
  while (row && !within(row).queryAllByText(/^₱[\d,.]+$/).length)
    row = row.parent;
  return within(row!);
}

it.each<Mode>(['prepaid', 'cash', 'digital', 'mixed', 'deferred'])(
  'puts only the charges that apply on the price board for %s',
  (mode) => {
    const { draft, quote } = fixture(mode);
    mount({ draft, quote });
    // The row reads the box: its size, its payment, and its own fee from the quote.
    expect(screen.getByText('Small')).toBeOnTheScreen();
    expect(
      !!screen.queryByText(
        mode === 'prepaid' ? 'Prepaid' : `COD ₱${cases[mode][0]}`,
      ),
    ).toBe(true);
    expect(screen.getByText('₱25')).toBeOnTheScreen();
    expect(line('Service fee').getByText('₱25.00')).toBeOnTheScreen();
    expect(!!screen.queryByText('COD for parcel 1')).toBe(
      mode !== 'prepaid' && mode !== 'deferred',
    );
    expect(!!screen.queryByText('Conversion fee')).toBe(
      mode === 'digital' || mode === 'mixed',
    );
    if (mode === 'cash')
      expect(
        line('In cash at the counter').getByText('₱500.00'),
      ).toBeOnTheScreen();
    if (mode === 'digital') {
      expect(screen.getByText('Sent online, by Maya')).toBeOnTheScreen();
      expect(
        line('By Maya, after the store accepts').getByText('₱510.00'),
      ).toBeOnTheScreen();
    }
    if (mode === 'deferred') {
      expect(
        line('At the counter when you claim').getByText('₱25.00'),
      ).toBeOnTheScreen();
      expect(
        line('Also at the counter: parcel 1').getByText('₱500.00'),
      ).toBeOnTheScreen();
      expect(screen.getByText(/Nothing is paid online/)).toBeOnTheScreen();
    } else
      expect(screen.queryByText('At the counter when you claim')).toBeNull();
    expect(screen.queryByText('Not provided')).toBeNull();
  },
);

it.each<Mode>(['digital', 'mixed'])(
  'omits a zero conversion fee for %s without hiding the wallet',
  (mode) => {
    mount(fixture(mode, true));
    expect(screen.queryByText(/Conversion fee/)).toBeNull();
    expect(screen.getByText('Sent online, by Maya')).toBeOnTheScreen();
    expect(
      screen.getByText(mode === 'digital' ? 'By Maya' : 'Cash and Maya'),
    ).toBeOnTheScreen();
  },
);

it('shows the totals by method without charging a second service fee', () => {
  const data = fixture('mixed');
  data.draft.method = 'gcash';
  mount(data);
  expect(line('In cash at the counter').getByText('₱300.00')).toBeOnTheScreen();
  expect(
    line('By Maya, after the store accepts').getByText('₱204.00'),
  ).toBeOnTheScreen();
  expect(
    line('By GCash, after the store accepts').getByText('₱25.00'),
  ).toBeOnTheScreen();
});

it('keeps a Deferred parcel beside a prefunded one as its own cash line at the counter', () => {
  mount(fixture('deferred', false, true));
  expect(screen.getByText('Store pays first')).toBeOnTheScreen();
  expect(
    line('Also at the counter: parcel 1').getByText('₱500.00'),
  ).toBeOnTheScreen();
  // The fee stays online, so the total is not "at the counter".
  expect(screen.queryByText('At the counter when you claim')).toBeNull();
});

it('ends an On-Demand board on one total: the grand total plus each Deferred repayment', () => {
  mount(fixture('deferred'));
  // ₱25.00 service fee (grand total) + ₱500.00 the store paid, due back at the counter.
  expect(line('Total amount to pay').getByText('₱525.00')).toBeOnTheScreen();
});

it('keeps the per-method totals and adds no grand total off On-Demand', () => {
  mount(fixture('cash'));
  expect(screen.queryByText('Total amount to pay')).toBeNull();
});

it('breaks a multi-parcel service fee into each parcel’s own size fee', () => {
  const { draft, quote } = fixture();
  draft.parcels = [draft.parcels[0]!, { ...draft.parcels[0]!, size: 'medium' }];
  quote.line_items = [
    { ...quote.line_items[0]!, allocated_fee: '20.00' },
    { ...quote.line_items[0]!, parcel_index: 1, allocated_fee: '35.00' },
  ];
  quote.combined_service_fee = '55.00';
  mount({ draft, quote });
  expect(screen.getByText('2 parcels: ₱20 + ₱35')).toBeOnTheScreen();
  expect(line('Service fee').getByText('₱55.00')).toBeOnTheScreen();
});

it.each(['', ' \n\t '])(
  'shows a blank note as no note, with a way to add one: %j',
  (notes) => {
    const { draft } = fixture();
    draft.notes = notes;
    const { props } = mount({ draft });
    expect(screen.getByText('No note for the store.')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Add a note' }));
    expect(props.onEditNote).toHaveBeenCalledTimes(1);
  },
);

it('quotes the store note as typed, and edits, removes and adds parcels', () => {
  const { draft, quote } = fixture();
  draft.notes = 'Call Aling Nena when you arrive.\nKeep the parcels upright.';
  draft.parcels = Array.from({ length: 5 }, () => ({ ...draft.parcels[0]! }));
  quote.line_items = draft.parcels.map((_, index) => ({
    ...quote.line_items[0]!,
    parcel_index: index,
  }));
  const { props } = mount({ draft, quote });
  expect(screen.getByText(`“${draft.notes}”`)).toHaveProp('selectable', true);
  fireEvent.press(screen.getByRole('button', { name: 'Edit note' }));
  expect(props.onEditNote).toHaveBeenCalledTimes(1);
  // Five is the most a booking holds.
  expect(
    screen.queryByRole('button', { name: /Add another parcel/ }),
  ).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Edit parcel 5' }));
  expect(props.onEditParcel).toHaveBeenCalledWith(4);
  fireEvent.press(screen.getByRole('button', { name: 'Remove parcel 3' }));
  expect(props.onRemoveParcel).toHaveBeenCalledWith(2);
});

it.each<Draft['type']>(['walk_in', 'pre_scheduled', 'on_demand'])(
  'shows the arrival dates only for Pre-Scheduled, not %s alone',
  (type) => {
    const { draft } = fixture();
    draft.type = type;
    draft.parcels[0]!.expectedFrom = '2026-09-20';
    draft.parcels[0]!.expectedUntil = '2026-09-24';
    mount({ draft });
    expect(!!screen.queryByText('Sep 20 – 24, 2026')).toBe(
      type === 'pre_scheduled',
    );
  },
);

it('edits how you pay, adds a parcel, and ticks the policy under the board', () => {
  const { props } = mount();
  // One parcel cannot be removed: the booking needs at least one.
  expect(screen.queryByRole('button', { name: 'Remove parcel 1' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Edit how you’ll pay' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Add another parcel (4 more allowed)' }),
  );
  expect(props.onEditPayment).toHaveBeenCalledTimes(1);
  expect(props.onAddParcel).toHaveBeenCalledTimes(1);
  // The full policy opens from under the tick.
  expect(screen.queryByText(props.terms!)).toBeNull();
  fireEvent.press(
    screen.getByRole('button', { name: 'Read the booking policy' }),
  );
  expect(screen.getByText(props.terms!)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('checkbox'));
  expect(props.onAcknowledgement).toHaveBeenCalledWith(true);
});

it('says the prices changed under the old tick', () => {
  mount({ changed: true });
  expect(
    screen.getByText('The prices changed while you were here'),
  ).toBeOnTheScreen();
});

it.each(['loading', 'error', 'incomplete', 'unavailable', 'unknown reason'])(
  'keeps the line readable and the recovery reachable for %s',
  (state) => {
    const { quote } = fixture();
    const { props } = mount({
      quote:
        state === 'unavailable' || state === 'unknown reason'
          ? {
              ...quote,
              is_available: false as unknown as Quote['is_available'],
              unavailable_reasons: [
                state === 'unavailable'
                  ? 'capacity_full'
                  : 'a_new_server_reason',
              ],
            }
          : state === 'error'
            ? undefined
            : quote,
      refreshing: state === 'loading',
      quoteError: state === 'error' ? 'Unable to refresh prices.' : undefined,
      valid: state !== 'incomplete',
      acknowledgementDisabled: true,
    });
    expect(screen.getByRole('header', { name: /Parcel 1/ })).toBeOnTheScreen();
    expect(screen.getByRole('checkbox')).toBeDisabled();
    if (state === 'loading')
      expect(screen.getByText('Updating prices…')).toBeOnTheScreen();
    if (state === 'error') {
      expect(
        screen.getByText('We couldn’t price this booking'),
      ).toBeOnTheScreen();
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
      expect(props.onRefreshQuote).toHaveBeenCalledTimes(1);
    }
    if (state === 'incomplete')
      expect(screen.getByText(/Complete all parcel details/)).toBeOnTheScreen();
    if (state === 'unavailable') {
      // The reason is words, never the enum.
      expect(
        screen.getByText(
          'The store doesn’t have space for this many parcels at the moment.',
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/capacity/)).toBeNull();
      expect(screen.getByText('Can’t send now')).toBeOnTheScreen();
      expect(
        screen.queryByRole('button', { name: /Add another parcel/ }),
      ).toBeNull();
    }
    if (state === 'unknown reason') {
      expect(
        screen.getByText('The store can’t take this booking as it is.'),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/new_server/)).toBeNull();
    }
  },
);
