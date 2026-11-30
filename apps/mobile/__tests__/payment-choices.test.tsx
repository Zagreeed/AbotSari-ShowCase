import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import {
  digitalCodOverLimit,
  offersFunding,
  PaymentChoicesStep,
} from '@/features/booking/payment-choices-step';
import { emptyDraft, emptyParcel, type Draft } from '@/features/booking/draft';
import type { Method, Store } from '@/features/booking/booking-api';

const cod: NonNullable<Store['cod_options']> = {
  digital_prefunding_enabled: true,
  mixed_funding_enabled: true,
  supported_digital_providers: ['gcash', 'maya'],
  deferred_cod_enabled: true,
  max_deferred_cod_amount: '2500.00',
  deferred_cod_premium_rate: '3.00',
  max_digital_cod_amount: '10000.00',
  effective_conversion_rate: '2.00',
};
const initial: Draft = {
  ...emptyDraft(),
  type: 'on_demand',
  parcels: Array.from({ length: 5 }, (_, i) => ({
    ...emptyParcel(),
    category: 'other' as const,
    isCod: i !== 1,
    codAmount: `${100 + i}.00`,
  })),
};
function Editor({
  methods = ['cash', 'gcash', 'maya'],
  options = cod,
  eligible = true,
  type = 'on_demand',
  showUnanswered = false,
  onChangeToWalkIn = () => {},
}: {
  methods?: Method[];
  options?: Store['cod_options'];
  eligible?: boolean;
  type?: Draft['type'];
  showUnanswered?: boolean;
  onChangeToWalkIn?: () => void;
}) {
  const [draft, setDraft] = useState({ ...initial, type });
  return (
    <PaymentChoicesStep
      draft={draft}
      methods={methods}
      cod={options}
      deferredCodEligible={eligible}
      showUnanswered={showUnanswered}
      onChangeToWalkIn={onChangeToWalkIn}
      onMethod={(method) => setDraft((old) => ({ ...old, method }))}
      onPatch={(index, changes) =>
        setDraft((old) => ({
          ...old,
          parcels: old.parcels.map((p, i) =>
            i === index ? { ...p, ...changes } : p,
          ),
        }))
      }
    />
  );
}

it('keeps service-fee selection independent of each COD parcel and preserves provider choices', () => {
  render(<Editor />);
  expect(
    screen.queryByRole('header', { name: 'Parcel 2 · COD funding' }),
  ).toBeNull();
  // The provider sub-options render "GCash"/"Maya" as their visible text, so the
  // service-fee radios are matched inside their own group rather than screen-wide.
  const serviceFee = within(screen.getByLabelText('Service-fee payment'));
  const first = within(screen.getByLabelText('COD funding for parcel 1'));
  const fifth = within(screen.getByLabelText('COD funding for parcel 5'));
  fireEvent.press(serviceFee.getByRole('radio', { name: 'GCash' }));
  fireEvent.press(
    first.getByRole('radio', { name: 'You send it online first' }),
  );
  fireEvent.press(first.getByRole('radio', { name: 'Maya for parcel 1' }));
  fireEvent.press(fifth.getByRole('radio', { name: 'The store pays first' }));
  expect(serviceFee.getByRole('radio', { name: 'GCash' })).toBeChecked();
  expect(
    first.getByRole('radio', { name: 'You send it online first' }),
  ).toBeChecked();
  expect(first.getByRole('radio', { name: 'Maya for parcel 1' })).toBeChecked();
  expect(fifth.queryByRole('radio', { name: 'Maya for parcel 5' })).toBeNull();
  expect(fifth.getByRole('radio', { name: 'The store pays first' })).toHaveProp(
    'accessibilityHint',
    expect.stringContaining('₱2,500.00'),
  );
  // Cash is not an On-Demand option, so Deferred COD is the funding mode that clears the
  // provider sub-panel here.
  fireEvent.press(first.getByRole('radio', { name: 'The store pays first' }));
  expect(first.queryByRole('radio', { name: 'Maya for parcel 1' })).toBeNull();
  expect(first.queryByText(/conversion fee applies/)).toBeNull();
  fireEvent.press(
    first.getByRole('radio', { name: 'You send it online first' }),
  );
  expect(
    first.getByRole('radio', { name: 'GCash for parcel 1' }),
  ).toBeChecked();
});

it('never offers mixed cash and digital COD funding', () => {
  render(<Editor />);
  expect(
    screen.queryAllByRole('radio', { name: 'Mixed cash and digital COD' }),
  ).toHaveLength(0);
  expect(screen.queryByLabelText(/Digital portion/)).toBeNull();
});

it('offers only store-supported service methods and COD providers', () => {
  render(
    <Editor
      methods={['maya']}
      options={{
        ...cod,
        supported_digital_providers: ['maya'],
        mixed_funding_enabled: false,
      }}
    />,
  );
  expect(screen.queryByRole('radio', { name: 'Cash' })).toBeNull();
  expect(screen.queryByRole('radio', { name: 'GCash' })).toBeNull();
  expect(
    screen.queryAllByRole('radio', { name: 'You hand it over in cash' }),
  ).toHaveLength(0);
  const first = within(screen.getByLabelText('COD funding for parcel 1'));
  fireEvent.press(
    first.getByRole('radio', { name: 'You send it online first' }),
  );
  expect(first.getByRole('radio', { name: 'Maya for parcel 1' })).toBeChecked();
  expect(first.queryByRole('radio', { name: 'GCash for parcel 1' })).toBeNull();
});

it.each([
  { type: 'walk_in' as const, eligible: true, enabled: true },
  { type: 'pre_scheduled' as const, eligible: true, enabled: true },
  { type: 'on_demand' as const, eligible: false, enabled: true },
  { type: 'on_demand' as const, eligible: true, enabled: false },
])(
  'hides Deferred COD when its eligibility fails: %j',
  ({ type, eligible, enabled }) => {
    render(
      <Editor
        type={type}
        eligible={eligible}
        options={{
          ...cod,
          deferred_cod_enabled: enabled,
          digital_prefunding_enabled: false,
          mixed_funding_enabled: false,
        }}
      />,
    );
    expect(
      screen.queryAllByRole('radio', { name: 'The store pays first' }),
    ).toHaveLength(0);
    expect(
      screen.queryAllByRole('radio', { name: 'You send it online first' }),
    ).toHaveLength(0);
  },
);

it('fills in no COD funding choice, and names the parcel once Continue has asked', () => {
  const { rerender } = render(<Editor />);
  for (const parcel of [1, 3, 4, 5]) {
    const group = within(
      screen.getByLabelText(`COD funding for parcel ${parcel}`),
    );
    for (const option of ['You send it online first', 'The store pays first'])
      expect(group.getByRole('radio', { name: option })).not.toBeChecked();
  }
  // Nothing is wrong yet, so nothing is reported yet.
  expect(screen.queryByRole('alert')).toBeNull();
  rerender(<Editor showUnanswered />);
  expect(
    screen.getByText('Choose who pays the courier for parcel 1.'),
  ).toBeOnTheScreen();
  // Parcel 2 is not COD, so it is neither asked nor blamed.
  expect(
    screen.queryByText('Choose who pays the courier for parcel 2.'),
  ).toBeNull();
  const first = within(screen.getByLabelText('COD funding for parcel 1'));
  fireEvent.press(
    first.getByRole('radio', { name: 'You send it online first' }),
  );
  expect(
    screen.queryByText('Choose who pays the courier for parcel 1.'),
  ).toBeNull();
});

it('offers no cash on On-Demand, because the shopper is away from the store', () => {
  render(<Editor />);
  // The wizard already filters cash out of `methods`; the step refuses it too, so a stale draft
  // or a future caller cannot reintroduce a choice the server rejects.
  expect(
    within(screen.getByLabelText('COD funding for parcel 1')).queryByRole(
      'radio',
      { name: 'You hand it over in cash' },
    ),
  ).toBeNull();
  expect(screen.getByText(/You pay after the store accepts/)).toBeOnTheScreen();
});

it('keeps cash available to the booking types that can reach the counter', () => {
  render(<Editor type="walk_in" />);
  const first = within(screen.getByLabelText('COD funding for parcel 1'));
  expect(
    first.getByRole('radio', { name: 'You hand it over in cash' }),
  ).toBeOnTheScreen();
  expect(
    within(screen.getByLabelText('Service-fee payment')).getByRole('radio', {
      name: 'Cash',
    }),
  ).toBeOnTheScreen();
});

it('explains a store that leaves an On-Demand COD parcel no funding option at all', () => {
  // Cash is gone for On-Demand, digital prefunding is off and Deferred COD is unavailable, so the
  // group would otherwise render empty while Continue still demanded an answer.
  render(
    <Editor
      methods={['gcash']}
      options={{ ...cod, digital_prefunding_enabled: false }}
      eligible={false}
    />,
  );
  const first = within(screen.getByLabelText('COD funding for parcel 1'));
  expect(first.queryByRole('radio')).toBeNull();
  expect(
    screen.getAllByText(/cannot fund a COD parcel/).length,
  ).toBeGreaterThan(0);
});

it('still asks for a funding choice while the store offers one', () => {
  render(<Editor showUnanswered />);
  expect(screen.queryByText(/cannot fund a COD parcel/)).toBeNull();
  expect(
    screen.getByText('Choose who pays the courier for parcel 1.'),
  ).toBeOnTheScreen();
});

it('explains that a cash-only store cannot take an On-Demand booking, and offers Walk-In', () => {
  const onChangeToWalkIn = jest.fn();
  render(<Editor methods={[]} onChangeToWalkIn={onChangeToWalkIn} />);
  expect(screen.getByRole('alert')).toHaveTextContent(/cash only/);
  expect(screen.queryByLabelText('Service-fee payment')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Change to Walk-In' }));
  expect(onChangeToWalkIn).toHaveBeenCalledTimes(1);
});

// Deferred COD is repaid at the counter, so an all-Deferred booking's service fee is cash too and
// the choice above it stops being a choice. The lock is retroactive — the fee group sits above the
// funding rows that cause it — so it is announced rather than silently swapped.
function deferEveryCodParcel() {
  for (const index of [1, 2, 3, 4, 5]) {
    const group = screen.queryByLabelText(`COD funding for parcel ${index}`);
    if (!group) continue;
    fireEvent.press(
      within(group).getByRole('radio', { name: 'The store pays first' }),
    );
  }
}

it('locks the service fee to cash once every COD parcel is deferred', () => {
  render(<Editor />);
  expect(
    within(screen.getByLabelText('Service-fee payment')).getByRole('radio', {
      name: 'GCash',
    }),
  ).toBeTruthy();

  deferEveryCodParcel();

  // No radiogroup left: cash is the only method the server accepts here, so offering a choice
  // would be offering one that does not exist.
  expect(screen.queryByLabelText('Service-fee payment')).toBeNull();
  expect(
    screen.getByLabelText(/Service-fee payment: Cash\./),
  ).toHaveTextContent(/when you claim/);
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
    expect.stringContaining('Service fee set to cash'),
  );
});

it('names the dead end when the store takes no cash to settle a deferred booking', () => {
  render(<Editor methods={['gcash', 'maya']} />);
  deferEveryCodParcel();
  expect(screen.getByRole('alert')).toHaveTextContent(
    /does not take cash, so it cannot settle a Deferred COD booking/,
  );
  expect(screen.queryByLabelText(/Service-fee payment: Cash\./)).toBeNull();
});

it('treats a Deferred choice as gone once the store turns Deferred COD off', () => {
  const draft = { ...initial, type: 'on_demand' as const };
  const methods: Method[] = ['gcash'];
  expect(offersFunding('deferred', draft, methods, cod, true)).toBe(true);
  expect(
    offersFunding(
      'deferred',
      draft,
      methods,
      { ...cod, deferred_cod_enabled: false },
      true,
    ),
  ).toBe(false);
  // The shopper must qualify too, and only On-Demand defers.
  expect(offersFunding('deferred', draft, methods, cod, false)).toBe(false);
  expect(
    offersFunding(
      'deferred',
      { ...draft, type: 'walk_in' },
      methods,
      cod,
      true,
    ),
  ).toBe(false);
});

describe('the store cap on COD sent online', () => {
  const cod = {
    digital_prefunding_enabled: true,
    supported_digital_providers: ['gcash'],
    effective_conversion_rate: '2.00',
    max_digital_cod_amount: '1000.00',
    mixed_funding_enabled: false,
    deferred_cod_enabled: false,
    max_deferred_cod_amount: '0.00',
  } as unknown as Store['cod_options'];
  const draft = (amounts: string[]): Draft => ({
    ...emptyDraft(),
    type: 'pre_scheduled',
    parcels: amounts.map((codAmount) => ({
      ...emptyParcel(),
      isCod: true,
      codAmount,
      funding: 'digital',
    })),
  });

  it('sums every parcel sent online, as CodPricingService does', () => {
    expect(digitalCodOverLimit(draft(['600', '400']), cod)).toBeNull();
    const over = digitalCodOverLimit(draft(['600', '500']), cod);
    expect(over?.first).toBe(0);
    expect(over?.message).toContain('₱1,000.00');
    expect(over?.message).toContain('₱1,100.00');
  });

  it('ignores parcels not sent online', () => {
    const d = draft(['5000']);
    d.parcels[0]!.funding = 'deferred';
    expect(digitalCodOverLimit(d, cod)).toBeNull();
  });
});
