import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Alert,
  BackHandler,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { BookingWizard } from '@/features/booking/booking-wizard';
import { BookingStatusScreen } from '@/features/booking/booking-status';
import { ClaimQrScreen } from '@/features/booking/claim-qr';
import { bookingApi, type Quote } from '@/features/booking/booking-api';
import { emptyDraft, emptyParcel } from '@/features/booking/draft';
import {
  clearDrafts,
  readDraft,
  saveDraft,
} from '@/features/booking/draft-memory';
import { mutateOnce } from '@/features/booking/recovery';
import { DecisionSheet } from '@/components/ui/decision-sheet';
import { useDecisionStore } from '@/stores/decision-store';
import { useAlertStore } from '@/stores/alert-store';
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    dismissTo: jest.fn(),
  },
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ user: { id: 1 } }),
}));
jest.mock('@/features/booking/recovery', () => ({
  readOperation: jest.fn().mockResolvedValue(null),
  mutateOnce: jest.fn((_account, _scope, send) => send('same-key')),
  canReplay: () => false,
  inFlight: () => false,
}));
jest.mock('@/features/booking/booking-api', () => ({
  ...jest.requireActual('@/features/booking/booking-api'),
  bookingApi: {
    options: jest.fn(),
    store: jest.fn(),
    quote: jest.fn(),
    create: jest.fn(),
    detail: jest.fn(),
    paymentPage: jest.fn(),
    pay: jest.fn(),
    qr: jest.fn(),
  },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn(() => ({})) }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
// The picked proof is checked by the file on disk, not the picker's report of it.
jest.mock('expo-file-system', () => ({
  File: class {
    size = 100;
    type = 'image/jpeg';
  },
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
const quote = {
  covered_parcel_index: 0,
  combined_service_fee: '25.00',
  line_items: [
    { parcel_index: 0, size_category: 'small', allocated_fee: '25.00' },
  ],
  payment_breakdown: {
    cod: {
      parcels: [
        {
          cod_amount: '0.00',
          cash_cod_amount: '0.00',
          digital_cod_amount: '0.00',
          digital_payment_provider: null,
          cod_conversion_rate: '0.00',
          cod_conversion_fee: '0.00',
          cash_expected_total: '0.00',
          digital_expected_total: '0.00',
        },
      ],
    },
    totals: {
      service_fee: '25.00',
      grand_total: '25.00',
      cod_conversion_fee: '0.00',
    },
  },
  deferred_reimbursement_estimates: [],
  is_available: true,
  unavailable_reasons: [],
} as unknown as Quote;
/** Optional details start folded away; a test that fills one opens the group first. */
function optionalField(label: string) {
  if (!screen.queryByLabelText(label))
    fireEvent.press(
      screen.getByRole('button', { name: 'Courier and tracking' }),
    );
  return screen.getByLabelText(label);
}
function mount(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  return {
    ...render(
      <QueryClientProvider client={client}>
        {element}
        <DecisionSheet />
      </QueryClientProvider>,
    ),
    client,
  };
}
beforeEach(() => {
  useDecisionStore.setState({ decision: null });
  clearDrafts();
  // The notice is app-wide state, so it outlives a render and has to be cleared like a draft.
  useAlertStore.getState().dismiss();
  jest.clearAllMocks();
  jest.mocked(router.canGoBack).mockReturnValue(true);
  // One test drives NetInfo offline; clearAllMocks keeps that implementation, so reset it here.
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  jest.mocked(bookingApi.options).mockResolvedValue({
    terms_version: 'v1',
    terms_text: 'Review charges before payment.',
    scheduled_horizon_days: 30,
    deferred_cod_eligible: true,
  } as never);
  jest.mocked(bookingApi.store).mockResolvedValue({
    id: 1,
    name: 'Live Store',
    address: 'Main Street',
    city: 'Quezon City',
    barangay: 'San Roque',
    payment_methods: ['cash', 'gcash'],
    cod_options: {
      digital_prefunding_enabled: true,
      supported_digital_providers: ['gcash'],
    },
  } as never);
  jest.mocked(bookingApi.quote).mockResolvedValue(quote);
  jest.mocked(bookingApi.create).mockResolvedValue({ id: 42 } as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [],
    meta: { current_page: 1, last_page: 1 },
  } as never);
});
async function reachReview() {
  mount(<BookingWizard storeId={1} />);
  await waitFor(() => expect(screen.getByText('Live Store')).toBeOnTheScreen());
  fireEvent.press(screen.getByRole('radio', { name: 'Walk-In' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with Walk-In' }),
  );
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  fireEvent.changeText(optionalField('What it looks like'), 'Blue parcel');
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
  fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
  await waitFor(() =>
    expect(screen.getByText('Service fee')).toBeOnTheScreen(),
  );
}
it('ends the payment step with its action, not pinned, and saves edits back to review', async () => {
  await reachReview();
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByRole('button', { name: 'Edit how you’ll pay' }));
  expect(screen.getByText(/^Step 4 of 5/)).toBeOnTheScreen();
  const label = 'Save and go back to your parcels';
  expect(
    within(screen.UNSAFE_getByType(ScrollView)).getByRole('button', {
      name: label,
    }),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('radio', { name: 'GCash' }));
  fireEvent.press(screen.getByRole('button', { name: label }));
  expect(
    screen.getByRole('header', { name: 'Check your parcels' }),
  ).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByRole('checkbox')).toBeEnabled());
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(bookingApi.quote).toHaveBeenLastCalledWith(
    1,
    expect.objectContaining({ service_fee_payment_method: 'gcash' }),
  );
  expect(readDraft(1, 1)).toMatchObject({
    method: 'gcash',
    parcels: [{ description: 'Blue parcel' }],
  });
  fireEvent.press(screen.getByRole('button', { name: 'Edit parcel 1' }));
  expect(screen.getByText(/^Step 3 of 5/)).toBeOnTheScreen();
  // Step 3 ends the page with its action instead of pinning it.
  expect(
    within(screen.UNSAFE_getByType(ScrollView)).getByRole('button', {
      name: 'Save and go back to your parcels',
    }),
  ).toBeOnTheScreen();
  expect(optionalField('What it looks like')).toHaveDisplayValue('Blue parcel');
});

it('ends the review with its send action and allows normal back navigation from review', async () => {
  await reachReview();
  expect(screen.getAllByText('Live Store')).toHaveLength(1);
  expect(
    screen.queryByRole('button', { name: 'Edit booking type' }),
  ).toBeNull();
  // Step 5 is read to the end before sending: the action sits after the policy, in the page.
  expect(
    within(screen.UNSAFE_getByType(ScrollView)).getByRole('button', {
      name: 'Confirm booking',
    }),
  ).toBeOnTheScreen();
  expect(
    within(screen.UNSAFE_getByType(ScrollView)).getByRole('checkbox'),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText(/^Step 4 of 5/)).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Review my booking' }),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByText(/^Step 1 of 5/)).toBeOnTheScreen();
  expect(readDraft(1, 1)?.parcels[0]?.description).toBe('Blue parcel');
});

it('requires fresh acknowledgement even when a payment choice is changed back', async () => {
  await reachReview();
  fireEvent.press(screen.getByRole('checkbox'));
  fireEvent.press(screen.getByRole('button', { name: 'Edit how you’ll pay' }));
  fireEvent.press(screen.getByRole('radio', { name: 'GCash' }));
  fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Save and go back to your parcels' }),
  );
  await waitFor(() => expect(screen.getByRole('checkbox')).toBeEnabled());
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(
    screen.getByRole('button', { name: 'Confirm booking' }),
  ).toBeDisabled();
});

it('adds a parcel, returns to review, and refreshes only after confirmed removal', async () => {
  {
    await reachReview();
    fireEvent.press(screen.getByRole('checkbox'));
    fireEvent.press(
      screen.getByRole('button', { name: /^Add another parcel/ }),
    );
    expect(screen.getByText(/Parcel 2 of 2$/)).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
    fireEvent.changeText(optionalField('What it looks like'), 'Second parcel');
    fireEvent.press(
      screen.getByRole('button', { name: 'Save and go back to your parcels' }),
    );
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeEnabled());
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByRole('header', { name: /^Parcel 2/ })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('checkbox'));
    const quoted = jest.mocked(bookingApi.quote).mock.calls.length;
    fireEvent.press(screen.getByRole('button', { name: 'Remove parcel 1' }));
    // The sheet names the parcel it would remove, and keeping it is its own explicit choice.
    expect(screen.getByText('Remove parcel 1?')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Keep it' }));
    expect(readDraft(1, 1)?.parcels).toHaveLength(2);
    expect(bookingApi.quote).toHaveBeenCalledTimes(quoted);
    expect(screen.getByRole('checkbox')).toBeChecked();
    fireEvent.press(screen.getByRole('button', { name: 'Remove parcel 1' }));
    // The sheet's confirm carries the same name as the row's button; it is the last one drawn.
    fireEvent.press(
      screen.getAllByRole('button', { name: 'Remove parcel 1' }).at(-1)!,
    );
    await waitFor(() =>
      expect(bookingApi.quote).toHaveBeenCalledTimes(quoted + 1),
    );
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(readDraft(1, 1)?.parcels).toEqual([
      expect.objectContaining({ description: 'Second parcel' }),
    ]);
    expect(
      screen.queryByRole('button', { name: 'Remove parcel 1' }),
    ).toBeNull();
  }
});

it.each(['loading', 'error', 'unavailable'])(
  'blocks acknowledgement and submission while the quote is %s, then recovers',
  async (state) => {
    await reachReview();
    let finish!: (value: Quote) => void;
    jest.mocked(bookingApi.quote).mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          finish = resolve;
          if (state === 'error')
            reject(new Error('Price service unavailable.'));
          if (state === 'unavailable')
            resolve({
              ...quote,
              is_available: false as unknown as Quote['is_available'],
              unavailable_reasons: ['an_unknown_reason'],
            });
        }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Edit how you’ll pay' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Save and go back to your parcels' }),
    );
    if (state === 'loading') await screen.findByText('Updating prices…');
    if (state === 'error')
      await screen.findByText('We couldn’t price this booking');
    if (state === 'unavailable')
      await screen.findByText('The store can’t take this booking as it is.');
    expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Confirm booking' }),
    ).toBeDisabled();
    fireEvent.press(screen.getByRole('button', { name: 'Confirm booking' }));
    expect(bookingApi.create).not.toHaveBeenCalled();
    if (state === 'loading') await act(async () => finish(quote));
    else if (state === 'error')
      fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    else {
      fireEvent.press(
        screen.getByRole('button', { name: 'Edit how you’ll pay' }),
      );
      fireEvent.press(
        screen.getByRole('button', {
          name: 'Save and go back to your parcels',
        }),
      );
    }
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeEnabled());
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  },
);
it('keeps Step 3 actionable, explains invalid COD inline and advances after correction', async () => {
  mount(<BookingWizard storeId={1} />);
  await waitFor(() => expect(screen.getByText('Live Store')).toBeOnTheScreen());
  fireEvent.press(screen.getByRole('radio', { name: 'Walk-In' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with Walk-In' }),
  );
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  fireEvent.press(screen.getByRole('radio', { name: 'Cash on delivery' }));
  const next = screen.getByRole('button', {
    name: 'Continue to how you’ll pay',
  });
  expect(next).toBeEnabled();
  fireEvent.press(next);
  expect(screen.getByRole('header', { name: 'Parcel 1' })).toBeOnTheScreen();
  expect(screen.getByLabelText('COD amount the courier collects')).toHaveProp(
    'accessibilityHint',
    'Enter the COD amount.',
  );
  // The field says what is wrong; the strip above the button counts what is missing and offers
  // the way there, so the person pressing the footer sees it where they pressed.
  expect(screen.getAllByText('Enter the COD amount.')).toHaveLength(1);
  expect(screen.getByText('Parcel 1: 1 answer missing')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Show me' })).toBeOnTheScreen();
  fireEvent.changeText(optionalField('Courier'), 'J&T');
  expect(screen.getByText('Enter the COD amount.')).toBeOnTheScreen();
  fireEvent.changeText(
    screen.getByLabelText('COD amount the courier collects'),
    '250',
  );
  fireEvent.press(next);
  expect(
    screen.getByRole('header', { name: 'How will you pay?' }),
  ).toBeOnTheScreen();
  expect(readDraft(1, 1)?.parcels[0]).toMatchObject({
    courier: 'J&T',
    codAmount: '250',
  });
});
it('preserves parcel edits and requires renewed policy acknowledgment before a single submission', async () => {
  await reachReview();
  const label = 'I’ve checked the charges and agree to the booking policy';
  expect(
    screen.getByRole('button', { name: 'Confirm booking' }),
  ).toBeDisabled();
  fireEvent.press(screen.getByRole('checkbox', { name: label }));
  fireEvent.press(screen.getByRole('button', { name: 'Edit parcel 1' }));
  expect(screen.getByDisplayValue('Blue parcel')).toBeOnTheScreen();
  fireEvent.changeText(optionalField('What it looks like'), 'Updated parcel');
  fireEvent.press(
    screen.getByRole('button', { name: 'Save and go back to your parcels' }),
  );
  await waitFor(() =>
    expect(screen.getByRole('checkbox', { name: label })).not.toBeChecked(),
  );
  await waitFor(() =>
    expect(screen.getByRole('checkbox', { name: label })).toBeEnabled(),
  );
  fireEvent.press(screen.getByRole('checkbox', { name: label }));
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Confirm booking' }),
    ).toBeEnabled(),
  );
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Confirm booking' })),
  );
  expect(bookingApi.create).toHaveBeenCalledTimes(1);
  expect(bookingApi.create).toHaveBeenCalledWith(
    expect.objectContaining({
      booking_type: 'walk_in',
      parcels: [
        expect.objectContaining({
          description: 'Updated parcel',
          is_cod: false,
        }),
      ],
    }),
    'same-key',
  );
  // `submitted` opens the confirmation screen; only a fresh submit carries it.
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/shopper/bookings/[id]',
    params: { id: 42, submitted: '1' },
  });
  expect(mutateOnce).toHaveBeenCalledTimes(1);
});
it.each(['success', 'failure'])(
  'keeps the booking native parent stable while submitting and after %s',
  async (outcome) => {
    await reachReview();
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'I’ve checked the charges and agree to the booking policy',
      }),
    );
    const nativeParent = () =>
      screen
        .UNSAFE_getAllByType(View)
        .find(
          (view) => typeof view.props.accessibilityState?.busy === 'boolean',
        );
    const parent = nativeParent();
    expect(parent).toBeDefined();
    expect(parent?.props.collapsable).toBe(false);
    expect(parent?.props.pointerEvents).toBe('auto');

    let complete!: () => void;
    jest.mocked(bookingApi.create).mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          complete = () => {
            if (outcome === 'success') resolve({ id: 42 } as never);
            else reject(new Error('Booking could not be submitted.'));
          };
        }),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(bookingApi.create).toHaveBeenCalledTimes(1));
    expect(nativeParent()).toBe(parent);
    expect(parent?.props.collapsable).toBe(false);
    expect(parent?.props.pointerEvents).toBe('none');
    const button = screen.getByRole('button', {
      name: 'Sending to the store…, in progress',
    });
    expect(button).toBeDisabled();
    fireEvent.press(button);
    expect(bookingApi.create).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();

    await act(async () => complete());
    expect(nativeParent()).toBe(parent);
    expect(parent?.props.collapsable).toBe(false);
    expect(parent?.props.pointerEvents).toBe('auto');
    if (outcome === 'success') {
      expect(router.replace).toHaveBeenCalledTimes(1);
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/shopper/bookings/[id]',
        params: { id: 42, submitted: '1' },
      });
    } else {
      expect(router.replace).not.toHaveBeenCalled();
      expect(
        screen.getByText('Booking could not be submitted.'),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole('button', { name: 'Confirm booking' }),
      ).toBeEnabled();
    }
  },
);
it('refreshes a changed quote before submission and keeps the request unsent', async () => {
  await reachReview();
  fireEvent.press(
    screen.getByRole('checkbox', {
      name: 'I’ve checked the charges and agree to the booking policy',
    }),
  );
  jest.mocked(bookingApi.quote).mockResolvedValue({
    ...quote,
    payment_breakdown: {
      ...quote.payment_breakdown,
      totals: { ...quote.payment_breakdown.totals, grand_total: '30.00' },
    },
  });
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Confirm booking' })),
  );
  expect(bookingApi.create).not.toHaveBeenCalled();
  expect(
    screen.getByText('The prices changed while you were here'),
  ).toBeOnTheScreen();
});
it.each(['walk_in', 'on_demand', 'pre_scheduled'])(
  'renders a pending %s booking without text outside Text components',
  async (bookingType) => {
    jest.mocked(bookingApi.detail).mockResolvedValue({
      id: 7,
      store_id: 1,
      store: { name: 'Live Store' },
      status: 'pending',
      booking_type: bookingType,
      allowed_actions: ['cancel'],
      payment_obligations: [],
      parcels: [],
    } as never);
    mount(<BookingStatusScreen id={7} />);
    const refresh = screen.queryByRole('button', {
      name: /^Refresh( booking)?$/,
    });
    if (refresh) fireEvent.press(refresh);
    await screen.findByRole('header', {
      name:
        bookingType === 'walk_in'
          ? 'Your booking QR is ready'
          : 'Sent to Live Store',
    });
    // The line carries the stages; the current one is the store accepting.
    expect(
      screen.getByLabelText('Booking progress: Accepted'),
    ).toBeOnTheScreen();

    type RenderNode = string | { type: string; children?: RenderNode[] | null };
    function validateText(node: RenderNode | RenderNode[] | null): void {
      if (!node || typeof node === 'string') return;
      if (Array.isArray(node)) return node.forEach(validateText);
      if (node.type !== 'Text') {
        expect(
          node.children?.filter((child) => typeof child === 'string') ?? [],
        ).toEqual([]);
      }
      node.children?.forEach(validateText);
    }
    validateText(screen.toJSON());
    expect(
      screen.queryByRole('button', { name: 'Open full-size QR' }) !== null,
    ).toBe(bookingType === 'walk_in');
    // Nothing is decided yet, so nothing is celebrated: the parcels are pinned at the store.
    expect(
      screen.queryByText('Pinned at the store, not accepted yet') !== null,
    ).toBe(bookingType !== 'walk_in');
  },
);
// The device crash: a walk-in sent from the wizard lands here fresh, with its banderitas. The
// reopened path never drew them, so this is the one the suite was missing.
it('draws a freshly sent walk-in with its QR ticket and banderitas', async () => {
  jest.mocked(bookingApi.detail).mockResolvedValue({
    id: 7,
    store_id: 1,
    store: { name: 'Live Store', address: '1 Mabini St.' },
    status: 'pending',
    booking_type: 'walk_in',
    allowed_actions: ['cancel'],
    payment_obligations: [],
    parcels: [],
  } as never);
  mount(<BookingStatusScreen id={7} submitted />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  expect(
    await screen.findByRole('header', { name: 'Your booking QR is ready' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Open full-size QR' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Choose another store' }),
  ).toBeOnTheScreen();
});
it('leaves the confirmation as soon as the server moves the booking past pending', async () => {
  const pending = {
    id: 7,
    store_id: 1,
    store: { name: 'Live Store', address: '1 Mabini St.' },
    status: 'pending',
    // Not walk-in: this test needs the confirmation's own route to booking status, and a walk-in
    // confirmation leads to the booking QR instead.
    booking_type: 'on_demand',
    allowed_actions: ['cancel'],
    payment_obligations: [],
    parcels: [],
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(pending as never);
  jest.mocked(bookingApi.qr).mockRejectedValue(new Error('not found'));
  mount(<BookingStatusScreen id={7} submitted />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await screen.findByRole('header', { name: 'Sent to Live Store' });

  // The store accepts while the shopper is still looking at the confirmation.
  jest.mocked(bookingApi.detail).mockResolvedValue({
    ...pending,
    status: 'payment_required',
    service_fee: '25.00',
    payment_due_at: new Date(Date.now() + 1800000).toISOString(),
    payment_breakdown: {
      totals: { grand_total: '25.00', cod_conversion_fee: '0.00' },
    },
    submitted_pricing_snapshot: null,
  } as never);
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Refresh' })),
  );
  await waitFor(() =>
    expect(screen.getByLabelText('Booking progress: Paid')).toBeOnTheScreen(),
  );
  expect(
    screen.queryByRole('header', { name: 'Sent to Live Store' }),
  ).toBeNull();
});

it('reopens a pending request from the list on its waiting page, with a way to its details', async () => {
  jest.mocked(bookingApi.detail).mockResolvedValue({
    id: 7,
    store_id: 1,
    store: { name: 'Live Store', address: '1 Mabini St.' },
    status: 'pending',
    booking_type: 'pre_scheduled',
    allowed_actions: ['cancel'],
    payment_obligations: [],
    parcels: [],
  } as never);
  mount(<BookingStatusScreen id={7} initialView="waiting" />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  expect(
    await screen.findByRole('header', { name: 'Sent to Live Store' }),
  ).toBeOnTheScreen();
  // Not the wizard's exit: the list is where the shopper came from, and the record is here.
  expect(
    screen.queryByRole('button', { name: 'Choose another store' }),
  ).toBeNull();
  // The board's reopened page ends with Cancel only; the sign's back arrow returns to the list.
  expect(
    screen.queryByRole('button', { name: 'Back to my bookings' }),
  ).toBeNull();
  expect(screen.getByRole('button', { name: 'Back' })).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Cancel request' }),
  ).toBeOnTheScreen();
});

async function openBookingQr() {
  jest.mocked(bookingApi.detail).mockResolvedValue({
    id: 7,
    store_id: 1,
    store: { name: 'Live Store' },
    status: 'pending',
    booking_type: 'walk_in',
    allowed_actions: ['cancel'],
    payment_obligations: [],
    parcels: [],
  } as never);
  mount(<BookingStatusScreen id={7} />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await screen.findByRole('button', { name: 'Open full-size QR' });
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Open full-size QR' })),
  );
  await screen.findByRole('header', { name: 'Booking QR' });
}

// useLiveScreen keeps queries idle in this renderer, as elsewhere in this file; Refresh QR is the
// screen's own affordance for forcing the authoritative lookup.
async function refreshQr() {
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Refresh QR' })),
  );
}

it('shows a loading ticket before the server issues a credential', async () => {
  jest.mocked(bookingApi.qr).mockReturnValue(new Promise(() => {}) as never);
  await openBookingQr();
  expect(screen.getByLabelText('Loading your booking QR')).toBeOnTheScreen();
  expect(screen.queryByText('Expires')).toBeNull();
});

it('counts down a live booking QR from the expiry the server issued', async () => {
  jest.mocked(bookingApi.qr).mockResolvedValue({
    booking_qr: 'abotsari_booking:v1:token',
    expires_at: new Date(Date.now() + 7200000).toISOString(),
  } as never);
  await openBookingQr();
  await refreshQr();
  await waitFor(() =>
    expect(
      screen.getByLabelText(
        'Booking request QR code for the store owner to scan',
      ),
    ).toBeOnTheScreen(),
  );
  expect(screen.getByText(/^Valid for 1h \d+m, until /)).toBeOnTheScreen();
  expect(screen.getByText('Expires')).toBeOnTheScreen();
});

it('withholds an expired QR and offers an authoritative refresh', async () => {
  jest.mocked(bookingApi.qr).mockResolvedValue({
    booking_qr: 'abotsari_booking:v1:token',
    expires_at: new Date(Date.now() - 1000).toISOString(),
  } as never);
  await openBookingQr();
  await refreshQr();
  await waitFor(() => expect(screen.getByText('Expired')).toBeOnTheScreen());
  expect(
    screen.queryByLabelText(
      'Booking request QR code for the store owner to scan',
    ),
  ).toBeNull();
  expect(screen.getByRole('button', { name: 'Refresh QR' })).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Back to booking' }),
  ).toBeOnTheScreen();
  // A Walk-In QR is not issued again; the page says so rather than promising a new one.
  expect(screen.getByText('This QR expired')).toBeOnTheScreen();
});

it('never calls a missing QR consumed without saying the result is unknown', async () => {
  jest.mocked(bookingApi.qr).mockRejectedValue(new Error('not found'));
  await openBookingQr();
  await refreshQr();
  await waitFor(() =>
    expect(
      screen.getByText(/isn’t available, or it was already used/),
    ).toBeOnTheScreen(),
  );
  expect(screen.queryByText('Expires')).toBeNull();
});

it('opens straight into the booking QR from the list and returns to the list on Back', async () => {
  jest.mocked(bookingApi.qr).mockRejectedValue(new Error('not found'));
  jest.mocked(bookingApi.detail).mockResolvedValue({
    id: 7,
    store_id: 1,
    store: { name: 'Live Store' },
    status: 'pending',
    booking_type: 'walk_in',
    allowed_actions: ['cancel'],
    payment_obligations: [],
    parcels: [],
  } as never);
  mount(<BookingStatusScreen id={7} initialView="qr" />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await screen.findByRole('header', { name: 'Booking QR' });
  fireEvent.press(screen.getAllByRole('button', { name: 'Back' })[0]!);
  // Back leaves the route for the list it came from, rather than showing a status page first.
  expect(router.back).toHaveBeenCalled();
});

it('renders server payment verification and activates only after the next server response', async () => {
  const booking = {
    id: 7,
    store_id: 1,
    store: { name: 'Live Store' },
    status: 'payment_required',
    booking_type: 'on_demand',
    service_fee: '25.00',
    payment_due_at: new Date(Date.now() + 1800000).toISOString(),
    payment_review_paused_at: new Date().toISOString(),
    allowed_actions: ['cancel'],
    payment_obligations: [],
    parcels: [],
    payment_breakdown: {
      totals: { grand_total: '25.00', cod_conversion_fee: '0.00' },
    },
    submitted_pricing_snapshot: null,
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [
      {
        id: 1,
        status: 'submitted',
        payment_method: 'gcash',
        submitted_amount: '25.00',
        variance_classification: 'exact',
      },
    ],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={7} />);
  // Native app focus is supplied by AppState in a mounted device; explicitly refresh for this renderer.
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await waitFor(() =>
    expect(screen.getByLabelText('Booking progress: Paid')).toBeOnTheScreen(),
  );
  expect(screen.queryByTestId('active-booking')).toBeNull();
  jest.mocked(bookingApi.detail).mockResolvedValue({
    ...booking,
    status: 'active',
    activated_at: new Date().toISOString(),
    allowed_actions: [],
  } as never);
  fireEvent.press(screen.getByRole('button', { name: 'Refresh status' }));
  await waitFor(() =>
    expect(screen.getByTestId('active-booking')).toBeOnTheScreen(),
  );
});

it('builds the active page out of server fields and leaves unreached steps unfilled', async () => {
  const booking = {
    id: 11,
    store_id: 1,
    store: {
      name: "Mang Jo's Sari-Sari Store",
      address: '45 15th Avenue',
      barangay: 'Quezon City',
      city: 'Quezon City',
    },
    status: 'active',
    booking_type: 'walk_in',
    service_fee: '25.00',
    created_at: '2026-09-18T01:10:00.000Z',
    accepted_at: '2026-09-18T02:00:00.000Z',
    activated_at: '2026-09-19T08:42:00.000Z',
    notes: 'Hellow po',
    allowed_actions: [],
    payment_obligations: [],
    // One parcel handed over, none claimed: the second node has been reached, the third has not.
    parcel_summary: {
      total: 1,
      pending: 0,
      received: 1,
      claimed: 0,
      expired: 0,
    },
    parcels: [
      {
        id: 3,
        position: 1,
        size_category: 'small',
        description: 'From the house',
        courier_name: 'J&T',
        tracking_number: '837373',
        content_category: 'documents',
        expected_from: '2026-09-26',
        expected_until: '2026-09-29',
        is_cod: false,
        allocated_fee: '25.00',
        is_base_fee: true,
        status: 'received',
        received_at: '2026-09-19T09:15:00.000Z',
        claimed_at: null,
      },
    ],
    payment_breakdown: {
      totals: { grand_total: '25.00', cod_conversion_fee: '0.00' },
    },
    submitted_pricing_snapshot: null,
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [
      {
        id: 4,
        purpose: 'service_fee',
        status: 'confirmed',
        payment_method: 'gcash',
        submitted_amount: '25.00',
        external_reference: null,
        proof_available: false,
        variance_classification: 'exact',
      },
    ],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={11} />);
  // Native app focus is supplied by AppState in a mounted device; explicitly refresh for this
  // renderer, once for the booking and again for the payment page it gates.
  fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
  await waitFor(() =>
    expect(screen.getByTestId('active-booking')).toBeOnTheScreen(),
  );
  // The active page refreshes by pulling it down: there is no Refresh status button.
  expect(screen.queryByRole('button', { name: 'Refresh status' })).toBeNull();
  await act(async () =>
    screen.UNSAFE_getByType(RefreshControl).props.onRefresh(),
  );
  await waitFor(() =>
    expect(screen.getByText('GCash · ₱25.00')).toBeOnTheScreen(),
  );

  // The store, its address and the state of the booking itself.
  expect(screen.getByText("Mang Jo's Sari-Sari Store")).toBeOnTheScreen();
  expect(screen.getByText('45 15th Avenue, Quezon City')).toBeOnTheScreen();
  expect(screen.getByText('Your booking is active.')).toBeOnTheScreen();

  // Every milestone the server timestamped, with its date. The parcel holds one row at the
  // furthest point it has reached, so an unclaimed parcel does not also occupy a second row
  // that a filled node would later have to be squared with.
  // The rail sits inside the hero card, not in a bar pinned above the page.
  expect(screen.queryByLabelText(/^Booking progress/)).toBeNull();
  expect(screen.getByText('Request sent')).toBeOnTheScreen();
  expect(screen.getByText('Store accepted')).toBeOnTheScreen();
  expect(screen.getByText('Parcel received')).toBeOnTheScreen();
  expect(screen.queryByText('Parcel claimed')).toBeNull();
  // Where the booking is still going, with no timestamp to fill it in.
  expect(screen.getByText('Booking completed')).toBeOnTheScreen();
  expect(screen.getByText('Not yet')).toBeOnTheScreen();
  expect(screen.getAllByText(/Sep 19, 2026/).length).toBeGreaterThan(0);
  // Nothing invites the shopper to a photo the server has not said exists.
  expect(screen.queryByText('View photo')).toBeNull();

  // Charges and the shopper's own note.
  expect(screen.getByText('Required before activation')).toBeOnTheScreen();
  expect(screen.getAllByText('₱25.00').length).toBeGreaterThan(0);
  expect(screen.getByText('“Hellow po”')).toBeOnTheScreen();

  // The parcel, as its tag: number, custody state through its label map, courier and tracking,
  // then the waybill one tap under it.
  expect(screen.getByText('Parcel 1')).toBeOnTheScreen();
  expect(screen.getByText('Held by the store')).toBeOnTheScreen();
  expect(screen.queryByText('received')).toBeNull();
  expect(screen.getByText('837373')).toBeOnTheScreen();
  expect(screen.queryByText('Parcel description')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Parcel details' }));

  // Every value the record carries is there once it is open, grouped as a waybill, the size
  // through its label map rather than the raw enum.
  expect(screen.getAllByText('Small').length).toBeGreaterThan(0);
  expect(screen.queryByText('small')).toBeNull();
  expect(screen.getByText('Parcel description')).toBeOnTheScreen();
  expect(screen.getByText('From the house')).toBeOnTheScreen();
  expect(screen.getAllByText('J&T').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Prepaid').length).toBeGreaterThan(0);
  // A booking accepted under the retired base-fee model still reads as that parcel's own fee.
  expect(screen.getByText('Parcel fee')).toBeOnTheScreen();
  expect(screen.queryByText('Base fee')).toBeNull();
  // One held parcel: the pinned action claims it.
  expect(
    screen.getByRole('button', { name: 'Claim parcel 1' }),
  ).toBeOnTheScreen();

  // Evidence reads as language, never as the backend's own enum.
  expect(screen.getByText('Paid')).toBeOnTheScreen();
  expect(screen.queryByText('confirmed')).toBeNull();
  expect(screen.getByText('No reference')).toBeOnTheScreen();
});
it('says the payment screen is stale rather than letting it look live while offline', async () => {
  // NetInfo is mocked to a no-op listener by default, so drive it explicitly here.
  jest
    .mocked(NetInfo.addEventListener)
    .mockImplementation((listener: (state: never) => void) => {
      listener({ isConnected: false, isInternetReachable: false } as never);
      return jest.fn();
    });
  const booking = {
    id: 9,
    store_id: 1,
    store: { name: 'Live Store', city: 'Cebu City' },
    status: 'payment_required',
    booking_type: 'pre_scheduled',
    service_fee: '25.00',
    payment_due_at: new Date(Date.now() + 1800000).toISOString(),
    allowed_actions: ['submit_payment', 'cancel'],
    payment_obligations: [
      {
        id: 41,
        type: 'service_fee',
        direction: 'inbound',
        due_stage: 'activation',
        payment_method: 'gcash',
        outstanding_amount: '25.00',
        amount: '25.00',
        allocated_amount: '0.00',
        currency: 'PHP',
        is_satisfied: false,
      },
    ],
    payment_receiver_instructions: [
      {
        provider: 'gcash',
        account_identifier: '09171234567',
        masked_identifier: '0917 ••• 4567',
        payment_instructions: null,
        has_private_qr: false,
      },
    ],
    parcels: [],
    parcel_summary: { total: 0 },
    payment_breakdown: { totals: { grand_total: '25.00' } },
    submitted_pricing_snapshot: null,
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={9} />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await waitFor(() =>
    expect(screen.getByText(/^Offline, as of /)).toBeOnTheScreen(),
  );
  // The amount still shows, because hiding it would be worse, but it is labelled as not live,
  // and the account cannot be copied or revealed until the page is current again.
  expect(screen.getByText('₱25.00')).toBeOnTheScreen();
  expect(screen.getByText(/Reconnect before you send money/)).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Copy account number' }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Show the full account number' }),
  ).toBeDisabled();
});

it('shows a cash walk-in what it owes at the counter, not a GCash transfer', async () => {
  // Laravel creates one cash service_fee and one cash cod_principal for a fully-cash COD walk-in,
  // writes no receiver snapshot, and grants the shopper `cancel` alone. The screen used to fall
  // back to a hardcoded 'gcash' provider, price the booking as "Amount unavailable", expand
  // "See breakdown" into nothing and offer an account the booking never owed.
  const booking = {
    id: 21,
    store_id: 1,
    store: { name: 'Aling Nena Store', city: 'Cebu City' },
    status: 'payment_required',
    booking_type: 'walk_in',
    service_fee: '30.00',
    payment_status: 'cash_due',
    payment_due_at: new Date(Date.now() + 1800000).toISOString(),
    allowed_actions: ['cancel'],
    payment_obligations: [
      {
        id: 61,
        type: 'service_fee',
        direction: 'inbound',
        due_stage: 'activation',
        payment_method: 'cash',
        outstanding_amount: '30.00',
        amount: '30.00',
        allocated_amount: '0.00',
        currency: 'PHP',
        is_satisfied: false,
      },
      {
        id: 62,
        parcel_id: 1,
        type: 'cod_principal',
        direction: 'inbound',
        due_stage: 'activation',
        payment_method: 'cash',
        outstanding_amount: '1000.00',
        amount: '1000.00',
        allocated_amount: '0.00',
        currency: 'PHP',
        is_satisfied: false,
      },
    ],
    // Exactly what snapshotReceivers() writes when nothing digital is owed.
    payment_receiver_instructions: [],
    parcels: [{ id: 1, position: 1, status: 'pending' }],
    parcel_summary: { total: 1 },
    payment_breakdown: { totals: { grand_total: '1030.00' } },
    submitted_pricing_snapshot: null,
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={21} />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);

  await waitFor(() =>
    expect(screen.getByText('Pay in cash')).toBeOnTheScreen(),
  );
  // The real total, not the digital subtotal that does not exist.
  expect(screen.getByText('₱1,030.00')).toBeOnTheScreen();
  expect(screen.queryByText('Amount unavailable')).toBeNull();
  expect(screen.getByText('at the counter')).toBeOnTheScreen();
  expect(
    screen.getByText('Hand ₱1,030.00 in cash to the store owner'),
  ).toBeOnTheScreen();
  expect(screen.getByText('No receipt to send')).toBeOnTheScreen();

  // Nothing digital may appear: no wallet, no receiving account, no receipt step.
  expect(screen.queryByText(/GCash/)).toBeNull();
  expect(screen.queryByText(/Pay to this/)).toBeNull();
  expect(screen.queryByRole('button', { name: /add receipt/i })).toBeNull();
  expect(screen.queryByText('Store checks')).toBeNull();

  // And the breakdown resolves to the two obligations the server actually created.
  fireEvent.press(
    screen.getByRole('button', {
      name: /^Booking 21 · 1 parcel\. Show what the amount is made of/,
    }),
  );
  expect(screen.getByText('Service fee')).toBeOnTheScreen();
  expect(screen.getByText('COD amount')).toBeOnTheScreen();
  expect(screen.getByText('Total to pay in cash')).toBeOnTheScreen();
});

/** A walk-in whose service fee is owed to GCash and whose COD is prefunded through Maya. */
const splitWalletBooking = {
  id: 31,
  store_id: 1,
  store: { name: 'Split Wallet Store' },
  status: 'payment_required',
  booking_type: 'walk_in',
  service_fee: '30.00',
  payment_due_at: new Date(Date.now() + 1800000).toISOString(),
  payment_review_paused_at: null,
  allowed_actions: ['submit_payment', 'cancel'],
  payment_obligations: [
    {
      id: 71,
      type: 'service_fee',
      direction: 'inbound',
      due_stage: 'activation',
      payment_method: 'gcash',
      outstanding_amount: '30.00',
    },
    {
      id: 72,
      parcel_id: 1,
      type: 'cod_principal',
      direction: 'inbound',
      due_stage: 'activation',
      payment_method: 'maya',
      outstanding_amount: '1000.00',
    },
  ],
  payment_receiver_instructions: [
    {
      provider: 'gcash',
      account_identifier: '09171234567',
      has_private_qr: false,
    },
    {
      provider: 'maya',
      account_identifier: '09181234567',
      has_private_qr: false,
    },
  ],
  parcels: [{ id: 1, position: 1, status: 'pending' }],
  parcel_summary: { total: 1 },
  payment_breakdown: { totals: { grand_total: '1030.00' } },
};
const splitReceipt = (
  id: number,
  method: 'gcash' | 'maya',
  amount: string,
) => ({
  id,
  booking_id: 31,
  purpose: 'booking_payment',
  payment_method: method,
  amount,
  submitted_amount: amount,
  expected_amount: amount,
  variance_amount: '0.00',
  currency: 'PHP',
  external_reference: `${method.toUpperCase()}-REF`,
  proof_available: true,
  status: 'submitted',
  rejection_reason: null,
  submitted_at: new Date().toISOString(),
});

/** This renderer has no app focus, so the payment list only loads on an explicit status refresh. */
async function loadSplitPayments() {
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Refresh status' }),
    ).toBeOnTheScreen(),
  );
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Refresh status' })),
  );
}

it('keeps the unpaid Maya balance payable after only the GCash receipt is sent', async () => {
  jest.mocked(bookingApi.detail).mockResolvedValue(splitWalletBooking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [splitReceipt(81, 'gcash', '30.00')],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={31} />);
  await loadSplitPayments();

  // Lands on the wallet still owed, not on the one already in review.
  await waitFor(() =>
    expect(
      screen.getByRole('radio', { name: 'Pay with Maya. Not paid yet.' }),
    ).toBeSelected(),
  );
  expect(
    screen.getByRole('radio', { name: 'Pay with GCash. Receipt sent.' }),
  ).toBeOnTheScreen();
  // One receipt in review is not the whole payment being with the store.
  expect(
    screen.queryByRole('header', { name: 'The store is checking' }),
  ).toBeNull();
  expect(
    screen.getByText('Your Maya transfer is still owed'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      /The store has your GCash receipt\..*until you send ₱1,000\.00 by Maya too/,
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'I’ve sent it · add receipt' }),
  ).toBeEnabled();

  // Rereading the sent wallet shows its receipt and points back at the balance still owed.
  fireEvent.press(
    screen.getByRole('radio', { name: 'Pay with GCash. Receipt sent.' }),
  );
  expect(screen.getByText('GCASH-REF')).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', { name: 'I’ve sent it · add receipt' }),
  ).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Pay Maya balance' }));
  expect(
    screen.getByRole('radio', { name: 'Pay with Maya. Not paid yet.' }),
  ).toBeSelected();
});

it('waits on the store only once both wallet receipts are in review', async () => {
  // Its own booking id: the query cache is keyed by id and outlives a single test.
  jest.mocked(bookingApi.detail).mockResolvedValue({
    ...splitWalletBooking,
    id: 32,
    payment_review_paused_at: new Date().toISOString(),
  } as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [
      splitReceipt(81, 'gcash', '30.00'),
      splitReceipt(82, 'maya', '1000.00'),
    ],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={32} />);
  await loadSplitPayments();

  await waitFor(() =>
    expect(
      screen.getByRole('header', { name: 'The store is checking' }),
    ).toBeOnTheScreen(),
  );
  expect(screen.getByText('GCASH-REF')).toBeOnTheScreen();
  expect(screen.getByText('MAYA-REF')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getAllByLabelText('For verification')).toHaveLength(2);
  expect(
    screen.queryByRole('button', { name: 'I’ve sent it · add receipt' }),
  ).toBeNull();
});

it('preserves reference and selected proof when Android Back closes the receipt form', async () => {
  const listeners: (() => boolean | null | undefined)[] = [];
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, listener) => {
      listeners.push(() => listener({} as never));
      return { remove: jest.fn() };
    });
  const booking = {
    id: 8,
    store_id: 1,
    store: { name: 'Live Store' },
    status: 'payment_required',
    booking_type: 'on_demand',
    service_fee: '25.00',
    allowed_actions: ['submit_payment'],
    parcels: [],
    payment_obligations: [
      {
        id: 3,
        type: 'service_fee',
        direction: 'inbound',
        due_stage: 'activation',
        payment_method: 'gcash',
        outstanding_amount: '25.00',
      },
    ],
    payment_breakdown: {
      totals: { grand_total: '25.00', cod_conversion_fee: '0.00' },
    },
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [
      {
        uri: 'file:///proof.jpg',
        mimeType: 'image/jpeg',
        fileName: 'proof.jpg',
        fileSize: 100,
      },
    ],
  } as never);
  mount(<BookingStatusScreen id={8} />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'I’ve sent it · add receipt' }),
    ).toBeOnTheScreen(),
  );
  fireEvent.press(
    screen.getByRole('button', { name: 'I’ve sent it · add receipt' }),
  );
  fireEvent.changeText(
    screen.getByLabelText('Reference number'),
    'receipt-123',
  );
  await act(async () =>
    fireEvent.press(
      screen.getByRole('button', {
        name: 'Add a receipt screenshot from your camera or gallery',
      }),
    ),
  );
  expect(screen.getByLabelText('Selected payment proof')).toBeOnTheScreen();
  act(() => {
    expect(listeners.at(-1)!()).toBe(true);
  });
  fireEvent.press(
    screen.getByRole('button', { name: 'I’ve sent it · add receipt' }),
  );
  expect(screen.getByDisplayValue('receipt-123')).toBeOnTheScreen();
  expect(screen.getByLabelText('Selected payment proof')).toBeOnTheScreen();
  jest.mocked(bookingApi.pay).mockRejectedValue(new Error('Upload failed'));
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Send for checking' })),
  );
  expect(screen.getByText('Upload failed')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('receipt-123')).toBeOnTheScreen();
  expect(screen.getByLabelText('Selected payment proof')).toBeOnTheScreen();
  jest.mocked(BackHandler.addEventListener).mockRestore();
});

it.each(['walk_in', 'pre_scheduled', 'on_demand'] as const)(
  'reduces five %s parcels immediately while preserving retained input',
  async (type) => {
    saveDraft(1, 1, {
      ...emptyDraft(),
      type,
      parcels: Array.from({ length: 5 }, (_, i) => ({
        ...emptyParcel(),
        category: 'other' as const,
        description: `Parcel content ${i + 1}`,
      })),
    });
    mount(<BookingWizard storeId={1} />);
    await waitFor(() =>
      expect(screen.getByText('Live Store')).toBeOnTheScreen(),
    );
    fireEvent.press(
      screen.getByRole('button', {
        name: `Continue with ${
          type === 'walk_in'
            ? 'Walk-In'
            : type === 'pre_scheduled'
              ? 'Pre-Scheduled'
              : 'On-Demand'
        }`,
      }),
    );
    expect(
      screen.getByRole('button', { name: 'Add one parcel' }),
    ).toBeDisabled();
    fireEvent.press(screen.getByRole('button', { name: 'Remove one parcel' }));
    expect(readDraft(1, 1)?.parcels).toHaveLength(4);
    expect(useDecisionStore.getState().decision).toBeNull();
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue with 4 parcels' }),
    );
    expect(screen.getByText(/Parcel 1 of 4$/)).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Parcel content 1')).toBeOnTheScreen();
  },
);
it.each([
  [
    'locks the fee to cash once every COD parcel left is Deferred',
    'gcash',
    'digital',
    'cash',
  ],
  [
    're-asks a cash fee once no Deferred parcel is left',
    'cash',
    'deferred',
    null,
  ],
] as const)(
  'dropping a parcel %s',
  async (_name, method, droppedFunding, expected) => {
    const cod = {
      ...emptyParcel(),
      category: 'other' as const,
      isCod: true,
      codAmount: '100',
    };
    saveDraft(1, 1, {
      ...emptyDraft(),
      type: 'on_demand',
      method,
      parcels:
        droppedFunding === 'digital'
          ? [
              { ...cod, funding: 'deferred' },
              { ...cod, funding: 'digital', digitalAmount: '100' },
            ]
          : [
              { ...emptyParcel(), category: 'other' as const },
              { ...cod, funding: 'deferred' },
            ],
    });
    mount(<BookingWizard storeId={1} />);
    await waitFor(() =>
      expect(screen.getByText('Live Store')).toBeOnTheScreen(),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue with On-Demand' }),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Remove one parcel' }));
    expect(readDraft(1, 1)?.parcels).toHaveLength(1);
    expect(readDraft(1, 1)?.method).toBe(expected);
  },
);
it('steps down to one parcel immediately and discards stale extra parcels', async () => {
  saveDraft(1, 1, {
    ...emptyDraft(),
    type: 'walk_in',
    parcels: [
      {
        ...emptyParcel(),
        category: 'other' as const,
        description: 'Keep this parcel',
      },
      {
        ...emptyParcel(),
        category: 'other' as const,
        description: 'Discard this parcel',
      },
    ],
  });
  mount(<BookingWizard storeId={1} />);
  await waitFor(() => expect(screen.getByText('Live Store')).toBeOnTheScreen());
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with Walk-In' }),
  );
  fireEvent.press(screen.getByRole('button', { name: 'Add one parcel' }));
  expect(readDraft(1, 1)?.parcels).toHaveLength(3);
  fireEvent.press(screen.getByRole('button', { name: 'Remove one parcel' }));
  fireEvent.press(screen.getByRole('button', { name: 'Remove one parcel' }));
  expect(useDecisionStore.getState().decision).toBeNull();
  expect(readDraft(1, 1)?.parcels).toEqual([
    expect.objectContaining({ description: 'Keep this parcel' }),
  ]);
  // One parcel cannot become none.
  expect(
    screen.getByRole('button', { name: 'Remove one parcel' }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  ).toBeOnTheScreen();
});

it('keeps Android back inside the wizard and falls back to shopper home at its root', async () => {
  const listeners: (() => boolean | null | undefined)[] = [];
  const subscription = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, listener) => {
      listeners.push(() => listener({} as never));
      return { remove: jest.fn() };
    });
  mount(<BookingWizard storeId={1} />);
  await waitFor(() => expect(screen.getByText('Live Store')).toBeOnTheScreen());
  fireEvent.press(screen.getByRole('radio', { name: 'Walk-In' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with Walk-In' }),
  );
  expect(
    screen.getByRole('header', { name: 'How many parcels?' }),
  ).toBeOnTheScreen();
  act(() => expect(listeners.at(-1)!()).toBe(true));
  expect(
    screen.getByRole('header', { name: 'How should the store receive it?' }),
  ).toBeOnTheScreen();
  jest.mocked(router.canGoBack).mockReturnValue(false);
  act(() => expect(listeners.at(-1)!()).toBe(true));
  expect(router.back).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/shopper/home');
  subscription.mockRestore();
});

it('tells a declined request plainly: the reason, nothing charged, and where to go next', async () => {
  jest.mocked(bookingApi.detail).mockResolvedValue({
    id: 15,
    store_id: 4,
    store: {
      name: 'Rosa Sari-Sari',
      address: '12 Rizal St.',
      barangay: 'San Roque',
      city: 'Pasig',
    },
    status: 'declined',
    booking_type: 'on_demand',
    created_at: '2026-09-28T01:00:00.000Z',
    declined_at: '2026-09-28T01:04:00.000Z',
    decision_reason: 'We are full for today.',
    allowed_actions: [],
    payment_obligations: [],
    parcels: [],
  } as never);
  mount(<BookingStatusScreen id={15} />);
  fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
  expect(
    await screen.findByRole('header', {
      name: 'Rosa Sari-Sari declined your request',
    }),
  ).toBeOnTheScreen();
  // The store's own words, quoted on the slip, with the time it said them.
  expect(screen.getByText('says')).toBeOnTheScreen();
  expect(screen.getByText('“We are full for today.”')).toBeOnTheScreen();
  expect(screen.getByText(/^Sep 28, 2026/)).toBeOnTheScreen();
  // The stamp on the slip, the stage's own name on the line, and its tag's kicker.
  expect(screen.getAllByText('Declined').length).toBeGreaterThanOrEqual(2);
  expect(
    screen.getByText('Nothing was charged for this request.'),
  ).toBeOnTheScreen();
  // The line ends at the decline: nothing after it is drawn as still to come.
  expect(screen.getByLabelText('Booking progress: Declined')).toBeOnTheScreen();
  expect(screen.queryByText('Paid')).toBeNull();
  // The record stays one tap away rather than leading the page.
  expect(
    screen.getByRole('button', { name: /^Request details/ }),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Find another store' }));
  expect(router.dismissTo).toHaveBeenCalledWith('/shopper/home');
  fireEvent.press(
    screen.getByRole('button', { name: 'Book Rosa Sari-Sari again' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/shopper/book/[store]',
    params: { store: 4 },
  });
});

it('keeps Android back inside the app when booking status has no route history', async () => {
  const listeners: (() => boolean | null | undefined)[] = [];
  const subscription = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, listener) => {
      listeners.push(() => listener({} as never));
      return { remove: jest.fn() };
    });
  jest.mocked(router.canGoBack).mockReturnValue(false);
  jest.mocked(bookingApi.detail).mockResolvedValue({
    id: 9,
    store_id: 1,
    store: { name: 'Live Store' },
    status: 'pending',
    booking_type: 'on_demand',
    allowed_actions: [],
    payment_obligations: [],
    parcels: [],
  } as never);
  mount(<BookingStatusScreen id={9} />);
  fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
  await screen.findByRole('header', { name: 'Sent to Live Store' });
  act(() => expect(listeners.at(-1)!()).toBe(true));
  expect(router.back).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/shopper/bookings');
  subscription.mockRestore();
});

it('confirms incompatible schedules before changing type and preserves other parcel input', async () => {
  saveDraft(1, 1, {
    ...emptyDraft(),
    type: 'pre_scheduled',
    parcels: [
      {
        ...emptyParcel(),
        category: 'other' as const,
        expectedFrom: '2026-09-20',
        expectedUntil: '2026-09-22',
        description: 'Keep my parcel',
      },
    ],
  });
  mount(<BookingWizard storeId={1} />);
  await waitFor(() => expect(screen.getByText('Live Store')).toBeOnTheScreen());
  fireEvent.press(screen.getByRole('radio', { name: 'Walk-In' }));
  expect(readDraft(1, 1)?.type).toBe('pre_scheduled');
  expect(screen.getByText('Change to Walk-In?')).toBeOnTheScreen();
  expect(screen.getByText(/can’t keep the arrival dates/)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Change to Walk-In' }));
  expect(readDraft(1, 1)).toEqual(
    expect.objectContaining({
      type: 'walk_in',
      parcels: [
        expect.objectContaining({
          expectedFrom: '',
          expectedUntil: '',
          description: 'Keep my parcel',
        }),
      ],
    }),
  );
});

it('swaps the payment instructions for the receipt form and back without losing the step', async () => {
  const booking = {
    id: 12,
    store_id: 1,
    store: { name: 'Live Store' },
    status: 'payment_required',
    booking_type: 'on_demand',
    service_fee: '25.00',
    payment_due_at: new Date(Date.now() + 1800000).toISOString(),
    allowed_actions: ['submit_payment'],
    parcels: [],
    parcel_summary: { total: 0 },
    payment_obligations: [
      {
        id: 51,
        type: 'service_fee',
        direction: 'inbound',
        due_stage: 'activation',
        payment_method: 'gcash',
        outstanding_amount: '25.00',
      },
    ],
    payment_receiver_instructions: [
      {
        provider: 'gcash',
        account_identifier: '09171234567',
        masked_identifier: '0917 ••• 4567',
        payment_instructions: null,
        has_private_qr: false,
      },
    ],
    payment_breakdown: { totals: { grand_total: '25.00' } },
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={12} />);
  const refresh = screen.queryByRole('button', {
    name: /^Refresh( booking)?$/,
  });
  if (refresh) fireEvent.press(refresh);
  await waitFor(() =>
    expect(screen.getByText('Three things to do')).toBeOnTheScreen(),
  );
  // The instructions name the amount the shopper is about to send; the line names the stage.
  expect(screen.getByLabelText('Booking progress: Paid')).toBeOnTheScreen();
  expect(screen.getByText('Send exactly')).toBeOnTheScreen();
  expect(
    screen.getByText('Send ₱25.00 in your own GCash app'),
  ).toBeOnTheScreen();
  expect(screen.queryByLabelText('Reference number')).toBeNull();

  // The instructions and the form are one slot: opening the form takes the instructions away
  // rather than stacking a second panel under them.
  fireEvent.press(
    screen.getByRole('button', { name: 'I’ve sent it · add receipt' }),
  );
  expect(screen.getByText('You sent')).toBeOnTheScreen();
  expect(screen.getByLabelText('Reference number')).toBeOnTheScreen();
  expect(screen.queryByText('Three things to do')).toBeNull();
  // Nothing to check yet, so nothing to send.
  expect(
    screen.getByRole('button', { name: 'Send for checking' }),
  ).toBeDisabled();
  expect(
    screen.getByText('Add a screenshot or the reference number to send.'),
  ).toBeOnTheScreen();
  // The receiving account stays put across the swap — it is what the receipt has to match.
  expect(screen.getByText('0917 ••• 4567')).toBeOnTheScreen();

  fireEvent.press(
    screen.getByRole('button', { name: 'Back to payment instructions' }),
  );
  expect(screen.getByText('Three things to do')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Reference number')).toBeNull();
});

it('states each parcel of a bulk booking once, in the order the store handled them', async () => {
  const parcel = (position: number, extra: Record<string, unknown>) => ({
    id: position,
    position,
    size_category: 'small',
    description: null,
    courier_name: null,
    tracking_number: null,
    is_cod: false,
    allocated_fee: '25.00',
    is_base_fee: position === 1,
    status: 'pending',
    received_at: null,
    claimed_at: null,
    expired_at: null,
    receipt_photo_available: false,
    ...extra,
  });
  const booking = {
    id: 12,
    store_id: 1,
    store: { name: 'Bulk Store', address: '1 Main', barangay: 'A', city: 'B' },
    status: 'active',
    booking_type: 'walk_in',
    service_fee: '75.00',
    created_at: '2026-09-20T07:47:00.000Z',
    accepted_at: '2026-09-20T07:47:30.000Z',
    activated_at: '2026-09-20T07:48:00.000Z',
    allowed_actions: [],
    payment_obligations: [],
    parcel_summary: {
      total: 4,
      pending: 1,
      received: 1,
      claimed: 1,
      expired: 1,
    },
    parcels: [
      parcel(1, {}),
      // Claimed later than parcel 3 was received, so it must sort below it.
      parcel(2, {
        status: 'claimed',
        received_at: '2026-09-20T07:52:00.000Z',
        claimed_at: '2026-09-20T08:30:00.000Z',
        receipt_photo_available: true,
      }),
      parcel(3, {
        status: 'received',
        received_at: '2026-09-20T07:50:00.000Z',
      }),
      parcel(4, { status: 'expired', expired_at: '2026-09-20T09:00:00.000Z' }),
    ],
    payment_breakdown: { totals: { grand_total: '75.00' } },
    submitted_pricing_snapshot: null,
  };
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={12} />);
  fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
  await waitFor(() =>
    expect(screen.getByTestId('active-booking')).toBeOnTheScreen(),
  );

  // One row per parcel, not one per parcel per stage: four parcels, four rows.
  expect(screen.getByText('Parcel 3 received')).toBeOnTheScreen();
  expect(screen.getByText('Parcel 2 claimed')).toBeOnTheScreen();
  expect(screen.getByText('Parcel 4 expired')).toBeOnTheScreen();
  expect(screen.queryByText('Parcel 2 received')).toBeNull();
  expect(screen.queryByText('Parcel 1 claimed')).toBeNull();
  expect(screen.queryByText('Parcel 3 claimed')).toBeNull();
  // The one parcel that has not moved names the milestone it is waiting for, unfilled.
  expect(screen.getByText('Parcel 1 received')).toBeOnTheScreen();

  // Ordered by what happened, not by parcel number: parcel 1 has not moved and sorts last.
  // The rail comes first on the page; the four parcel record cards that follow repeat the
  // plain numbers, so the rail's own run is the first four matches.
  const rows = screen
    .getAllByText(/^Parcel \d \w+$/)
    .map((node) => node.props.children as string);
  expect(rows).toEqual([
    'Parcel 3 received',
    'Parcel 2 claimed',
    'Parcel 4 expired',
    'Parcel 1 received',
  ]);
  expect(screen.getAllByText('Your parcels').length).toBeGreaterThan(0);

  // The rollup the server already returns, rather than a count derived from the rows.
  expect(screen.getAllByText('2 of 4 received').length).toBeGreaterThan(0);
  // Cells lead with the held parcel; more than one held is not the case here, so no Claim all.
  expect(screen.getByTestId('parcel-tag-3')).toBeOnTheScreen();
  expect(screen.queryByTestId('claim-all')).toBeNull();

  // A claimed parcel keeps the moment it was received, as a labelled line under its row.
  expect(screen.getByText('Received')).toBeOnTheScreen();
  // The photo is a private backend file: with no bearer token there is nothing to open, and
  // no URL is offered in its place.
  expect(screen.queryByText('View photo')).toBeNull();

  // An expired parcel is a reached milestone that is not progress, and it never reads "Not yet":
  // only the parcel that has not moved does, and the booking's own unreached completion.
  expect(screen.getAllByText('Not yet')).toHaveLength(2);
});

/** Measurements the native scroll view supplies on a device and a test renderer does not. */
function measureScroll(viewport: number, content: number) {
  const scroll = screen.UNSAFE_getByType(ScrollView);
  fireEvent(scroll, 'layout', {
    nativeEvent: { layout: { height: viewport } },
  });
  fireEvent(scroll, 'contentSizeChange', 360, content);
  return scroll;
}
function scrollTo(
  scroll: unknown,
  y: number,
  viewport: number,
  content: number,
) {
  fireEvent.scroll(scroll as never, {
    nativeEvent: {
      contentOffset: { y },
      contentSize: { height: content },
      layoutMeasurement: { height: viewport },
    },
  });
}
async function reachPaymentChoices(cod = false) {
  mount(<BookingWizard storeId={1} />);
  await waitFor(() => expect(screen.getByText('Live Store')).toBeOnTheScreen());
  fireEvent.press(screen.getByRole('radio', { name: 'Walk-In' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with Walk-In' }),
  );
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  if (cod) {
    fireEvent.press(screen.getByRole('radio', { name: 'Cash on delivery' }));
    fireEvent.changeText(
      screen.getByLabelText('COD amount the courier collects'),
      '1200.00',
    );
  }
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
  );
}

// The design dropped the "See the rest of this step" gate: every step's action stays in the
// footer whatever the scroll, and pressing it with gaps is what reports them.
it.each([
  ['a long step that has not been scrolled', 600, 1400, null],
  ['a long step scrolled partway', 600, 1400, 300],
  ['a step that fits', 600, 400, null],
  ['a step hidden by less than a control', 600, 640, null],
  ['a step whose content shrank under the offset', 600, 1100, 500],
] as const)(
  'keeps the step’s own action in the footer for %s',
  async (_name, viewport, content, y) => {
    await reachPaymentChoices();
    const scroll = measureScroll(viewport, content);
    if (y !== null) scrollTo(scroll, y, viewport, content);
    expect(
      screen.getByRole('button', { name: 'Review my booking' }),
    ).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'See the rest of this step' }),
    ).toBeNull();
  },
);

it('says why step 1 cannot continue yet, right above the button', async () => {
  mount(<BookingWizard storeId={1} />);
  await waitFor(() => expect(screen.getByText('Live Store')).toBeOnTheScreen());
  measureScroll(600, 1400);
  expect(screen.getByText('Choose one to continue.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  fireEvent.press(screen.getByRole('radio', { name: 'Walk-In' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with Walk-In' }),
  );
  measureScroll(600, 1400);
  expect(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  ).toBeOnTheScreen();
});

it('sends no COD funding the shopper did not choose', async () => {
  await reachPaymentChoices(true);
  const group = within(screen.getByLabelText('COD funding for parcel 1'));
  for (const option of ['You hand it over in cash', 'You send it online first'])
    expect(group.getByRole('radio', { name: option })).not.toBeChecked();
  expect(readDraft(1, 1)?.parcels[0]?.funding).toBeNull();

  fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
  fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
  // Still on step 4, and the group that is open says so where it sits.
  expect(screen.getByText(/^Step 4 of 5/)).toBeOnTheScreen();
  expect(
    screen.getAllByText('Choose who pays the courier for parcel 1.').length,
  ).toBeGreaterThan(0);

  fireEvent.press(
    group.getByRole('radio', { name: 'You hand it over in cash' }),
  );
  fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
  await waitFor(() =>
    expect(screen.getByText('Service fee')).toBeOnTheScreen(),
  );
  expect(bookingApi.quote).toHaveBeenLastCalledWith(
    1,
    expect.objectContaining({
      parcels: [expect.objectContaining({ cod_funding: { mode: 'cash' } })],
    }),
  );
});

describe('active booking parcels', () => {
  const parcel = (position: number, extra: Record<string, unknown> = {}) => ({
    id: 100 + position,
    position,
    size_category: 'small',
    courier_name: 'SPX Express',
    tracking_number: `SPX${position}`,
    content_category: 'documents',
    is_cod: false,
    allocated_fee: '20.00',
    status: 'pending',
    received_at: null,
    claimed_at: null,
    expired_at: null,
    receipt_photo_available: false,
    ...extra,
  });
  const active = (parcels: unknown[]) => ({
    id: 1042,
    store_id: 1,
    store: {
      id: 1,
      name: 'Tindahan ni Rosa',
      address: '12 Gorordo Ave',
      barangay: 'Lahug',
      city: 'Cebu City',
    },
    status: 'active',
    booking_type: 'pre_scheduled',
    service_fee: '40.00',
    created_at: '2026-10-12T08:10:00.000Z',
    accepted_at: '2026-10-12T08:25:00.000Z',
    activated_at: '2026-10-12T09:02:00.000Z',
    allowed_actions: [],
    payment_obligations: [],
    parcels,
    payment_breakdown: {
      totals: { grand_total: '40.00', cod_conversion_fee: '0.00' },
    },
    submitted_pricing_snapshot: null,
  });
  async function open(parcels: unknown[]) {
    jest.mocked(bookingApi.detail).mockResolvedValue(active(parcels) as never);
    jest.mocked(bookingApi.paymentPage).mockResolvedValue({
      data: [],
      meta: { current_page: 1, last_page: 1 },
    } as never);
    mount(<BookingStatusScreen id={1042} />);
    fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
    await waitFor(() =>
      expect(screen.getByTestId('active-booking')).toBeOnTheScreen(),
    );
  }

  it('parcels-mixed: the held parcel leads the cells and is the focused tag', async () => {
    await open([
      parcel(1, {
        status: 'claimed',
        received_at: '2026-10-14T01:05:00Z',
        claimed_at: '2026-10-14T02:12:00Z',
      }),
      parcel(2, { status: 'received', received_at: '2026-10-14T01:40:00Z' }),
      parcel(3),
    ]);
    expect(screen.getByLabelText('Active, booking 1042')).toBeOnTheScreen();
    expect(screen.getByText('Pre-Scheduled')).toBeOnTheScreen();
    expect(screen.getByText('1 ready to claim')).toBeOnTheScreen();
    const cells = screen
      .getAllByRole('radio')
      .map((cell) => cell.props.accessibilityLabel);
    expect(cells).toEqual([
      'Parcel 2, Held by the store',
      'Parcel 3, Awaiting delivery',
      'Parcel 1, Released to you',
    ]);
    expect(screen.getByTestId('parcel-tag-2')).toBeOnTheScreen();
    // One held: the pinned action claims that one parcel; the card offers no second claim.
    expect(screen.getByTestId('claim-one')).toBeOnTheScreen();
    expect(screen.queryByTestId('claim-all')).toBeNull();
    fireEvent.press(screen.getByTestId('parcel-cell-3'));
    expect(screen.getByTestId('parcel-tag-3')).toBeOnTheScreen();
  });

  it('parcels-open: the waybill groups the record; a cash-only COD reads "no online part"', async () => {
    await open([
      parcel(1, {
        status: 'received',
        received_at: '2026-10-14T01:40:00Z',
        is_cod: true,
        cod_amount: '650.00',
        cash_cod_amount: '650.00',
        digital_cod_amount: '0.00',
        digital_payment_provider: null,
        cod_conversion_rate: '0.00',
        cod_conversion_fee: '0.00',
        deferred_cod: null,
      }),
    ]);
    fireEvent.press(screen.getByRole('button', { name: 'Parcel details' }));
    expect(screen.getByText('What’s inside')).toBeOnTheScreen();
    expect(screen.getByText('Money')).toBeOnTheScreen();
    expect(screen.getByText('Timing')).toBeOnTheScreen();
    expect(screen.getByText('₱0.00, no online part')).toBeOnTheScreen();
    expect(screen.queryByText(/Not applicable/)).toBeNull();
  });

  it('parcels-claim-all: two held, Claim all pinned and the card still claims its own', async () => {
    await open([
      parcel(1, { status: 'received', received_at: '2026-10-14T01:40:00Z' }),
      parcel(2, { status: 'received', received_at: '2026-10-14T03:05:00Z' }),
    ]);
    fireEvent.press(screen.getByTestId('claim-all'));
    expect(screen.queryByTestId('active-booking')).toBeNull();
  });

  it('parcels-claim-all: the focused card claims only itself', async () => {
    await open([
      parcel(1, { status: 'received', received_at: '2026-10-14T01:40:00Z' }),
      parcel(2, { status: 'received', received_at: '2026-10-14T03:05:00Z' }),
    ]);
    expect(
      screen.getByText('Only this one. Claim all is below.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Claim parcel 1' }));
    expect(screen.queryByTestId('active-booking')).toBeNull();
  });

  it('parcels-single: one parcel has no cell row; the tag is the parcel', async () => {
    await open([
      parcel(1, { status: 'received', received_at: '2026-10-14T01:40:00Z' }),
    ]);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.getAllByText('Your parcel').length).toBeGreaterThan(0);
    expect(screen.getByText('Parcel received')).toBeOnTheScreen();
  });

  it('stamps the rail when the store records paying the courier the COD', async () => {
    await open([
      parcel(1, {
        is_cod: true,
        courier_settlement: {
          status: 'paid',
          paid_at: '2026-10-14T01:10:00Z',
        },
      }),
      parcel(2, {
        is_cod: true,
        courier_settlement: {
          status: 'reversed',
          paid_at: '2026-10-14T01:20:00Z',
        },
      }),
      parcel(3),
    ]);
    expect(screen.getByText('Parcel 1 COD paid by store')).toBeOnTheScreen();
    // A reversed payment and a parcel with no COD never get the row.
    expect(screen.queryByText('Parcel 2 COD paid by store')).toBeNull();
    expect(screen.queryByText('Parcel 3 COD paid by store')).toBeNull();
    // The run keeps one heading, on whichever row opens it.
    expect(screen.getAllByText('Your parcels')).toHaveLength(1);
  });

  it('parcels-five: five cells in one row, every status', async () => {
    await open([
      parcel(1, {
        status: 'claimed',
        received_at: '2026-10-14T01:05:00Z',
        claimed_at: '2026-10-14T02:12:00Z',
      }),
      parcel(2, { status: 'received', received_at: '2026-10-14T01:40:00Z' }),
      parcel(3),
      parcel(4, { status: 'received', received_at: '2026-10-14T03:05:00Z' }),
      parcel(5, { status: 'expired', expired_at: '2026-10-13T10:00:00Z' }),
    ]);
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    expect(screen.getByText('2 ready to claim')).toBeOnTheScreen();
    expect(screen.getByTestId('claim-all')).toBeOnTheScreen();
    expect(screen.getByText('Expired')).toBeOnTheScreen();
  });
});

it('pins a release slip for parcels the server reports claimed, and names the rest apart', () => {
  mount(
    <ClaimQrScreen
      id={7}
      booking={
        {
          id: 7,
          store_id: 1,
          store: { name: 'Live Store' },
          status: 'active',
          parcels: [
            {
              id: 1,
              position: 1,
              status: 'claimed',
              courier_name: 'J&T',
              tracking_number: 'JT123',
              claimed_at: '2026-10-16T06:14:00Z',
            },
            { id: 2, position: 2, status: 'expired', courier_name: 'SPX' },
          ],
        } as never
      }
      queue={[1, 2]}
      refreshing={false}
      onRefresh={jest.fn()}
      onBack={jest.fn()}
    />,
  );
  expect(
    screen.getByRole('header', { name: 'Parcel released' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Released')).toBeOnTheScreen();
  expect(screen.getByText('Parcel 1 · J&T')).toBeOnTheScreen();
  expect(screen.getByText('2:14 PM')).toBeOnTheScreen();
  expect(screen.getByText('Can no longer be claimed')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Back to booking status' }),
  ).toBeOnTheScreen();
});
