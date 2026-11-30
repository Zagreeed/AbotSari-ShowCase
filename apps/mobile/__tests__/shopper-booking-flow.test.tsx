import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { router } from 'expo-router';
import { BookingWizard } from '@/features/booking/booking-wizard';
import { BookingStatusScreen } from '@/features/booking/booking-status';
import {
  bookingApi,
  BookingApiError,
  type Booking,
  type Quote,
} from '@/features/booking/booking-api';
import {
  countdown,
  endedCopy,
  stageTagText,
  unavailableCopy,
  useStageCollapse,
} from '@/features/booking/booking-line';
import { emptyDraft, emptyParcel } from '@/features/booking/draft';
import { codLimitWarning } from '@/features/booking/parcel-details-step';
import { clearDrafts, saveDraft } from '@/features/booking/draft-memory';
import { mutateOnce } from '@/features/booking/recovery';
import { DecisionSheet } from '@/components/ui/decision-sheet';
import { useDecisionStore } from '@/stores/decision-store';

/*
 * The Online Shopper booking flow's states and mutations from the approved board
 * (design/store-owner-canvas/redesign/shopper-booking.notes.md, functionality map round 2) that the
 * step and screen suites do not already pin: each rendered from a mocked server response, and each
 * mutation sent once, never retried.
 */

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
jest.mock('@/lib/private-image', () => ({
  useAuthToken: () => 'token',
  privateImage: (path: string) => [{ uri: `https://api.test${path}` }],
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
    availability: jest.fn(),
    quote: jest.fn(),
    create: jest.fn(),
    detail: jest.fn(),
    paymentPage: jest.fn(),
    pay: jest.fn(),
    qr: jest.fn(),
    cancel: jest.fn(),
  },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn(() => ({})) }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => true) }));

const minutes = (n: number) => new Date(Date.now() + n * 60000).toISOString();

const quote = {
  combined_service_fee: '25.00',
  line_items: [
    { parcel_index: 0, size_category: 'small', allocated_fee: '25.00' },
  ],
  payment_breakdown: {
    cod: { parcels: [] },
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

function mount(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      {element}
      <DecisionSheet />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  clearDrafts();
  useDecisionStore.setState({ decision: null });
  jest.mocked(bookingApi.options).mockResolvedValue({
    terms_version: 'v1',
    terms_text: 'Review charges before payment.',
    scheduled_horizon_days: 30,
    maximum_parcels: 5,
    on_demand_response_minutes: 10,
    deferred_cod_eligible: true,
  } as never);
  jest.mocked(bookingApi.store).mockResolvedValue({
    id: 1,
    name: 'Tindahan ni Rosa',
    address: '12 Gorordo Ave',
    city: 'Cebu City',
    small_parcel_fee: '20.00',
    medium_parcel_fee: '35.00',
    payment_methods: ['cash', 'gcash'],
    cod_options: {
      digital_prefunding_enabled: false,
      supported_digital_providers: [],
    },
  } as never);
  jest.mocked(bookingApi.quote).mockResolvedValue(quote);
  jest.mocked(bookingApi.availability).mockResolvedValue({
    is_bookable: true,
    unavailable_reasons: [],
  } as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: [],
    meta: { current_page: 1, last_page: 1 },
  } as never);
});

// ---------------------------------------------------------------- the words, from server values

describe('stage tag words', () => {
  const base = {
    booking_type: 'pre_scheduled',
    response_deadline_at: null,
    payment_due_at: null,
    payment_correction_due_at: null,
    payment_review_state: null,
    declined_at: null,
    cancelled_at: null,
    expired_at: null,
  } as unknown as Booking;
  const now = Date.now();

  it('names whose turn it is while pending, by booking type', () => {
    expect(stageTagText({ ...base, status: 'pending' }, now)).toMatchObject({
      tone: 'live',
      kicker: 'Accepted · store’s turn',
      title: 'Waiting for the store',
      sub: 'No time limit',
    });
    expect(
      stageTagText(
        { ...base, status: 'pending', booking_type: 'walk_in' },
        now,
      ),
    ).toMatchObject({
      kicker: 'Accepted · your turn',
      title: 'Show your QR at the counter',
    });
    const open = stageTagText(
      {
        ...base,
        status: 'pending',
        booking_type: 'on_demand',
        response_deadline_at: minutes(9),
      },
      now,
    );
    expect(open.clock).toMatch(/^[89]:\d{2}$/);
    expect(open.sub).toMatch(/^Answers by /);
    // Past the window the store cannot accept; it is not declined either.
    expect(
      stageTagText(
        {
          ...base,
          status: 'pending',
          booking_type: 'on_demand',
          response_deadline_at: minutes(-1),
        },
        now,
      ),
    ).toMatchObject({
      title: expect.stringMatching(/^Window ended /),
      sub: 'Not declined. Closing shortly.',
    });
  });

  it('counts the payment window, pauses for review and says a closed window plainly', () => {
    expect(
      stageTagText(
        { ...base, status: 'payment_required', payment_due_at: minutes(24) },
        now,
      ),
    ).toMatchObject({
      kicker: 'Paid · your turn',
      sub: expect.stringMatching(/^Pay by /),
    });
    expect(
      stageTagText(
        {
          ...base,
          status: 'payment_required',
          payment_due_at: minutes(24),
          payment_correction_due_at: minutes(8),
        },
        now,
      ).sub,
    ).toMatch(/^Fix by /);
    expect(
      stageTagText(
        {
          ...base,
          status: 'payment_required',
          payment_review_state: { is_paused: true },
        } as never,
        now,
      ),
    ).toMatchObject({
      kicker: 'Paid · store’s turn',
      title: 'Store is checking',
      sub: 'Timer paused',
    });
    expect(
      stageTagText(
        { ...base, status: 'payment_required', payment_due_at: minutes(-2) },
        now,
      ),
    ).toMatchObject({
      kicker: 'Paid · window closed',
      sub: 'Refresh to check',
    });
  });

  it('ends in clay, and never green; an unknown status reads as loading, not progress', () => {
    for (const status of ['declined', 'cancelled', 'expired'])
      expect(stageTagText({ ...base, status } as never, now).tone).toBe(
        'ended',
      );
    expect(
      stageTagText({ ...base, status: 'quarantined' } as never, now),
    ).toMatchObject({
      tone: 'wait',
      kicker: 'Loading',
    });
  });

  it('formats what is left of a window without deciding anything', () => {
    expect(countdown(24 * 60000 + 18000)).toBe('24:18');
    expect(countdown(2 * 3600000 + 5 * 60000)).toBe('2h 5m');
  });
});

describe('server reasons as words', () => {
  it('maps every unavailable reason to a sentence and never prints a code', () => {
    expect(unavailableCopy(['capacity_full'])).toEqual([
      'The store doesn’t have space for this many parcels at the moment.',
    ]);
    // Two codes that mean the same thing to a shopper say it once.
    expect(
      unavailableCopy(['owner_unavailable', 'owner_inactive']),
    ).toHaveLength(1);
    expect(unavailableCopy(['something_new'])).toEqual([
      'The store can’t take this booking as it is.',
    ]);
  });

  it('tells each ending by what actually happened', () => {
    const ended = (patch: Partial<Booking>) =>
      endedCopy(
        {
          booking_type: 'on_demand',
          cancellation_reason: null,
          decision_reason: null,
          ...patch,
        } as Booking,
        'Rosa',
      );
    // A missed payment window is a cancellation, never "expired".
    expect(
      ended({ status: 'cancelled', cancellation_reason: 'payment_expired' }),
    ).toMatchObject({
      stamp: 'Cancelled',
      reason: 'The payment window ended before a payment was confirmed.',
    });
    expect(ended({ status: 'expired' }).reason).toBe(
      'The store didn’t answer in time.',
    );
    expect(ended({ status: 'expired', booking_type: 'walk_in' }).reason).toBe(
      'Your booking QR expired before the store scanned it.',
    );
    expect(
      ended({ status: 'declined', decision_reason: 'Shelf is full' }),
    ).toMatchObject({
      title: 'Rosa declined your request',
      quote: 'Shelf is full',
    });
    // A system code is never quoted as if a person said it.
    expect(
      ended({ status: 'cancelled', cancellation_reason: 'request_expired' })
        .reason,
    ).toBe('It was cancelled before it started.');
  });
});

describe('stage tag collapse', () => {
  it('switches instantly under reduced motion, and only when the 56pt threshold is crossed', () => {
    // jest.setup.ts starts the app with reduced motion on.
    const { result } = renderHook(() => useStageCollapse());
    act(() => result.current.onScrollY(40));
    expect(result.current.collapsed.value).toBe(0);
    act(() => result.current.onScrollY(80));
    expect(result.current.collapsed.value).toBe(1);
    act(() => result.current.onScrollY(10));
    expect(result.current.collapsed.value).toBe(0);
  });
});

// ---------------------------------------------------------------- the wizard

describe('booking wizard', () => {
  it('type-loading: a skeleton sign and line, and Continue held', () => {
    jest
      .mocked(bookingApi.options)
      .mockReturnValue(new Promise(() => {}) as never);
    mount(<BookingWizard storeId={1} />);
    expect(screen.getByText('Loading the store…')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(screen.queryByRole('radio', { name: 'Walk-In' })).toBeNull();
  });

  it('type-error: says the options did not load and reloads both', async () => {
    jest.mocked(bookingApi.options).mockRejectedValueOnce(new Error('offline'));
    mount(<BookingWizard storeId={1} />);
    expect(
      await screen.findByText('We couldn’t load this store’s booking options'),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Reload booking options' }),
    );
    await screen.findByRole('radio', { name: 'Walk-In' });
    expect(bookingApi.options).toHaveBeenCalledTimes(2);
  });

  it('pay-cash-only: offers Walk-In from step 4 and takes the shopper back to step 1 with it chosen', async () => {
    jest.mocked(bookingApi.store).mockResolvedValue({
      id: 1,
      name: 'Tindahan ni Rosa',
      payment_methods: ['cash'],
      small_parcel_fee: '20.00',
      medium_parcel_fee: '35.00',
      cod_options: null,
    } as never);
    saveDraft(1, 1, {
      ...emptyDraft(),
      type: 'on_demand',
      parcels: [{ ...emptyParcel(), category: 'other' as const }],
    });
    mount(<BookingWizard storeId={1} />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue with On-Demand' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue with 1 parcel' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
    );
    expect(screen.getByText('This store takes cash only')).toBeOnTheScreen();
    expect(
      screen.getByText('This store can’t take a On-Demand booking.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Review my booking' }),
    ).toBeDisabled();
    fireEvent.press(screen.getByRole('button', { name: 'Change to Walk-In' }));
    expect(
      screen.getByRole('header', { name: 'How should the store receive it?' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Walk-In' })).toBeChecked();
  });

  it('how-many: the store’s own answer stops a count it has no credits for, at step 2', async () => {
    jest
      .mocked(bookingApi.availability)
      .mockImplementation(async (_store, query) =>
        (query?.parcel_count ?? 1) > 1
          ? ({
              is_bookable: false,
              unavailable_reasons: ['parcel_credits_exhausted'],
            } as never)
          : ({ is_bookable: true, unavailable_reasons: [] } as never),
      );
    saveDraft(1, 1, { ...emptyDraft(), type: 'walk_in' });
    mount(<BookingWizard storeId={1} />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue with Walk-In' }),
    );
    expect(
      screen.getByRole('button', { name: 'Continue with 1 parcel' }),
    ).toBeEnabled();
    fireEvent.press(screen.getByRole('button', { name: 'Add one parcel' }));
    expect(
      await screen.findByText(
        'Tindahan ni Rosa can’t take 2 parcels right now.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Lower the number of parcels to continue.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Continue with 2 parcels' }),
    ).toBeDisabled();
    expect(bookingApi.availability).toHaveBeenLastCalledWith(1, {
      parcel_count: 2,
      booking_type: 'walk_in',
    });
    fireEvent.press(screen.getByRole('button', { name: 'Remove one parcel' }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Continue with 1 parcel' }),
      ).toBeEnabled(),
    );
  });

  async function reachSend() {
    saveDraft(1, 1, {
      ...emptyDraft(),
      type: 'walk_in',
      method: 'cash',
      parcels: [{ ...emptyParcel(), category: 'other' as const }],
    });
    mount(<BookingWizard storeId={1} />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue with Walk-In' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue with 1 parcel' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
    const tick = await screen.findByRole('checkbox');
    await waitFor(() => expect(tick).toBeEnabled());
    expect(screen.getByText('Tick the policy box to send.')).toBeOnTheScreen();
    fireEvent.press(tick);
    return screen.getByRole('button', {
      name: 'Confirm booking',
    });
  }

  it('Send request: a validation failure stays on the line with the server’s words', async () => {
    jest.mocked(bookingApi.create).mockRejectedValueOnce(
      new BookingApiError('Invalid', 422, {
        'parcels.0.description': ['Too long.'],
      }),
    );
    const send = await reachSend();
    await act(async () => fireEvent.press(send));
    expect(
      screen.getByText('Parcel 1 description: Too long.'),
    ).toBeOnTheScreen();
    expect(router.replace).not.toHaveBeenCalled();
    expect(
      screen.getByRole('header', { name: 'Check your parcels' }),
    ).toBeOnTheScreen();
  });

  it('Send request: an unknown result is never sent again from the page', async () => {
    jest
      .mocked(bookingApi.create)
      .mockRejectedValueOnce(
        new BookingApiError(
          'The connection dropped. Check whether it went through before you try again.',
        ),
      );
    const send = await reachSend();
    await act(async () => fireEvent.press(send));
    expect(
      screen.getByText(
        'The connection dropped. Check whether it went through before you try again.',
      ),
    ).toBeOnTheScreen();
    // One idempotent operation, one request: the mutation has no retry of its own.
    expect(mutateOnce).toHaveBeenCalledTimes(1);
    expect(bookingApi.create).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('Send request: success opens the request-sent page once', async () => {
    jest.mocked(bookingApi.create).mockResolvedValueOnce({ id: 42 } as never);
    const send = await reachSend();
    await act(async () => fireEvent.press(send));
    expect(bookingApi.create).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/shopper/bookings/[id]',
      params: { id: 42, submitted: '1' },
    });
  });
});

// ---------------------------------------------------------------- after sending

const store = {
  name: 'Tindahan ni Rosa',
  address: '12 Gorordo Ave',
  city: 'Cebu City',
};
const owed = (method: 'gcash' | 'cash', amount = '738.00') => ({
  id: 41,
  type: 'service_fee',
  direction: 'inbound',
  due_stage: 'activation',
  payment_method: method,
  outstanding_amount: amount,
});
const paying = (patch: Record<string, unknown> = {}) => ({
  id: 7,
  store_id: 1,
  store,
  status: 'payment_required',
  booking_type: 'pre_scheduled',
  service_fee_payment_method: 'gcash',
  created_at: minutes(-30),
  accepted_at: minutes(-10),
  payment_due_at: minutes(20),
  allowed_actions: ['submit_payment', 'cancel'],
  payment_obligations: [owed('gcash')],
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
  parcel_summary: { total: 1 },
  payment_breakdown: { totals: { grand_total: '738.00' } },
  submitted_pricing_snapshot: null,
  ...patch,
});
const receipt = (patch: Record<string, unknown> = {}) => ({
  id: 81,
  booking_id: 7,
  purpose: 'booking_payment',
  payment_method: 'gcash',
  amount: '738.00',
  submitted_amount: '738.00',
  expected_amount: '738.00',
  external_reference: 'GC-1001',
  proof_available: true,
  status: 'submitted',
  rejection_reason: null,
  rejected_at: null,
  submitted_at: minutes(-2),
  ...patch,
});

async function openStatus(
  booking: Record<string, unknown>,
  payments: unknown[] = [],
) {
  jest.mocked(bookingApi.detail).mockResolvedValue(booking as never);
  jest.mocked(bookingApi.paymentPage).mockResolvedValue({
    data: payments,
    meta: { current_page: 1, last_page: 1 },
  } as never);
  mount(<BookingStatusScreen id={booking.id as number} />);
  // This renderer has no app focus, so the booking and its receipts load on explicit refreshes.
  fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
  const refresh = (
    await screen.findAllByRole('button', { name: /^Refresh( status)?$/ })
  ).at(-1)!;
  await act(async () => fireEvent.press(refresh));
}

describe('request sent and pending', () => {
  it('Cancel request: confirms, sends once, and reads the booking again', async () => {
    jest
      .mocked(bookingApi.cancel)
      .mockResolvedValueOnce({ id: 7, status: 'cancelled' } as never);
    await openStatus({
      id: 7,
      store_id: 1,
      store,
      status: 'pending',
      booking_type: 'pre_scheduled',
      allowed_actions: ['cancel'],
      payment_obligations: [],
      parcels: [],
    });
    fireEvent.press(screen.getByRole('button', { name: 'Cancel request' }));
    expect(screen.getByText('Cancel this request?')).toBeOnTheScreen();
    const reads = jest.mocked(bookingApi.detail).mock.calls.length;
    await act(async () =>
      fireEvent.press(
        screen.getAllByRole('button', { name: 'Cancel request' }).at(-1)!,
      ),
    );
    expect(bookingApi.cancel).toHaveBeenCalledTimes(1);
    expect(bookingApi.cancel).toHaveBeenCalledWith(
      7,
      expect.any(String),
      'same-key',
    );
    await waitFor(() =>
      expect(jest.mocked(bookingApi.detail).mock.calls.length).toBeGreaterThan(
        reads,
      ),
    );
  });

  it('Cancel request: a refused cancel says why and is not sent again', async () => {
    jest
      .mocked(bookingApi.cancel)
      .mockRejectedValueOnce(
        new BookingApiError('This booking can no longer be cancelled.', 409),
      );
    await openStatus({
      id: 7,
      store_id: 1,
      store,
      status: 'pending',
      booking_type: 'on_demand',
      response_deadline_at: minutes(5),
      created_at: minutes(-5),
      allowed_actions: ['cancel'],
      payment_obligations: [],
      parcels: [],
    });
    fireEvent.press(screen.getByRole('button', { name: 'Cancel request' }));
    await act(async () =>
      fireEvent.press(
        screen.getAllByRole('button', { name: 'Cancel request' }).at(-1)!,
      ),
    );
    expect(
      await screen.findByText('This booking can no longer be cancelled.'),
    ).toBeOnTheScreen();
    expect(bookingApi.cancel).toHaveBeenCalledTimes(1);
  });
});

describe('request sent offline', () => {
  it('says the page is not refreshing, and how old it is', async () => {
    jest
      .mocked(NetInfo.addEventListener)
      .mockImplementation((listener: (state: never) => void) => {
        listener({ isConnected: false, isInternetReachable: false } as never);
        return jest.fn();
      });
    try {
      await openStatus({
        id: 7,
        store_id: 1,
        store,
        status: 'pending',
        booking_type: 'pre_scheduled',
        allowed_actions: ['cancel'],
        payment_obligations: [],
        parcels: [],
      });
      expect(
        await screen.findByText(
          /^Offline, as of .+\. Reconnect to see whether the store has answered\.$/,
        ),
      ).toBeOnTheScreen();
    } finally {
      jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
    }
  });
});

describe('payment', () => {
  it('pay-wallet: the exact amount on its tag, the store’s account, three steps', async () => {
    await openStatus(paying());
    expect(await screen.findByText('Send exactly')).toBeOnTheScreen();
    expect(screen.getByText('₱738.00')).toBeOnTheScreen();
    expect(screen.getByText('to the store’s account')).toBeOnTheScreen();
    expect(screen.getByText('The store’s account')).toBeOnTheScreen();
    expect(screen.getByText('Three things to do')).toBeOnTheScreen();
    expect(screen.getByText(/^Pay by /)).toBeOnTheScreen();
    // The amount's make-up opens from the tag.
    fireEvent.press(
      screen.getByRole('button', { name: /Show what the amount is made of/ }),
    );
    expect(screen.getByText('Service fee')).toBeOnTheScreen();
  });

  it('pay-changed: names the change against the quote and keeps cancel on offer', async () => {
    await openStatus(
      paying({
        payment_obligations: [owed('gcash', '753.00')],
        payment_breakdown: {
          totals: {
            grand_total: '753.00',
            service_fee: '75.00',
            cod_conversion_fee: '26.00',
          },
        },
        submitted_pricing_snapshot: {
          totals: {
            grand_total: '738.00',
            service_fee: '75.00',
            cod_conversion_fee: '13.00',
          },
          cod: { parcels: [] },
          service_fee: { line_items: [] },
        },
      }),
    );
    expect(await screen.findByText('Why it changed')).toBeOnTheScreen();
    expect(screen.getByText('Changed. You were quoted')).toBeOnTheScreen();
    expect(screen.getByText('₱738.00')).toBeOnTheScreen();
    expect(screen.getByText('₱753.00')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Cancel booking' }),
    ).toBeOnTheScreen();
  });

  it('pay-closed: no money is asked for once the window has passed on screen', async () => {
    await openStatus(paying({ payment_due_at: minutes(-1) }));
    expect(await screen.findByText('Don’t send money yet')).toBeOnTheScreen();
    expect(screen.getByText('Was due')).toBeOnTheScreen();
    expect(screen.queryByText('Send exactly')).toBeNull();
    expect(screen.queryByText('The store’s account')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'I’ve sent it · add receipt' }),
    ).toBeNull();
    expect(
      screen.getAllByRole('button', { name: 'Refresh status' }).length,
    ).toBeGreaterThan(0);
  });

  it('pay-in-review: stamped for checking, never green, and the sent receipt opens', async () => {
    await openStatus(
      paying({
        payment_review_paused_at: minutes(-1),
        payment_review_state: { is_paused: true },
      }),
      [receipt()],
    );
    expect(
      await screen.findByRole('header', { name: 'The store is checking' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('For checking')).toBeOnTheScreen();
    // Being checked is not being paid: the receipt carries the amber stamp, not a green one.
    expect(screen.getByLabelText('For verification')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'View the receipt you sent' }),
    );
    expect(screen.getByLabelText('The receipt you sent')).toBeOnTheScreen();
  });

  it('pay-rejected: the store’s reason, quoted with its time, and a new receipt', async () => {
    await openStatus(paying({ payment_correction_due_at: minutes(8) }), [
      receipt({
        status: 'rejected',
        rejection_reason: 'Reference does not match',
        rejected_at: minutes(-1),
      }),
    ]);
    expect(
      await screen.findByText('“Reference does not match”'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/^Tindahan ni Rosa, /)).toBeOnTheScreen();
    expect(screen.getByText('Rejected')).toBeOnTheScreen();
    expect(screen.getByText(/^Fix by /)).toBeOnTheScreen();
    fireEvent.press(
      screen.getAllByRole('button', { name: 'Send a new receipt' }).at(-1)!,
    );
    expect(screen.getByLabelText('Reference number')).toBeOnTheScreen();
  });

  it('pay-cash: what to hand over at the counter, and nothing to upload', async () => {
    await openStatus(
      paying({
        booking_type: 'walk_in',
        service_fee_payment_method: 'cash',
        allowed_actions: ['cancel'],
        payment_obligations: [owed('cash', '75.00')],
        payment_receiver_instructions: [],
      }),
    );
    expect(await screen.findByText('Pay in cash')).toBeOnTheScreen();
    expect(
      screen.getByText('Hand ₱75.00 in cash to the store owner'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No receipt to send')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Copy store address' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /add receipt/ })).toBeNull();
  });

  it('pay-offline: the account cannot be copied or shown until reconnected', async () => {
    jest
      .mocked(NetInfo.addEventListener)
      .mockImplementation((listener: (state: never) => void) => {
        listener({ isConnected: false, isInternetReachable: false } as never);
        return jest.fn();
      });
    try {
      await openStatus(paying());
      expect(await screen.findByText(/^Offline, as of /)).toBeOnTheScreen();
      expect(
        screen.getByRole('button', { name: 'Copy account number' }),
      ).toBeDisabled();
      expect(
        screen.getByRole('button', { name: 'Show the full account number' }),
      ).toBeDisabled();
    } finally {
      jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
    }
  });

  async function openReceiptForm() {
    await openStatus(paying());
    fireEvent.press(
      await screen.findByRole('button', { name: 'I’ve sent it · add receipt' }),
    );
    const send = screen.getByRole('button', { name: 'Send for checking' });
    expect(send).toBeDisabled();
    fireEvent.changeText(screen.getByLabelText('Reference number'), 'GC-2002');
    return screen.getByRole('button', { name: 'Send for checking' });
  }

  it('Send for checking: sends once and reads the booking and receipts again', async () => {
    jest.mocked(bookingApi.pay).mockResolvedValueOnce(receipt() as never);
    const send = await openReceiptForm();
    expect(send).toBeEnabled();
    const reads = jest.mocked(bookingApi.paymentPage).mock.calls.length;
    await act(async () => fireEvent.press(send));
    expect(bookingApi.pay).toHaveBeenCalledTimes(1);
    expect(bookingApi.pay).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        payment_method: 'gcash',
        external_reference: 'GC-2002',
      }),
      'same-key',
      undefined,
    );
    await waitFor(() =>
      expect(
        jest.mocked(bookingApi.paymentPage).mock.calls.length,
      ).toBeGreaterThan(reads),
    );
  });

  it('Send for checking: an unknown result keeps the receipt and is not sent again', async () => {
    jest
      .mocked(bookingApi.pay)
      .mockRejectedValueOnce(
        new BookingApiError(
          'The connection dropped. Check whether it went through before you try again.',
        ),
      );
    const send = await openReceiptForm();
    await act(async () => fireEvent.press(send));
    expect(
      screen.getByText(
        'The connection dropped. Check whether it went through before you try again.',
      ),
    ).toBeOnTheScreen();
    expect(bookingApi.pay).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('GC-2002')).toBeOnTheScreen();
  });

  it('Cancel booking: confirms and sends once from the payment page', async () => {
    jest
      .mocked(bookingApi.cancel)
      .mockResolvedValueOnce({ id: 7, status: 'cancelled' } as never);
    await openStatus(paying());
    fireEvent.press(
      await screen.findByRole('button', { name: 'Cancel booking' }),
    );
    await act(async () =>
      fireEvent.press(
        screen.getAllByRole('button', { name: 'Cancel booking' }).at(-1)!,
      ),
    );
    expect(bookingApi.cancel).toHaveBeenCalledTimes(1);
  });
});

describe('booking QR', () => {
  async function openQr(expiresIn: number) {
    jest.mocked(bookingApi.qr).mockResolvedValue({
      booking_qr: 'abotsari_booking:v1:token',
      expires_at: minutes(expiresIn),
    } as never);
    jest.mocked(bookingApi.detail).mockResolvedValue({
      id: 9,
      store_id: 1,
      store,
      status: 'pending',
      booking_type: 'walk_in',
      allowed_actions: ['cancel'],
      payment_obligations: [],
      parcels: [],
    } as never);
    mount(<BookingStatusScreen id={9} initialView="qr" />);
    fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
    await screen.findByRole('header', { name: 'Booking QR' });
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Refresh QR' })),
    );
  }

  it('qr-urgent: the last hour counts down to the second', async () => {
    await openQr(30);
    expect(await screen.findByText(/^Valid for \d+m \d+s$/)).toBeOnTheScreen();
  });

  it('qr-valid: names the time it runs out', async () => {
    await openQr(118);
    expect(
      await screen.findByText(/^Valid for 1h \d+m, until /),
    ).toBeOnTheScreen();
  });
});

describe('ended', () => {
  const ended = (patch: Record<string, unknown>) => ({
    id: 15,
    store_id: 4,
    store,
    booking_type: 'pre_scheduled',
    created_at: minutes(-60),
    allowed_actions: [],
    payment_obligations: [],
    parcels: [],
    parcel_summary: { total: 2 },
    ...patch,
  });

  it('ended-cancelled: a missed payment window says so, and records stay a tap away', async () => {
    jest.mocked(bookingApi.detail).mockResolvedValue(
      ended({
        status: 'cancelled',
        cancelled_at: minutes(-5),
        cancellation_reason: 'payment_expired',
      }) as never,
    );
    mount(<BookingStatusScreen id={15} />);
    fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
    expect(
      await screen.findByRole('header', { name: 'This booking was cancelled' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'The payment window ended before a payment was confirmed.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Request details/ }),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Book Tindahan ni Rosa again' }),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/shopper/book/[store]',
      params: { store: 4 },
    });
  });

  it.each([
    ['walk_in', 'Your booking QR expired before the store scanned it.'],
    ['on_demand', 'The store didn’t answer in time.'],
  ])('ended-expired %s: why it expired, by type', async (type, reason) => {
    jest.mocked(bookingApi.detail).mockResolvedValue(
      ended({
        status: 'expired',
        booking_type: type,
        expired_at: minutes(-1),
      }) as never,
    );
    mount(<BookingStatusScreen id={15} />);
    fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
    expect(
      await screen.findByRole('header', { name: 'This request expired' }),
    ).toBeOnTheScreen();
    expect(screen.getByText(reason)).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Booking progress: Expired'),
    ).toBeOnTheScreen();
  });
});

describe('COD over the store’s limits, while it is typed', () => {
  const cod = {
    digital_prefunding_enabled: true,
    max_digital_cod_amount: '5000.00',
    deferred_cod_enabled: true,
    max_deferred_cod_amount: '1000.00',
  } as never;

  it('says nothing while the amount fits, or before it parses', () => {
    expect(codLimitWarning('800', 'on_demand', cod)).toBeNull();
    expect(codLimitWarning('', 'on_demand', cod)).toBeNull();
    expect(codLimitWarning('12.345', 'on_demand', cod)).toBeNull();
    expect(codLimitWarning('9000', 'on_demand', undefined)).toBeNull();
  });

  it('names each limit it passes, and whether another way still fits', () => {
    expect(codLimitWarning('2000', 'on_demand', cod)).toEqual({
      message: 'This is over the store’s COD limit: ₱1,000 for Deferred COD.',
      detail: 'You can still choose another way to pay the courier next.',
    });
    expect(codLimitWarning('6000', 'on_demand', cod)?.detail).toBe(
      'Lower the amount, or pick a store that takes larger COD.',
    );
    // Deferred COD is On-Demand only, and Walk-In can still pay cash at the counter.
    expect(codLimitWarning('2000', 'pre_scheduled', cod)).toBeNull();
    expect(codLimitWarning('6000', 'walk_in', cod)?.detail).toBe(
      'You can still choose another way to pay the courier next.',
    );
  });
});
