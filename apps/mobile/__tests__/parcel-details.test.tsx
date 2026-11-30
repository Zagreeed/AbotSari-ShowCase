import { useState } from 'react';
import { Button, View } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import {
  ParcelDetailsStep,
  type ParcelValidation,
} from '@/features/booking/parcel-details-step';
import {
  addDays,
  calendarDate,
  emptyDraft,
  manilaToday,
  emptyParcel,
  parcelErrors,
  validateParcel,
  type Draft,
} from '@/features/booking/draft';
import type { ParcelKeyboard } from '@/features/booking/use-parcel-keyboard';

const keyboard = {
  registerControl: jest.fn(),
  registerInput: jest.fn(),
  registerTarget: jest.fn(),
  onFocus: jest.fn(),
  onBlur: jest.fn(),
  nextInput: jest.fn(),
  reveal: jest.fn(),
} as unknown as ParcelKeyboard;

/** Optional details start folded away; a test that fills one opens the group first. */
function optionalField(label: string) {
  if (!screen.queryByLabelText(label))
    fireEvent.press(
      screen.getByRole('button', { name: 'Courier and tracking' }),
    );
  return screen.getByLabelText(label);
}

function Editor({
  initial = emptyDraft(),
  attempted = false,
}: {
  initial?: Draft;
  attempted?: boolean;
}) {
  const [draft, setDraft] = useState(initial);
  const [index, setIndex] = useState(0);
  const [validation, setValidation] = useState<ParcelValidation>(
    attempted ? { 0: { attempted: true } } : {},
  );
  return (
    <View>
      {/* The line's parcel boxes live in the wizard; these stand in for them. */}
      {draft.parcels.map((_, i) => (
        <Button
          key={i}
          title={`Go to parcel ${i + 1}`}
          onPress={() => setIndex(i)}
        />
      ))}
      <ParcelDetailsStep
        draft={draft}
        index={index}
        horizon={30}
        validation={validation}
        keyboard={keyboard}
        fees={{ small: '20.00', medium: '35.00' }}
        onCopyPrevious={() =>
          setDraft((old) => ({
            ...old,
            parcels: old.parcels.map((p, i) =>
              i === index
                ? {
                    ...p,
                    category: old.parcels[index - 1]!.category,
                    size: old.parcels[index - 1]!.size,
                    isCod: old.parcels[index - 1]!.isCod,
                  }
                : p,
            ),
          }))
        }
        onTouch={(field) =>
          setValidation((old) => ({
            ...old,
            [index]: { ...old[index], [field]: true },
          }))
        }
        onPatch={(changes) =>
          setDraft((old) => ({
            ...old,
            parcels: old.parcels.map((p, i) =>
              i === index ? { ...p, ...changes } : p,
            ),
          }))
        }
        onNotes={(notes) => setDraft((old) => ({ ...old, notes }))}
        onPickDate={(end) =>
          setDraft((old) => ({
            ...old,
            parcels: old.parcels.map((p, i) =>
              i === index
                ? {
                    ...p,
                    [end === 'from' ? 'expectedFrom' : 'expectedUntil']:
                      addDays(manilaToday(), end === 'from' ? 1 : 3),
                  }
                : p,
            ),
          }))
        }
        onApplySchedule={() =>
          setDraft((old) => ({
            ...old,
            parcels: old.parcels.map((p) => ({
              ...p,
              expectedFrom: old.parcels[index]!.expectedFrom,
              expectedUntil: old.parcels[index]!.expectedUntil,
            })),
          }))
        }
      />
    </View>
  );
}
beforeEach(() => jest.clearAllMocks());

it('separates size and payment choices and preserves optional fields and defaults', () => {
  render(<Editor />);
  expect(screen.getByRole('header', { name: 'Size' })).toBeOnTheScreen();
  expect(
    screen.getByRole('header', { name: 'Payment for this parcel' }),
  ).toBeOnTheScreen();
  // Each size shows the store's own fee, whole pesos.
  expect(screen.getByRole('radio', { name: 'Small, ₱20' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Medium, ₱35' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'Prepaid' })).toBeChecked();
  expect(screen.queryByLabelText('COD amount the courier collects')).toBeNull();
  // Contents are always asked, never defaulted.
  expect(validateParcel(emptyParcel(), 'walk_in', 30)).toMatch(/inside/);
});

it('opens courier and tracking by default, and folding them keeps what was typed', () => {
  render(<Editor />);
  const toggle = () =>
    screen.getByRole('button', { name: 'Courier and tracking' });
  expect(toggle()).toBeExpanded();
  fireEvent.press(toggle());
  expect(
    screen.getByText('Optional · courier, tracking number, description'),
  ).toBeOnTheScreen();
  expect(screen.queryByLabelText('Courier')).toBeNull();
  fireEvent.press(toggle());
  expect(toggle()).toBeExpanded();
  fireEvent.changeText(screen.getByLabelText('Courier'), 'J&T');
  // Folding it again keeps the value, and the summary counts it.
  fireEvent.press(toggle());
  expect(screen.queryByLabelText('Courier')).toBeNull();
  expect(screen.getByText('Optional · 1 of 3 added')).toBeOnTheScreen();
  fireEvent.press(toggle());
  expect(screen.getByLabelText('Courier')).toHaveDisplayValue('J&T');
});

it('opens optional details a parcel already has, and cannot fold one that shows an error', () => {
  render(
    <Editor
      attempted
      initial={{
        ...emptyDraft(),
        parcels: [
          {
            ...emptyParcel(),
            category: 'other' as const,
            courier: 'x'.repeat(101),
          },
        ],
      }}
    />,
  );
  expect(screen.getByLabelText('Courier')).toBeOnTheScreen();
  // The wizard's "Show me" has to be able to reach the field the error names.
  fireEvent.press(screen.getByRole('button', { name: 'Courier and tracking' }));
  expect(screen.getByLabelText('Courier')).toBeOnTheScreen();
});

it('reveals errors on blur, preserves them during unrelated edits and removes inactive COD errors', () => {
  render(<Editor />);
  fireEvent.press(screen.getByRole('radio', { name: 'Cash on delivery' }));
  const amount = screen.getByLabelText('COD amount the courier collects');
  expect(screen.getByText('Required')).toBeOnTheScreen();
  expect(screen.queryByText('Enter the COD amount.')).toBeNull();
  fireEvent(amount, 'blur', { nativeEvent: {} });
  expect(screen.getByText('Enter the COD amount.')).toBeOnTheScreen();
  fireEvent.changeText(optionalField('Courier'), 'J&T');
  expect(screen.getByText('Enter the COD amount.')).toBeOnTheScreen();
  fireEvent.changeText(amount, '125');
  expect(screen.queryByText('Enter the COD amount.')).toBeNull();
  fireEvent.changeText(amount, '');
  fireEvent.press(screen.getByRole('radio', { name: 'Prepaid' }));
  expect(screen.queryByText('Enter the COD amount.')).toBeNull();
  expect(optionalField('Courier')).toHaveDisplayValue('J&T');
});

it('keeps values and known errors attached to the correct parcel and notes booking-wide', () => {
  render(
    <Editor
      initial={{
        ...emptyDraft(),
        parcels: Array.from({ length: 5 }, emptyParcel),
      }}
    />,
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Cash on delivery' }));
  fireEvent(screen.getByLabelText('COD amount the courier collects'), 'blur', {
    nativeEvent: {},
  });
  fireEvent.changeText(optionalField('Courier'), 'First courier');
  fireEvent.changeText(
    screen.getByLabelText('Note for the store (all parcels)'),
    'Call on arrival',
  );
  fireEvent.press(screen.getByRole('button', { name: 'Go to parcel 5' }));
  expect(screen.queryByText('Enter the COD amount.')).toBeNull();
  expect(optionalField('Courier')).toHaveDisplayValue('');
  expect(
    screen.getByLabelText('Note for the store (all parcels)'),
  ).toHaveDisplayValue('Call on arrival');
  fireEvent.press(screen.getByRole('button', { name: 'Go to parcel 1' }));
  expect(screen.getByText('Enter the COD amount.')).toBeOnTheScreen();
  expect(optionalField('Courier')).toHaveDisplayValue('First courier');
});

it('corrects a missing window and applies the chosen dates to every parcel', () => {
  render(
    <Editor
      attempted
      initial={{
        ...emptyDraft(),
        type: 'pre_scheduled',
        parcels: [
          { ...emptyParcel(), category: 'other' },
          { ...emptyParcel(), category: 'other' },
        ],
      }}
    />,
  );
  expect(
    screen.getByText('Choose the earliest arrival date.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Choose the latest arrival date.')).toBeOnTheScreen();
  fireEvent.press(
    screen.getByRole('button', { name: 'Earliest arrival, not chosen' }),
  );
  fireEvent.press(
    screen.getByRole('button', { name: 'Latest arrival, not chosen' }),
  );
  expect(screen.queryByText('Choose the earliest arrival date.')).toBeNull();
  expect(screen.queryByText('Choose the latest arrival date.')).toBeNull();
  fireEvent.press(
    screen.getByRole('button', { name: 'Use these dates for all 2 parcels' }),
  );
  // The press is confirmed where it happened: the button gives way to a success line.
  expect(screen.getByText(/parcels use these dates\./)).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', { name: 'Use these dates for all 2 parcels' }),
  ).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Go to parcel 2' }));
  expect(
    screen.getByRole('button', {
      name: `Latest arrival, ${calendarDate(addDays(manilaToday(), 3))}`,
    }),
  ).toBeOnTheScreen();
});

it('asks what is inside with all ten stickers in one radio group', () => {
  render(<Editor attempted />);
  expect(
    screen.getByText('Choose what’s inside this parcel.'),
  ).toBeOnTheScreen();
  // Stickers, not a dropdown: every category is on screen at once.
  expect(
    within(screen.getByLabelText('What’s inside')).getAllByRole('radio'),
  ).toHaveLength(10);
  expect(screen.getByRole('radio', { name: 'Documents' })).not.toBeChecked();
  fireEvent.press(screen.getByRole('radio', { name: 'Electronics' }));
  expect(screen.getByRole('radio', { name: 'Electronics' })).toBeChecked();
  expect(screen.queryByText('Choose what’s inside this parcel.')).toBeNull();
});

it('copies what is inside, the size and the payment from the previous parcel', () => {
  render(
    <Editor
      initial={{
        ...emptyDraft(),
        parcels: [
          {
            ...emptyParcel(),
            category: 'shoes_bags',
            size: 'medium',
            isCod: true,
            codAmount: '650',
          },
          emptyParcel(),
        ],
      }}
    />,
  );
  // The first parcel has nothing before it to copy.
  expect(screen.queryByRole('button', { name: /Same as parcel/ })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Go to parcel 2' }));
  fireEvent.press(screen.getByRole('button', { name: 'Same as parcel 1' }));
  expect(screen.getByRole('radio', { name: 'Shoes & bags' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Medium, ₱35' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Cash on delivery' })).toBeChecked();
  // The amount is each seller's own, so it is never copied.
  expect(
    screen.getByLabelText('COD amount the courier collects'),
  ).toHaveDisplayValue('');
  // Each copied answer stays editable.
  fireEvent.press(screen.getByRole('radio', { name: 'Small, ₱20' }));
  expect(screen.getByRole('radio', { name: 'Small, ₱20' })).toBeChecked();
});

it('uses Next through text inputs and Done for booking notes while preserving multiline text', () => {
  render(
    <Editor
      initial={{
        ...emptyDraft(),
        parcels: [
          {
            ...emptyParcel(),
            category: 'other' as const,
            description: 'Blue pouch\nShoes',
          },
        ],
      }}
    />,
  );
  for (const [label, field] of [
    ['Courier', 'courier'],
    ['Tracking number', 'tracking'],
    ['What it looks like', 'description'],
    ['Note for the store (all parcels)', 'notes'],
  ]) {
    const input = screen.getByLabelText(label!);
    fireEvent(input, 'submitEditing', { nativeEvent: { text: '' } });
    expect(keyboard.nextInput).toHaveBeenLastCalledWith(field);
    expect(input).toHaveProp(
      'submitBehavior',
      field === 'notes' ? 'blurAndSubmit' : 'submit',
    );
  }
  expect(optionalField('What it looks like')).toHaveDisplayValue(
    'Blue pouch\nShoes',
  );
  expect(optionalField('Tracking number')).toHaveProp('autoCorrect', false);
});

it.each([
  '',
  '0',
  '-1',
  '1.234',
  'no',
  '1000000000',
  '99999999999999999999999',
])('addresses invalid COD amount %s to its field', (codAmount) => {
  const parcel = {
    ...emptyParcel(),
    category: 'other' as const,
    isCod: true,
    codAmount,
  };
  expect(parcelErrors(parcel, 'walk_in', 30).codAmount).toBeTruthy();
  expect(validateParcel(parcel, 'walk_in', 30)).toBe(
    parcelErrors(parcel, 'walk_in', 30).codAmount,
  );
});
it('collects COD and schedule errors together and accepts the amount boundary', () => {
  expect(
    parcelErrors(
      { ...emptyParcel(), category: 'other' as const, isCod: true },
      'pre_scheduled',
      30,
    ),
  ).toMatchObject({
    codAmount: expect.any(String),
    expectedFrom: expect.any(String),
    expectedUntil: expect.any(String),
  });
  expect(
    parcelErrors(
      {
        ...emptyParcel(),
        category: 'other' as const,
        isCod: true,
        codAmount: '999999999',
      },
      'walk_in',
      30,
    ),
  ).toEqual({});
  // Whole pesos only, as the server requires: centavos are refused at the field.
  expect(
    parcelErrors(
      {
        ...emptyParcel(),
        category: 'other' as const,
        isCod: true,
        codAmount: '250.50',
      },
      'walk_in',
      30,
    ),
  ).toEqual({ codAmount: 'Enter a whole peso amount, without centavos.' });
});
