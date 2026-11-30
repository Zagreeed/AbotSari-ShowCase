import { useState } from 'react';
import { Button, Pressable, Text, TextInput, View } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { router } from 'expo-router';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { cssInterop, StyleSheet } from 'react-native-css-interop';
import { cssToReactNativeRuntime } from 'react-native-css-interop/css-to-rn';
import { BookingTypeStep } from '@/features/booking/booking-setup';
import { AppButton } from '@/components/ui/app-button';
import type { BookingType } from '@/features/booking/draft';
import '@/i18n';
import {
  ParcelDetailsStep,
  type ParcelValidation,
} from '@/features/booking/parcel-details-step';
import { emptyDraft } from '@/features/booking/draft';
import { useParcelKeyboard } from '@/features/booking/use-parcel-keyboard';
import { Choice, SelectionIndicator } from '@/features/booking/booking-ui';
import { Wallet } from 'phosphor-react-native';
import { ParcelCountStep } from '@/features/booking/booking-setup';
import { render, within } from '@testing-library/react-native';
import { ReviewBookingStep } from '@/features/booking/review-booking-step';
import { AmountHero } from '@/features/booking/payment-ui';
import tokens from '@/theme/tokens.json';

afterEach(() => jest.restoreAllMocks());

/** Optional details start folded away; a test that fills one opens the group first. */
function optionalField(label: string) {
  if (!screen.queryByLabelText(label))
    fireEvent.press(
      screen.getByRole('button', { name: 'Courier and tracking' }),
    );
  return screen.getByLabelText(label);
}

it.each(
  [320, 390, 430].flatMap((width) =>
    [1, 2].map((fontScale) => ({ width, fontScale })),
  ),
)(
  'keeps review values readable at $width points and $fontScale font scale',
  ({ width, fontScale }) => {
    jest
      .spyOn(
        jest.requireActual<typeof import('react-native')>('react-native'),
        'useWindowDimensions',
      )
      .mockReturnValue({ width, fontScale, height: 844, scale: 1 });
    const draft = emptyDraft();
    draft.type = 'walk_in';
    draft.method = 'cash';
    draft.parcels[0] = {
      ...draft.parcels[0]!,
      isCod: true,
      codAmount: '12345.67',
      tracking: 'LONGTRACKING'.repeat(8),
    };
    render(
      <ReviewBookingStep
        draft={draft}
        storeName="Tindahan ni Rosa"
        valid
        refreshing
        changed={false}
        submitting={false}
        acknowledgementDisabled
        acknowledged={false}
        onAcknowledgement={jest.fn()}
        onEditPayment={jest.fn()}
        onEditParcel={jest.fn()}
        onRemoveParcel={jest.fn()}
        onAddParcel={jest.fn()}
        onEditNote={jest.fn()}
        onRefreshQuote={jest.fn()}
      />,
    );
    // The chips wrap rather than shrink: a long COD amount stays whole at any width and scale.
    const value = screen.getByText('COD ₱12,345.67');
    expect(hostParent(hostParent(value))).toHaveStyle({ flexWrap: 'wrap' });
    expect(value.props.allowFontScaling).not.toBe(false);
    expect(value.props.numberOfLines).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Edit parcel 1' })).toHaveStyle({
      minHeight: 48,
    });
    expect(
      screen.getByRole('button', { name: 'Edit how you’ll pay' }),
    ).toHaveStyle({ minHeight: 48 });
    void width;
    void fontScale;
    void tokens;
  },
);

it.each(
  [320, 390, 430].flatMap((width) =>
    [1, 2].map((fontScale) => ({ width, fontScale })),
  ),
)(
  'keeps the payment amount whole at $width points and $fontScale font scale',
  ({ width, fontScale }) => {
    jest
      .spyOn(
        jest.requireActual<typeof import('react-native')>('react-native'),
        'useWindowDimensions',
      )
      .mockReturnValue({ width, fontScale, height: 844, scale: 1 });
    render(
      <AmountHero
        eyebrow="Amount to pay via GCash"
        amount="12345.67"
        meta="Booking 12 · 2 parcels"
        expanded
        onToggle={jest.fn()}
      />,
    );
    const amount = screen.getByText('₱12,345.67');
    expect(amount).toHaveStyle({
      fontSize: 46,
      lineHeight: 46,
      color: '#0d1f1a',
    });
    // Shrinking or clipping the one number the screen exists for is never an option.
    expect(amount.props.allowFontScaling).not.toBe(false);
    expect(amount.props.numberOfLines).toBeUndefined();
    expect(amount).toHaveProp('selectable', true);
    expect(
      screen.getByRole('button', { name: /what the amount is made of/ }),
    ).toHaveStyle({ minHeight: 48 });
  },
);

it('reports a missing server total as unavailable rather than as zero', () => {
  const onRefresh = jest.fn();
  render(
    <AmountHero
      eyebrow="Amount to pay via GCash"
      amount={null}
      meta="Booking 12 · 2 parcels"
      expanded={false}
      onToggle={jest.fn()}
      onRefresh={onRefresh}
    />,
  );
  expect(screen.getByText('Amount unavailable')).toBeOnTheScreen();
  expect(screen.queryByText('₱0.00')).toBeNull();
  fireEvent.press(
    screen.getByRole('button', { name: 'Refresh booking status' }),
  );
  expect(onRefresh).toHaveBeenCalled();
});

function hostParent(node: ReturnType<typeof screen.getByText>) {
  let parent = node.parent;
  while (parent && typeof parent.type !== 'string') parent = parent.parent;
  return parent!;
}

beforeAll(async () => {
  // The NativeWind JSX runtime deliberately skips primitive registration in Jest.
  // Register it explicitly so this test exercises native runtime transitions.
  cssInterop(View, { className: 'style' });
  cssInterop(Text, { className: 'style' });
  cssInterop(Pressable, { className: 'style' });
  cssInterop(TextInput, { className: 'style' });
  const previous = process.env.NATIVEWIND_OS;
  process.env.NATIVEWIND_OS = 'android';
  try {
    const config = require('../tailwind.config');
    const result = await postcss([tailwind(config)]).process(
      '@tailwind utilities;',
      { from: undefined },
    );
    StyleSheet.registerCompiled(cssToReactNativeRuntime(result.css));
  } finally {
    if (previous === undefined) delete process.env.NATIVEWIND_OS;
    else process.env.NATIVEWIND_OS = previous;
  }
});

function ParcelRoute() {
  const [draft, setDraft] = useState(emptyDraft);
  const [validation, setValidation] = useState<ParcelValidation>({});
  const keyboard = useParcelKeyboard('2:0', true);
  return (
    <ParcelDetailsStep
      draft={draft}
      index={0}
      horizon={30}
      validation={validation}
      keyboard={keyboard}
      fees={{}}
      onTouch={(field) => setValidation({ 0: { [field]: true } })}
      onCopyPrevious={() => {}}
      onPatch={(changes) =>
        setDraft((old) => ({
          ...old,
          parcels: [{ ...old.parcels[0]!, ...changes }],
        }))
      }
      onNotes={(notes) => setDraft((old) => ({ ...old, notes }))}
      onPickDate={() => {}}
      onApplySchedule={() => {}}
    />
  );
}

it('renders parcel selection and error transitions with compiled native styles inside the router', () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    renderRouter({ index: ParcelRoute });
    fireEvent.press(screen.getByRole('radio', { name: 'Medium' }));
    expect(screen.getByRole('radio', { name: 'Medium' })).toHaveStyle({
      borderColor: '#00685a',
    });
    fireEvent.press(screen.getByRole('radio', { name: 'Cash on delivery' }));
    fireEvent(
      screen.getByLabelText('COD amount the courier collects'),
      'blur',
      {
        nativeEvent: {},
      },
    );
    expect(screen.getByText('Enter the COD amount.')).toHaveStyle({
      color: '#b3261e',
    });
    fireEvent.changeText(
      screen.getByLabelText('COD amount the courier collects'),
      '123',
    );
    expect(screen.queryByText('Enter the COD amount.')).toBeNull();
    expect(optionalField('What it looks like')).toHaveStyle({
      minHeight: 96,
      maxHeight: 192,
    });
    expect(optionalField('What it looks like')).toHaveProp(
      'textAlignVertical',
      'top',
    );
    fireEvent.press(screen.getByRole('radio', { name: 'Prepaid' }));
    expect(
      screen.queryByLabelText('COD amount the courier collects'),
    ).toBeNull();
    expect(log.mock.calls.flat().join('\n')).not.toContain(
      'CssInterop upgrade warning',
    );
  } finally {
    log.mockRestore();
  }
});

function SetupRoute() {
  const [type, setType] = useState<BookingType | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <>
      <BookingTypeStep
        selected={type}
        deferredCodEligible
        responseMinutes={10}
        onSelect={setType}
      />
      <Button
        title="Toggle loading"
        onPress={() => setLoading((value) => !value)}
      />
      <AppButton
        label={
          type
            ? `Continue with ${{ walk_in: 'Walk-In', pre_scheduled: 'Pre-Scheduled', on_demand: 'On-Demand' }[type]}`
            : 'Continue'
        }
        disabled={!type || loading}
        onPress={() => router.push('./next')}
      />
    </>
  );
}

it('keeps navigation intact when native styles enable the footer and change booking types', () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const app = renderRouter({
      index: SetupRoute,
      next: () => <Text>Next booking screen</Text>,
    });
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveStyle({
      backgroundColor: '#eeeae4',
    });
    for (const name of ['Walk-In', 'Pre-Scheduled', 'On-Demand', 'Walk-In']) {
      fireEvent.press(screen.getByRole('radio', { name }));
      expect(
        screen.getByRole('button', { name: `Continue with ${name}` }),
      ).toBeEnabled();
      fireEvent.press(screen.getByRole('button', { name: 'Toggle loading' }));
      expect(
        screen.getByRole('button', { name: `Continue with ${name}` }),
      ).toBeDisabled();
      fireEvent.press(screen.getByRole('button', { name: 'Toggle loading' }));
    }
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue with Walk-In' }),
    );
    expect(app.getPathname()).toBe('/next');
    expect(screen.getByText('Next booking screen')).toBeOnTheScreen();
    expect(log.mock.calls.flat().join('\n')).not.toContain(
      'CssInterop upgrade warning',
    );
  } finally {
    log.mockRestore();
  }
});

it.each(['row', 'tile'] as const)(
  'reserves identical %s choice geometry before and after selection',
  (layout) => {
    const props = {
      presentation: 'booking' as const,
      layout,
      label: 'A long digital payment provider label',
      detail: 'Transfer after the store accepts this booking.',
      icon: Wallet,
      onPress: jest.fn(),
    };
    const { rerender } = render(<Choice {...props} selected={false} />);
    const radio = () => screen.getByRole('radio', { name: props.label });
    const content = () => hostParent(within(radio()).getByText(props.label));
    const indicator = () =>
      screen
        .UNSAFE_getByType(SelectionIndicator)
        .find((node) => typeof node.type === 'string');
    const contentStyle = content().props.style;
    expect(radio()).not.toBeChecked();
    expect(radio()).toHaveStyle({ borderWidth: 2, minHeight: 56, padding: 12 });
    expect(indicator()).toHaveStyle({
      width: 24,
      height: 24,
      flexShrink: 0,
      borderWidth: 2,
    });
    expect(within(radio()).getByText(props.label)).toHaveStyle({
      fontSize: 14,
      lineHeight: 20,
    });
    rerender(<Choice {...props} selected />);
    expect(radio()).toBeChecked();
    expect(radio()).toHaveStyle({ borderWidth: 2, minHeight: 56, padding: 12 });
    expect(content().props.style).toEqual(contentStyle);
    expect(indicator()).toHaveStyle({
      width: 24,
      height: 24,
      flexShrink: 0,
      borderWidth: 2,
    });
    expect(
      within(radio()).getByText(props.label).props.numberOfLines,
    ).toBeUndefined();
    expect(
      within(radio()).getByText(props.label).props.allowFontScaling,
    ).not.toBe(false);
  },
);

it.each(
  [320, 390, 430].flatMap((width) =>
    [1, 2].map((fontScale) => ({ width, fontScale })),
  ),
)(
  'adapts parcel sizes and the five-parcel counter at $width points and $fontScale font scale',
  ({ width, fontScale }) => {
    jest
      .spyOn(
        jest.requireActual<typeof import('react-native')>('react-native'),
        'useWindowDimensions',
      )
      .mockReturnValue({ width, fontScale, height: 844, scale: 1 });
    const count = render(
      <ParcelCountStep
        count={5}
        max={5}
        storeName="Tindahan ni Rosa"
        smallFee="20.00"
        mediumFee="35.00"
        onCountChange={jest.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Add one parcel' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Remove one parcel' }),
    ).toHaveStyle({ width: 56, height: 56 });
    expect(screen.getByText('₱20')).toBeOnTheScreen();
    count.unmount();
    render(<ParcelRoute />);
    const sizes = screen.getByLabelText('Parcel size');
    if (width < 360 || fontScale > 1.3)
      expect(sizes).not.toHaveStyle({ flexDirection: 'row' });
    else expect(sizes).toHaveStyle({ flexDirection: 'row' });
    expect(optionalField('Courier')).toHaveStyle({
      fontSize: 16,
      lineHeight: 24,
      minHeight: 48,
    });
    expect(
      screen.getByLabelText('Note for the store (all parcels)'),
    ).toBeOnTheScreen();
  },
);
