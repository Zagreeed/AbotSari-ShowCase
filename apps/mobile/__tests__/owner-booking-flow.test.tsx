import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { getApiClient } from '@/lib/api-client';
import { BookingScreen } from '@/features/store-owner/booking-flow/booking-screen';
import { CashScreen } from '@/features/store-owner/booking-flow/cash-screen';
import {
  AcceptScreen,
  DeclineScreen,
} from '@/features/store-owner/booking-flow/decision-screens';
import {
  ConfirmScreen,
  CorrectionScreen,
  ProofScreen,
  WrongAccountScreen,
} from '@/features/store-owner/booking-flow/payment-screens';
import { cashAllocations } from '@/features/store-owner/booking-flow/flow-api';
import { flowState } from '@/features/store-owner/booking-flow/flow-state';
import { useScanSession } from '@/features/store-owner/scan/scan-session';
import { useAlertStore } from '@/stores/alert-store';
import { useDecisionStore } from '@/stores/decision-store';

const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    dismissTo: jest.fn(),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: () => ({
    addListener: jest.fn(() => jest.fn()),
    dispatch: jest.fn(),
  }),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { name: 'Maria Reyes' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));
jest.mock('@/lib/private-image', () => ({
  privateImage: (path: string) => [{ uri: `https://api.test${path}` }],
  useAuthToken: () => 'token',
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => jest.fn()), refresh: jest.fn() },
}));

// --- fixtures: the mock's people, as the API serves them --------------------------------------

type Row = Record<string, unknown>;
const later = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();

const parcel = (id: number, position: number, extra: Row = {}) => ({
  id,
  position,
  courier_name: 'J&T Express',
  tracking_number: `JT10420${position}`,
  description: null,
  size_category: 'small',
  content_category: 'clothing_accessories',
  status: 'pending',
  is_cod: false,
  cod_amount: null,
  cod_funding_mode: 'none',
  digital_payment_provider: null,
  digital_cod_amount: null,
  cash_cod_amount: null,
  expected_from: null,
  expected_until: null,
  deferred_cod: null,
  ...extra,
});
const obligation = (
  id: number,
  method: string,
  amount: string,
  allocated = '0.00',
  type = 'service_fee',
) => ({
  id,
  type,
  direction: 'inbound',
  due_stage: 'activation',
  payment_method: method,
  amount,
  allocated_amount: allocated,
  outstanding_amount: (Number(amount) - Number(allocated)).toFixed(2),
  is_satisfied: Number(amount) === Number(allocated),
});
const base = (extra: Row = {}) => ({
  id: 1042,
  store_id: 1,
  booking_type: 'on_demand',
  status: 'pending',
  service_fee: '25.00',
  currency: 'PHP',
  service_fee_payment_method: 'cash',
  payment_status: 'pending',
  response_deadline_at: null as string | null,
  payment_due_at: null,
  payment_correction_due_at: null,
  payment_deadline_at: null,
  decision_requires_booking_qr: false,
  acceptance_check: {
    capacity: { required: 1, available: 5, is_available: true },
    credits: { required: 1, available: 10, is_available: true },
  },
  payment_outstanding: [] as Row[],
  open_payment_references: [] as Row[],
  payment_review_state: {
    submitted_attempts: 0,
    rejected_attempts: 0,
    is_paused: false,
  },
  accepted_at: null,
  decision_reason: null,
  cancellation_reason: null,
  shopper: { id: 1, first_name: 'Juan', last_initial: 'S.' },
  parcels: [parcel(1, 1)] as Row[],
  parcel_summary: { total: 1 },
  payment_obligations: [] as Row[],
  payment_receiver_instructions: [] as Row[],
  allowed_actions: [] as string[],
  updated_at: '2026-09-28T02:00:00Z',
  ...extra,
});

/** Juan's #1042: On-Demand, one COD parcel the store advances, the fee in cash at the claim. */
const juan = (extra: Row = {}) =>
  base({
    response_deadline_at: later(6.7),
    parcels: [
      parcel(1, 1, {
        is_cod: true,
        cod_amount: '650.00',
        description: 'Clothing',
        tracking_number: 'JT1042001',
        deferred_cod: {
          cod_amount: '650.00',
          reimbursement_breakdown: {
            is_estimate: true,
            options: [
              {
                payment_method: 'cash',
                conversion_fee: '0.00',
                premium_fee: '19.50',
                service_fee: '25.00',
                total_due: '694.50',
              },
            ],
          },
        },
      }),
    ],
    allowed_actions: ['accept', 'decline'],
    ...extra,
  });

const window = { expected_from: '2026-09-29', expected_until: '2026-09-30' };
/** Ella's #1046: Pre-Scheduled, three parcels, ₱738.00 by GCash before arrival. */
const ella = (extra: Row = {}) =>
  base({
    id: 1046,
    booking_type: 'pre_scheduled',
    service_fee: '75.00',
    service_fee_payment_method: 'gcash',
    shopper: { id: 2, first_name: 'Ella', last_initial: 'V.' },
    acceptance_check: {
      capacity: { required: 3, available: 5, is_available: true },
      credits: { required: 3, available: 10, is_available: true },
    },
    parcels: [
      parcel(11, 1, {
        is_cod: true,
        cod_amount: '650.00',
        cod_funding_mode: 'digital',
        digital_payment_provider: 'gcash',
        digital_cod_amount: '650.00',
        description: '2 cotton shirts',
        ...window,
      }),
      parcel(12, 2, {
        courier_name: 'SPX',
        content_category: 'beauty_personal_care',
        ...window,
      }),
      parcel(13, 3, {
        courier_name: 'Ninja Van',
        content_category: 'home_kitchen',
        expected_from: '2026-09-30',
        expected_until: '2026-10-01',
      }),
    ],
    parcel_summary: { total: 3 },
    payment_breakdown: {
      service_fee: { amount: '75.00', payment_method: 'gcash' },
      parcels: [
        {
          parcel_id: 11,
          digital_cod_amount: '650.00',
          cash_cod_amount: '0.00',
          cod_conversion_rate: '2.00',
          digital_payment_provider: 'gcash',
        },
      ],
      totals: {
        service_fee: '75.00',
        cod_amount: '650.00',
        cod_conversion_fee: '13.00',
        digital_due: '738.00',
        cash_due: '0.00',
        grand_total: '738.00',
      },
    },
    payment_receiver_instructions: [
      {
        provider: 'gcash',
        masked_identifier: '*******4821',
        account_identifier: '09171234821',
        payment_instructions: null,
        has_private_qr: false,
      },
    ],
    ...extra,
  });
const ellaDue = (extra: Row = {}) =>
  ella({
    status: 'payment_required',
    accepted_at: '2026-09-28T02:12:00Z',
    payment_deadline_at: '2026-09-28T02:42:00Z',
    payment_outstanding: [{ payment_method: 'gcash', amount: '738.00' }],
    payment_obligations: [
      obligation(1, 'gcash', '75.00'),
      obligation(2, 'gcash', '650.00', '0.00', 'cod_principal'),
      obligation(3, 'gcash', '13.00', '0.00', 'cod_conversion_fee'),
    ],
    acceptance_check: undefined,
    ...extra,
  });
const proof = (extra: Row = {}) => ({
  id: 501,
  booking_id: 1046,
  purpose: 'booking_payment',
  payment_method: 'gcash',
  amount: '738.00',
  expected_amount: '738.00',
  submitted_amount: '738.00',
  variance_amount: '0.00',
  variance_classification: 'exact',
  currency: 'PHP',
  external_reference: '092112345678',
  proof_available: true,
  status: 'submitted',
  rejection_reason: null,
  submitted_at: '2026-09-28T02:31:00Z',
  ...extra,
});
const ellaSubmitted = (extra: Row = {}) =>
  ellaDue({
    payment_deadline_at: null,
    payment_review_state: {
      submitted_attempts: 1,
      rejected_attempts: 0,
      is_paused: true,
    },
    open_payment_references: [
      {
        id: 501,
        payment_method: 'gcash',
        status: 'submitted',
        amount: '738.00',
        expected_amount: '738.00',
        proof_available: true,
        submitted_at: '2026-09-28T02:31:00Z',
      },
    ],
    ...extra,
  });

/** Mia's #1048: Walk-In, prepaid parcel, a ₱25 cash fee at the counter. */
const mia = (extra: Row = {}) =>
  base({
    id: 1048,
    booking_type: 'walk_in',
    decision_requires_booking_qr: true,
    shopper: { id: 3, first_name: 'Mia', last_initial: 'T.' },
    parcels: [
      parcel(31, 1, {
        tracking_number: null,
        content_category: 'shoes_bags',
        description: 'Canvas tote bag',
      }),
    ],
    ...extra,
  });
const miaCash = (extra: Row = {}) =>
  mia({
    status: 'payment_required',
    payment_due_at: later(20),
    payment_outstanding: [{ payment_method: 'cash', amount: '25.00' }],
    payment_obligations: [obligation(41, 'cash', '25.00')],
    allowed_actions: ['confirm_cash_payment'],
    acceptance_check: undefined,
    ...extra,
  });

// --- the API double -----------------------------------------------------------------------------

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const fail = (
  status: number,
  message: string,
  code?: string,
  fields: Row = {},
) => ({
  error: { message, errors: code ? { domain: [code], ...fields } : fields },
  response: { ok: false, status, headers: new Map() },
});
type Reply = unknown | (() => unknown);
const api = {
  booking: juan() as Row,
  bookingReply: null as Reply,
  reference: proof() as Row,
  returned: null as Row | null,
  post: {} as Record<string, Reply>,
  GET: jest.fn(),
  POST: jest.fn(),
};
const answer = (reply: Reply) =>
  typeof reply === 'function' ? (reply as () => unknown)() : reply;

const ACCEPT = '/store-owner/bookings/{booking}/accept';
const DECLINE = '/store-owner/bookings/{booking}/decline';
const CASH = '/store-owner/bookings/{booking}/cash-confirmations';
const CONFIRM = '/store-owner/payment-references/{paymentReference}/confirm';
const REJECT = '/store-owner/payment-references/{paymentReference}/reject';

beforeEach(() => {
  jest.clearAllMocks();
  // clearAllMocks keeps implementations, so a test that went offline would leave every later one offline.
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  useAlertStore.setState({ message: '' });
  useDecisionStore.setState({ decision: null });
  useScanSession.setState({ bookingQr: {}, verifications: {}, released: {} });
  api.booking = juan();
  api.bookingReply = null;
  api.reference = proof();
  api.returned = null;
  api.post = {};
  api.GET.mockImplementation(async (path: string) => {
    if (path === '/store-owner/bookings/{booking}')
      return api.bookingReply
        ? answer(api.bookingReply)
        : ok({ data: api.booking });
    if (path === '/store-owner/payment-references/{paymentReference}')
      return ok({ data: api.reference });
    if (path === '/store-owner/payment-references')
      return ok({ data: api.returned ? [api.returned] : [] });
    throw new Error(`Unexpected GET ${path}`);
  });
  api.POST.mockImplementation(async (path: string) => {
    if (!(path in api.post)) throw new Error(`Unexpected ${path}`);
    return answer(api.post[path]);
  });
  jest.mocked(getApiClient).mockReturnValue(api as never);
});

let client: QueryClient;
function mount(ui: React.ReactElement, params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}
const posts = (path: string) => api.POST.mock.calls.filter(([p]) => p === path);
const keyOf = (call: unknown[] | undefined) =>
  (call?.[1] as { params: { header: { 'Idempotency-Key': string } } }).params
    .header['Idempotency-Key'];
const open = (b: Row, params: Record<string, string> = {}) => {
  api.booking = b;
  return mount(<BookingScreen />, { booking: String(b.id), ...params });
};
const goOffline = () =>
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    (listener as (s: { isConnected: boolean }) => void)({ isConnected: false });
    return jest.fn();
  });

// --- flowState: which screen a booking is on, from the server alone ------------------------------

describe('flowState', () => {
  it.each([
    ['review', juan()],
    [
      'no-credits',
      ella({
        acceptance_check: {
          capacity: { required: 3, available: 5, is_available: true },
          credits: { required: 3, available: 1, is_available: false },
        },
      }),
    ],
    ['expired', juan({ status: 'expired' })],
    ['declined', juan({ status: 'declined' })],
    ['cancelled', ella({ status: 'cancelled' })],
    ['active', juan({ status: 'active' })],
    ['awaiting', ellaDue()],
    ['proof', ellaSubmitted()],
    [
      'returned',
      ellaDue({
        payment_review_state: {
          submitted_attempts: 0,
          rejected_attempts: 1,
          is_paused: false,
        },
        payment_correction_due_at: later(10),
      }),
    ],
    [
      'partial',
      ellaDue({
        payment_outstanding: [{ payment_method: 'gcash', amount: '113.00' }],
        payment_obligations: [obligation(1, 'gcash', '763.00', '650.00')],
      }),
    ],
    [
      'mixed',
      mia({
        status: 'payment_required',
        payment_outstanding: [
          { payment_method: 'gcash', amount: '508.00' },
          { payment_method: 'cash', amount: '250.00' },
        ],
      }),
    ],
    ['cash', miaCash()],
    ['unknown', juan({ status: 'archived' })],
  ])('%s', (state, b) => {
    expect(flowState(b as never)).toBe(state);
  });

  it('opens the correction window over a part already confirmed, never over cash still owed', () => {
    const returned = {
      payment_review_state: {
        submitted_attempts: 0,
        rejected_attempts: 1,
        is_paused: false,
      },
      payment_correction_due_at: later(10),
    };
    // One wallet part confirmed, the other returned: the return is what is open, not "partial".
    expect(
      flowState(
        ellaDue({
          ...returned,
          payment_outstanding: [{ payment_method: 'gcash', amount: '113.00' }],
          payment_obligations: [obligation(1, 'gcash', '763.00', '650.00')],
        }) as never,
      ),
    ).toBe('returned');
    // Cash still at the counter keeps the two-portion page, so its confirm path stays reachable.
    expect(
      flowState(
        mia({
          ...returned,
          status: 'payment_required',
          payment_outstanding: [
            { payment_method: 'gcash', amount: '508.00' },
            { payment_method: 'cash', amount: '250.00' },
          ],
        }) as never,
      ),
    ).toBe('mixed');
    // A corrected proof that has arrived is a proof to review again.
    expect(flowState(ellaSubmitted(returned) as never)).toBe('proof');
  });

  it('pays a short cash count oldest obligation first, and leaves an exact count to the server', () => {
    const b = mia({
      payment_obligations: [
        obligation(9, 'cash', '400.00'),
        obligation(7, 'cash', '25.00'),
      ],
    });
    expect(cashAllocations(b as never, 42500)).toBeUndefined();
    expect(cashAllocations(b as never, 10000)).toEqual([
      { payment_obligation_id: 7, amount: '25.00' },
      { payment_obligation_id: 9, amount: '75.00' },
    ]);
  });
});

// --- Review ---------------------------------------------------------------------------------------

describe('review', () => {
  it('review-single: reply clock, Juan S. with the On-Demand chip, the parcel on tap, what accepting holds and owes', async () => {
    open(juan());
    expect(await screen.findByText('Juan S.')).toBeOnTheScreen();
    // The reply clock is the turn band, from response_deadline_at.
    expect(
      screen.getByRole('timer', { name: /^Reply in \d+m \d+s\. Your turn$/ }),
    ).toBeOnTheScreen();
    expect(screen.getByText('#1042 · On-Demand · 1 parcel')).toBeOnTheScreen();
    expect(screen.getByLabelText('Booking type: On-Demand')).toBeOnTheScreen();
    // The crate opens its first box.
    expect(screen.getByText('JT1042001')).toBeOnTheScreen();
    expect(
      screen.getByText('₱650.00, you advance it in cash'),
    ).toBeOnTheScreen();
    expect(screen.getByText('1 parcel space')).toBeOnTheScreen();
    expect(screen.getByText('1 parcel credit')).toBeOnTheScreen();
    expect(screen.getByText('Cash advance to the courier')).toBeOnTheScreen();
    // The reimbursement the server priced, less the fee its total carries; no digital option is served.
    expect(screen.getByText('₱669.50')).toBeOnTheScreen();
    expect(screen.queryByText(/if repaid digitally/)).toBeNull();
    expect(
      screen.getByText('At today’s rates, fixed when you accept'),
    ).toBeOnTheScreen();
    expect(screen.getByText('You decide each advance')).toBeOnTheScreen();
    expect(
      screen.getByText('The booking goes active. Nothing is paid yet.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Juan pays the ₱25.00 fee and repays ₱669.50 in cash.'),
    ).toBeOnTheScreen();
    // A booking that activates on accept goes through the confirm step.
    fireEvent.press(screen.getByRole('button', { name: 'Accept booking' }));
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1042/accept',
    );
    expect(posts(ACCEPT)).toHaveLength(0);
    fireEvent.press(
      screen.getByRole('button', { name: 'Decline with a reason' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1042/decline',
    );
  });

  it('request-urgent: opened from the urgent lead, the reply clock is the hero', async () => {
    open(juan(), { urgent: '1' });
    expect(
      await screen.findByText('On-Demand requests need your decision first.'),
    ).toBeOnTheScreen();
  });

  it('review-bulk: three parcels with arrival windows, the GCash payment and its breakdown; accepts directly', async () => {
    api.post[ACCEPT] = () => {
      api.booking = ellaDue();
      return ok({ data: api.booking });
    };
    open(ella());
    expect(
      await screen.findByText('#1046 · Pre-Scheduled · 3 parcels'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Tap a box for its details.')).toBeOnTheScreen();
    expect(
      screen.getByText('₱650.00, Ella funds it by GCash'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Sep 29 – 30, 2026')).toBeOnTheScreen();
    expect(screen.getByText('3 parcel spaces')).toBeOnTheScreen();
    expect(screen.getByText('You collect before arrival')).toBeOnTheScreen();
    expect(screen.getByText('Conversion, 2%')).toBeOnTheScreen();
    expect(screen.getByText('Ella pays you')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Accept 3-parcel booking' }),
    );
    expect(
      await screen.findByText('Waiting for Ella’s payment'),
    ).toBeOnTheScreen();
    expect(posts(ACCEPT)[0]?.[1]).toMatchObject({ body: {} });
    expect(keyOf(posts(ACCEPT)[0])).toMatch(/^owner-accept-/);
  });

  it('review-walk-in: accepts with the booking QR held in memory', async () => {
    useScanSession.getState().keepBookingQr(1048, 'abotsari_booking:v1:xyz');
    api.post[ACCEPT] = () => {
      api.booking = miaCash();
      return ok({ data: api.booking });
    };
    open(mia());
    expect(await screen.findByText('Mia is at your counter')).toBeOnTheScreen();
    expect(screen.getByText('Already paid by Mia')).toBeOnTheScreen();
    expect(screen.getByText('Prepaid')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Accept booking' }));
    expect(await screen.findByText('Count Mia’s cash')).toBeOnTheScreen();
    expect(posts(ACCEPT)[0]?.[1]).toMatchObject({
      body: { booking_qr: 'abotsari_booking:v1:xyz' },
    });
    expect(useScanSession.getState().bookingQr[1048]).toBeUndefined();
  });

  it('review-walk-in without the QR asks for a fresh scan instead of offering accept', async () => {
    open(mia());
    expect(
      await screen.findByText('Scan the booking QR again'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Accept booking' })).toBeNull();
  });

  it('a spent booking QR asks for the current one', async () => {
    useScanSession.getState().keepBookingQr(1048, 'old');
    api.post[ACCEPT] = fail(
      422,
      'The booking credential is invalid.',
      'BOOKING_QR_INVALID',
    );
    open(mia());
    fireEvent.press(
      await screen.findByRole('button', { name: 'Accept booking' }),
    );
    expect(
      await screen.findByText('That booking QR is no longer valid'),
    ).toBeOnTheScreen();
  });

  it.each([
    [
      409,
      'The response window for this booking has expired.',
      'BOOKING_RESPONSE_EXPIRED',
    ],
    [409, 'The selected store has no remaining capacity.', 'CAPACITY_EXCEEDED'],
    [
      409,
      'Every pre-scheduled parcel requires a delivery date before acceptance.',
      'BOOKING_SCHEDULE_REQUIRED',
    ],
    [
      422,
      'This Pre-Scheduled booking was created with a cash payment the shopper cannot make before activation. Decline it and ask the shopper to book again.',
      'PRE_SCHEDULED_CASH_UNSUPPORTED',
    ],
    [
      409,
      'Only a pending booking may be accepted.',
      'BOOKING_INVALID_TRANSITION',
    ],
  ])(
    'refused (%s %s): the server’s words, verbatim, with Refresh booking',
    async (status, message, code) => {
      api.post[ACCEPT] = fail(status, message, code);
      open(ella());
      fireEvent.press(
        await screen.findByRole('button', { name: 'Accept 3-parcel booking' }),
      );
      expect(
        await screen.findByText('This booking can’t be accepted'),
      ).toBeOnTheScreen();
      expect(screen.getByText(message)).toBeOnTheScreen();
      fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
      await waitFor(() => expect(screen.queryByText(message)).toBeNull());
    },
  );

  it('a refused accept that left the store short re-reads into More credits needed', async () => {
    api.post[ACCEPT] = () => {
      api.booking = ella({
        acceptance_check: {
          capacity: { required: 3, available: 5, is_available: true },
          credits: { required: 3, available: 1, is_available: false },
        },
      });
      return fail(
        422,
        'The selected store is not bookable.',
        'STORE_NOT_BOOKABLE',
      );
    };
    open(ella());
    fireEvent.press(
      await screen.findByRole('button', { name: 'Accept 3-parcel booking' }),
    );
    expect(await screen.findByText('You’re 2 credits short')).toBeOnTheScreen();
  });

  it('checking result: a dropped accept re-reads the booking, never retries, and replays the same key', async () => {
    api.post[ACCEPT] = () => Promise.reject(new TypeError('Network'));
    open(ella());
    fireEvent.press(
      await screen.findByRole('button', { name: 'Accept 3-parcel booking' }),
    );
    expect(
      await screen.findByText(/AbotSari has no record of it/),
    ).toBeOnTheScreen();
    expect(posts(ACCEPT)).toHaveLength(1);
    fireEvent.press(
      screen.getByRole('button', { name: 'Accept 3-parcel booking' }),
    );
    await waitFor(() => expect(posts(ACCEPT)).toHaveLength(2));
    expect(keyOf(posts(ACCEPT)[1])).toBe(keyOf(posts(ACCEPT)[0]));
  });

  it('a request still running under the same key is checked, not shown as refused', async () => {
    api.post[ACCEPT] = fail(
      409,
      'This request is still being processed.',
      'IDEMPOTENCY_IN_PROGRESS',
    );
    open(ella());
    fireEvent.press(
      await screen.findByRole('button', { name: 'Accept 3-parcel booking' }),
    );
    expect(
      await screen.findByText(/AbotSari has no record of it/),
    ).toBeOnTheScreen();
    expect(screen.queryByText('This booking can’t be accepted')).toBeNull();
  });

  it('checking result: when the re-read shows it landed, the booking moves on', async () => {
    api.post[ACCEPT] = () => {
      api.booking = ellaDue({ updated_at: '2026-09-28T02:12:00Z' });
      return Promise.reject(new TypeError('Network'));
    };
    open(ella());
    fireEvent.press(
      await screen.findByRole('button', { name: 'Accept 3-parcel booking' }),
    );
    expect(
      await screen.findByText('Waiting for Ella’s payment'),
    ).toBeOnTheScreen();
    expect(posts(ACCEPT)).toHaveLength(1);
  });

  it('checking result: a failed re-read stays checking and offers Refresh booking', async () => {
    api.post[ACCEPT] = () => {
      api.bookingReply = fail(500, 'Server error.');
      return Promise.reject(new TypeError('Network'));
    };
    open(ella());
    fireEvent.press(
      await screen.findByRole('button', { name: 'Accept 3-parcel booking' }),
    );
    expect(await screen.findByText('Checking what happened')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Accept 3-parcel booking' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Refresh booking' }),
    ).toBeOnTheScreen();
  });

  it('offline: shows what loaded, and accepting needs a connection', async () => {
    goOffline();
    open(ella());
    // The strip under the awning: how old the page is, and what waits for a connection.
    expect(
      await screen.findByText(
        /^Offline, as of .*Accepting needs a connection\.$/,
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Accept 3-parcel booking' }),
    ).toBeDisabled();
  });

  it('loading, then a load that failed, with Refresh booking', async () => {
    api.bookingReply = fail(500, 'Server error.');
    open(ella());
    expect(screen.getByLabelText('Loading the booking')).toBeOnTheScreen();
    expect(
      await screen.findByText('This booking could not load'),
    ).toBeOnTheScreen();
    api.bookingReply = null;
    fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
    expect(await screen.findByText('Ella V.')).toBeOnTheScreen();
  });
});

describe('request-no-credits and request-expired', () => {
  it('request-no-credits: the server’s shortage, a way to My store, and decline', async () => {
    open(
      ella({
        acceptance_check: {
          capacity: { required: 3, available: 3, is_available: true },
          credits: { required: 3, available: 1, is_available: false },
        },
      }),
    );
    expect(await screen.findByText('Can’t accept yet')).toBeOnTheScreen();
    expect(screen.getByText('You’re 2 credits short')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'This booking needs 3 available credits. Your store has 1.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('1 available, 3 needed')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Go to My store' }));
    expect(router.push).toHaveBeenCalledWith('/store-owner/store');
    fireEvent.press(
      screen.getByRole('button', { name: 'Decline this request' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1046/decline',
    );
  });

  it('request-expired: an outcome record, back to requests', async () => {
    open(juan({ status: 'expired' }));
    expect(
      await screen.findByText('The response window ended'),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
    expect(screen.getByText('Nothing to undo on your side')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Back to requests' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/bookings');
  });

  it('couldn’t refresh: keeps the last copy with Retry', async () => {
    open(juan({ status: 'expired' }));
    await screen.findByText('The response window ended');
    api.bookingReply = fail(500, 'Server error.');
    await act(() => client.refetchQueries());
    expect(
      await screen.findByText('Couldn’t refresh this booking'),
    ).toBeOnTheScreen();
    expect(screen.getByText('The response window ended')).toBeOnTheScreen();
    api.bookingReply = null;
    const reads = api.GET.mock.calls.length;
    fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() =>
      expect(api.GET.mock.calls.length).toBeGreaterThan(reads),
    );
    await waitFor(
      () =>
        expect(screen.queryByText('Couldn’t refresh this booking')).toBeNull(),
      { timeout: 4000 },
    );
  });
});

// --- Accept / decline -------------------------------------------------------------------------------

describe('accept and decline', () => {
  it('accept → awaiting-juan: Confirm acceptance activates the booking, shown as Active with cash due at pickup', async () => {
    api.booking = juan();
    api.post[ACCEPT] = () => {
      api.booking = juan({
        status: 'active',
        accepted_at: '2026-09-28T02:12:00Z',
        allowed_actions: [],
      });
      return ok({ data: api.booking });
    };
    mount(<AcceptScreen />, { booking: '1042' });
    expect(
      await screen.findByText('You’re agreeing to this'),
    ).toBeOnTheScreen();
    expect(await screen.findByText('Make room for Juan')).toBeOnTheScreen();
    expect(screen.getByText('Cash advance to the courier')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Confirm acceptance' }));
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/store-owner/booking/1042'),
    );
    expect(posts(ACCEPT)[0]?.[1]).toMatchObject({ body: {} });

    mount(<BookingScreen />, { booking: '1042' });
    expect(
      await screen.findByText('Juan’s booking is active'),
    ).toBeOnTheScreen();
    // Accepted is an ink stamp on the resibo, and the line moves to Arrival: the courier's turn.
    expect(screen.getByText('On the way')).toBeOnTheScreen();
    expect(screen.getByText('Due at pickup')).toBeOnTheScreen();
    expect(screen.queryByText('Waiting for payment')).toBeNull();
  });

  it('decline: one reason with quick chips, 3 characters at least, then declined', async () => {
    api.booking = juan();
    api.post[DECLINE] = () => {
      api.booking = juan({
        status: 'declined',
        decision_reason: 'Not enough space. We can’t take it today.',
      });
      return ok({ data: api.booking });
    };
    mount(<DeclineScreen />, { booking: '1042' });
    const field = await screen.findByLabelText('Reason for declining');
    expect(
      screen.getByText('Juan sees this message. 3 to 500 characters.'),
    ).toBeOnTheScreen();
    fireEvent.changeText(field, 'no');
    fireEvent.press(screen.getByRole('button', { name: 'Decline booking' }));
    expect(useAlertStore.getState()).toMatchObject({
      message: 'Write at least 3 characters so Juan knows why.',
      sticky: true,
    });
    expect(posts(DECLINE)).toHaveLength(0);
    fireEvent.press(screen.getByRole('button', { name: 'Not enough space' }));
    expect(screen.getByLabelText('Reason for declining').props.value).toBe(
      'Not enough space. ',
    );
    fireEvent.changeText(
      screen.getByLabelText('Reason for declining'),
      'Not enough space. We can’t take it today.',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Decline booking' }));
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/store-owner/booking/1042'),
    );
    expect(posts(DECLINE)[0]?.[1]).toMatchObject({
      body: { reason: 'Not enough space. We can’t take it today.' },
    });
    expect((posts(DECLINE)[0]?.[1] as { body: Row }).body).not.toHaveProperty(
      'booking_qr',
    );
  });

  it('decline: a server field error stays at the reason, and a decided request is refused verbatim', async () => {
    api.booking = juan();
    api.post[DECLINE] = fail(
      422,
      'The reason field must not be greater than 500 characters.',
      undefined,
      { reason: ['The reason field must not be greater than 500 characters.'] },
    );
    mount(<DeclineScreen />, { booking: '1042' });
    fireEvent.changeText(
      await screen.findByLabelText('Reason for declining'),
      'Store unavailable today',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Decline booking' }));
    expect(
      await screen.findByText(
        'The reason field must not be greater than 500 characters.',
      ),
    ).toBeOnTheScreen();
    api.post[DECLINE] = fail(
      409,
      'Only a pending booking may be declined.',
      'BOOKING_INVALID_TRANSITION',
    );
    fireEvent.changeText(
      screen.getByLabelText('Reason for declining'),
      'Store unavailable',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Decline booking' }));
    expect(
      await screen.findByText('This request was already decided'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Only a pending booking may be declined.'),
    ).toBeOnTheScreen();
  });

  it('decline Walk-In: Mia’s own request, sent with its booking QR', async () => {
    useScanSession.getState().keepBookingQr(1048, 'abotsari_booking:v1:xyz');
    api.booking = mia();
    api.post[DECLINE] = () => {
      api.booking = mia({ status: 'declined' });
      return ok({ data: api.booking });
    };
    mount(<DeclineScreen />, { booking: '1048' });
    expect(await screen.findByText('Mia T.')).toBeOnTheScreen();
    fireEvent.changeText(
      screen.getByLabelText('Reason for declining'),
      'Store unavailable',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Decline booking' }));
    await waitFor(() => expect(posts(DECLINE)).toHaveLength(1));
    expect(posts(DECLINE)[0]?.[1]).toMatchObject({
      body: {
        reason: 'Store unavailable',
        booking_qr: 'abotsari_booking:v1:xyz',
      },
    });
  });

  it('declined: the outcome record with the reason Juan was shown', async () => {
    open(juan({ status: 'declined', decision_reason: 'Not enough space' }));
    expect(await screen.findByText('Request closed')).toBeOnTheScreen();
    expect(screen.getByText('“Not enough space”')).toBeOnTheScreen();
    expect(screen.getByText('You told Juan')).toBeOnTheScreen();
  });
});

// --- Waiting for the shopper --------------------------------------------------------------------------

describe('waiting for the shopper', () => {
  it('awaiting: the amount expected in GCash, the times, nothing to verify yet', async () => {
    open(ellaDue());
    expect(
      await screen.findByText('Waiting for Ella’s payment'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Expected in your GCash')).toBeOnTheScreen();
    expect(screen.getByText('₱738.00')).toBeOnTheScreen();
    expect(screen.getByText('3 spaces reserved')).toBeOnTheScreen();
    expect(screen.getByText('Nothing to verify yet')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Back to payments' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/bookings');
  });

  it('awaiting-liza: a two-parcel ₱50.00 wait', async () => {
    open(
      ellaDue({
        id: 1044,
        shopper: { id: 4, first_name: 'Liza', last_initial: 'R.' },
        booking_type: 'on_demand',
        parcels: [parcel(51, 1), parcel(52, 2)],
        payment_outstanding: [{ payment_method: 'gcash', amount: '50.00' }],
      }),
    );
    expect(await screen.findByText('Liza R.')).toBeOnTheScreen();
    expect(screen.getByText('₱50.00')).toBeOnTheScreen();
    expect(screen.getByText('2 spaces reserved')).toBeOnTheScreen();
  });

  it('awaiting-walk-in: a counted amount and a tick, then Confirm cash & activate', async () => {
    api.post[CASH] = () => {
      api.booking = mia({
        status: 'active',
        payment_obligations: [obligation(41, 'cash', '25.00', '25.00')],
        acceptance_check: undefined,
      });
      return ok({ data: api.booking });
    };
    open(miaCash());
    expect(await screen.findByText('Count Mia’s cash')).toBeOnTheScreen();
    expect(screen.getByText('Parcel service fee')).toBeOnTheScreen();
    const confirm = screen.getByRole('button', {
      name: 'Confirm cash & activate',
    });
    expect(confirm).toBeDisabled();
    // Nothing is filled into a money question.
    expect(screen.getByLabelText('Cash you received').props.value).toBe('');
    fireEvent.changeText(screen.getByLabelText('Cash you received'), '25.00');
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'I received the ₱25.00 parcel fee.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm cash & activate' }),
    );
    expect(
      await screen.findByText('Mia’s booking is active'),
    ).toBeOnTheScreen();
    expect(posts(CASH)[0]?.[1]).toMatchObject({
      body: { submitted_amount: 25 },
    });
    expect((posts(CASH)[0]?.[1] as { body: Row }).body).not.toHaveProperty(
      'allocations',
    );
  });

  it('a short count confirms only what was counted, against the oldest obligation', async () => {
    api.post[CASH] = () => ok({ data: api.booking });
    open(miaCash());
    fireEvent.changeText(
      await screen.findByLabelText('Cash you received'),
      '20',
    );
    expect(screen.getByText(/₱5.00 stays due/)).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'I received ₱20.00 in cash.' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm cash & activate' }),
    );
    await waitFor(() => expect(posts(CASH)).toHaveLength(1));
    expect(posts(CASH)[0]?.[1]).toMatchObject({
      body: {
        submitted_amount: 20,
        allocations: [{ payment_obligation_id: 41, amount: 20 }],
      },
    });
  });

  it('cash refused after the window: the server’s words, and confirming stops', async () => {
    api.post[CASH] = () => {
      api.booking = miaCash({ payment_due_at: later(-1), allowed_actions: [] });
      return fail(
        409,
        'Cash confirmation is no longer available.',
        'PAYMENT_DEADLINE_EXPIRED',
      );
    };
    open(miaCash());
    fireEvent.changeText(
      await screen.findByLabelText('Cash you received'),
      '25.00',
    );
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'I received the ₱25.00 parcel fee.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm cash & activate' }),
    );
    expect(
      await screen.findByText('Cash confirmation is no longer available.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Cash can’t be confirmed now')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Confirm cash & activate' }),
    ).toBeDisabled();
  });

  it('unknown cash result: re-read first, then the same key if nothing landed', async () => {
    api.post[CASH] = () => Promise.reject(new TypeError('Network'));
    open(miaCash());
    fireEvent.changeText(
      await screen.findByLabelText('Cash you received'),
      '25.00',
    );
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'I received the ₱25.00 parcel fee.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm cash & activate' }),
    );
    expect(
      await screen.findByText(/AbotSari has no record of it/),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm cash & activate' }),
    );
    await waitFor(() => expect(posts(CASH)).toHaveLength(2));
    expect(keyOf(posts(CASH)[1])).toBe(keyOf(posts(CASH)[0]));
  });

  it('awaiting-mixed: Walk-In with a GCash part to verify and cash to receive, each opening its own screen', async () => {
    open(
      mia({
        id: 1052,
        shopper: { id: 2, first_name: 'Ella', last_initial: 'V.' },
        status: 'payment_required',
        acceptance_check: undefined,
        payment_outstanding: [
          { payment_method: 'gcash', amount: '508.00' },
          { payment_method: 'cash', amount: '250.00' },
        ],
        open_payment_references: [
          {
            id: 601,
            payment_method: 'gcash',
            status: 'submitted',
            amount: '508.00',
            expected_amount: '508.00',
            proof_available: true,
            submitted_at: '2026-09-28T02:31:00Z',
          },
        ],
        allowed_actions: ['confirm_cash_payment'],
      }),
    );
    expect(await screen.findByText('Two payments to check')).toBeOnTheScreen();
    expect(
      screen.getByText('Total expected ₱758.00. Tap a tag to check it.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Awaiting verification')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'GCash part, ₱508.00' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1052/payment/601',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Cash part, ₱250.00' }));
    expect(router.push).toHaveBeenCalledWith('/store-owner/booking/1052/cash');
  });

  it('payment-cash-due: the wallet part confirmed in ink, the cash still due, Confirm cash received', async () => {
    const due = mia({
      id: 1052,
      status: 'payment_required',
      acceptance_check: undefined,
      payment_outstanding: [{ payment_method: 'cash', amount: '250.00' }],
      payment_obligations: [
        obligation(61, 'gcash', '508.00', '508.00', 'cod_principal'),
        obligation(62, 'cash', '250.00', '0.00', 'cod_principal'),
      ],
      allowed_actions: ['confirm_cash_payment'],
    });
    api.booking = due;
    mount(<CashScreen />, { booking: '1052' });
    expect(await screen.findByText('Collect the cash')).toBeOnTheScreen();
    // The wallet part is an ink tick, never green.
    expect(screen.getByText('GCash ₱508.00 confirmed')).toBeOnTheScreen();
    expect(screen.getByText('Cash still due')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByLabelText('Cash you received'), '250');
    expect(
      screen.getByRole('checkbox', {
        name: 'I received the full ₱250.00 in cash.',
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Confirm cash received' }),
    ).toBeDisabled();
  });

  it('payment-partial: what is confirmed and what is still due, and its own submitted proof', async () => {
    open(
      ella({
        id: 1053,
        status: 'payment_required',
        acceptance_check: undefined,
        payment_outstanding: [{ payment_method: 'gcash', amount: '113.00' }],
        payment_obligations: [
          obligation(71, 'gcash', '650.00', '650.00', 'cod_principal'),
          obligation(72, 'gcash', '113.00'),
        ],
        open_payment_references: [
          {
            id: 701,
            payment_method: 'gcash',
            status: 'submitted',
            amount: '113.00',
            expected_amount: '113.00',
            proof_available: false,
            submitted_at: '2026-09-28T02:31:00Z',
          },
        ],
      }),
    );
    expect(await screen.findByText('Remaining amount')).toBeOnTheScreen();
    expect(screen.getByText('Confirmed so far')).toBeOnTheScreen();
    expect(screen.getByText('₱763.00')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Review submitted proof' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1053/payment/701',
    );
  });
});

// --- Proof review and confirm --------------------------------------------------------------------------

const openProof = (
  ui: React.ReactElement,
  b: Row = ellaSubmitted(),
  r: Row = proof(),
) => {
  api.booking = b;
  api.reference = r;
  return mount(ui, { booking: String(b.id), reference: String(r.id) });
};

describe('proof review', () => {
  it('a booking with a submitted proof opens straight to it', async () => {
    open(ellaSubmitted());
    await waitFor(() =>
      expect(mockRedirect).toHaveBeenCalledWith(
        '/store-owner/booking/1046/payment/501',
      ),
    );
  });

  it('proof-review: the paused deadline, the match card, the real proof, and the tick right above Confirm', async () => {
    openProof(<ProofScreen />);
    // The shopper's deadline is paused while the owner reviews: the turn band says so.
    expect(await screen.findByText('Deadline paused')).toBeOnTheScreen();
    expect(screen.getByText('Find it in your GCash')).toBeOnTheScreen();
    expect(
      screen.getByText('Ella sent a screenshot and a reference'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Exact amount')).toBeOnTheScreen();
    expect(screen.getByText('5678')).toBeOnTheScreen();
    expect(screen.getByText('GCash •••• 4821')).toBeOnTheScreen();
    expect(
      screen.getByRole('imagebutton', {
        name: 'Ella’s payment screenshot for ₱738.00. Open it full screen.',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('COD funding')).toBeOnTheScreen();
    const confirm = screen.getByRole('button', {
      name: 'Confirm wallet receipt',
    });
    expect(confirm).toBeDisabled();
    // payments-wallet-match: ticked, Confirm opens the confirm step.
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'I matched this transfer in my GCash app.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm wallet receipt' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1046/payment/501/confirm',
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Request corrected proof' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1046/payment/501/correction',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Not in my GCash?' }));
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1046/payment/501/wrong-account',
    );
  });

  it.each([
    [
      'reference only',
      { proof_available: false },
      'No screenshot sent',
      '5678',
    ],
    [
      'screenshot only',
      { external_reference: null },
      'No reference sent',
      null,
    ],
  ])('proof-review, %s', async (_, extra, says, ref) => {
    openProof(<ProofScreen />, ellaSubmitted(), proof(extra));
    expect(await screen.findByText(says)).toBeOnTheScreen();
    if (ref) expect(screen.getByText(ref)).toBeOnTheScreen();
  });

  it('variance is drawn from the server: an underpayment says how short', async () => {
    openProof(
      <ProofScreen />,
      ellaSubmitted(),
      proof({
        submitted_amount: '700.00',
        variance_amount: '-38.00',
        variance_classification: 'underpayment',
      }),
    );
    expect(await screen.findByText('Short by ₱38.00')).toBeOnTheScreen();
    expect(screen.getByText('Expected ₱738.00')).toBeOnTheScreen();
  });

  it('proof-review-bea: Maya, ₱25.00, the service fee', async () => {
    const bea = ellaSubmitted({
      id: 1039,
      booking_type: 'on_demand',
      service_fee: '25.00',
      shopper: { id: 5, first_name: 'Bea', last_initial: 'S.' },
      parcels: [parcel(81, 1)],
      payment_obligations: [obligation(81, 'maya', '25.00')],
      payment_receiver_instructions: [
        { provider: 'maya', masked_identifier: '*******4821' },
      ],
    });
    openProof(
      <ProofScreen />,
      bea,
      proof({
        id: 502,
        payment_method: 'maya',
        amount: '25.00',
        expected_amount: '25.00',
        submitted_amount: '25.00',
      }),
    );
    expect(await screen.findByText('Find it in your Maya')).toBeOnTheScreen();
    expect(screen.getByText('Parcel fee')).toBeOnTheScreen();
    expect(
      screen.getByRole('checkbox', {
        name: 'I matched this transfer in my Maya app.',
      }),
    ).toBeOnTheScreen();
  });

  it('payment-wrong-account: the owner’s finding, the store’s receiving account, and the correction it leads to', async () => {
    openProof(<WrongAccountScreen />);
    expect(await screen.findByText('Not in your account')).toBeOnTheScreen();
    expect(screen.getByText('GCash •••• 4821')).toBeOnTheScreen();
    expect(
      screen.getByText('You checked: it didn’t reach this account.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Rejecting the corrected proof cancels the booking.'),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Request corrected proof' }),
    );
    expect(router.push).toHaveBeenCalledWith(
      '/store-owner/booking/1046/payment/501/correction?reason=wrong-account',
    );
  });

  it('payment-confirm → activated: confirms the payment, then the booking is active with no green', async () => {
    api.post[CONFIRM] = () => {
      api.reference = proof({ status: 'confirmed' });
      api.booking = ellaDue({
        status: 'active',
        payment_outstanding: [],
        payment_obligations: [obligation(1, 'gcash', '738.00', '738.00')],
      });
      return ok({ data: api.reference });
    };
    openProof(<ConfirmScreen />);
    expect(
      await screen.findByText('Did ₱738.00 reach your GCash?'),
    ).toBeOnTheScreen();
    expect(screen.getByText('3 parcels become active')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm & activate booking' }),
    );
    await waitFor(() =>
      expect(router.dismissTo).toHaveBeenCalledWith(
        '/store-owner/booking/1046/payment/501',
      ),
    );
    expect(keyOf(posts(CONFIRM)[0])).toMatch(/^owner-confirm-/);

    open(api.booking);
    expect(
      await screen.findByText('Ella’s booking is active'),
    ).toBeOnTheScreen();
    // Activated is an ink "Confirmed" stamp on the price tag; the courier's turn is next.
    expect(screen.getByText('Payment confirmed')).toBeOnTheScreen();
    expect(screen.getByText('All 3 on the way')).toBeOnTheScreen();
    // The shelf counts what has arrived, from the server's parcel statuses.
    expect(
      screen.getByLabelText('Your shelf: 0 of 3 at your store'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Payment is confirmed. You’re now expecting 3 parcels.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'View parcels' }));
    expect(router.push).toHaveBeenCalledWith('/store-owner/parcels/1046');
    fireEvent.press(screen.getByRole('button', { name: 'Back to bookings' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/bookings');
  });

  it('payment-confirm refused: the server’s words, verbatim', async () => {
    api.post[CONFIRM] = fail(
      409,
      'Payments cannot be confirmed after the booking payment window closes.',
      'PAYMENT_INVALID_TRANSITION',
    );
    openProof(<ConfirmScreen />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Confirm & activate booking' }),
    );
    expect(
      await screen.findByText(
        'Payments cannot be confirmed after the booking payment window closes.',
      ),
    ).toBeOnTheScreen();
  });

  it('payment-confirm checking result: re-reads the payment, then replays the same key', async () => {
    api.post[CONFIRM] = () => Promise.reject(new TypeError('Network'));
    openProof(<ConfirmScreen />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Confirm & activate booking' }),
    );
    expect(
      await screen.findByText(/AbotSari has no record of it/),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm & activate booking' }),
    );
    await waitFor(() => expect(posts(CONFIRM)).toHaveLength(2));
    expect(keyOf(posts(CONFIRM)[1])).toBe(keyOf(posts(CONFIRM)[0]));
  });

  it('payment-confirm-bea: Maya ₱25.00, one parcel', async () => {
    const bea = ellaSubmitted({
      id: 1039,
      shopper: { id: 5, first_name: 'Bea', last_initial: 'S.' },
      parcels: [parcel(81, 1)],
      payment_outstanding: [{ payment_method: 'maya', amount: '25.00' }],
      payment_obligations: [obligation(81, 'maya', '25.00')],
    });
    openProof(
      <ConfirmScreen />,
      bea,
      proof({
        id: 502,
        payment_method: 'maya',
        expected_amount: '25.00',
        submitted_amount: '25.00',
      }),
    );
    expect(
      await screen.findByText('Did ₱25.00 reach your Maya?'),
    ).toBeOnTheScreen();
  });

  it('activated-bea: Maya ₱25.00 confirmed, one space', async () => {
    open(
      ellaDue({
        id: 1039,
        status: 'active',
        parcels: [parcel(81, 1)],
        payment_outstanding: [],
        payment_obligations: [obligation(81, 'maya', '25.00', '25.00')],
      }),
    );
    expect(
      await screen.findByText(
        'Payment is confirmed. You’re now expecting one parcel.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('Maya').length).toBeGreaterThan(0);
  });
});

// --- Correction and close ---------------------------------------------------------------------------------

describe('correction and close', () => {
  it('proof-correction: one reason, chips, the last-chance warning, then the proof is returned', async () => {
    api.post[REJECT] = () => {
      api.reference = proof({ status: 'rejected' });
      return ok({ data: api.reference });
    };
    openProof(<CorrectionScreen />);
    expect(await screen.findByText('What needs correcting?')).toBeOnTheScreen();
    expect(screen.getByText('This is the last chance')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Reference doesn’t match' }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Send correction request' }),
    );
    await waitFor(() =>
      expect(router.dismissTo).toHaveBeenCalledWith(
        '/store-owner/booking/1046/payment/501',
      ),
    );
    expect(posts(REJECT)[0]?.[1]).toMatchObject({
      body: { reason: 'Reference doesn’t match.' },
    });
  });

  it('opened from wrong account, the reason starts with it', async () => {
    api.booking = ellaSubmitted();
    mount(<CorrectionScreen />, {
      booking: '1046',
      reference: '501',
      reason: 'wrong-account',
    });
    expect(
      (await screen.findByLabelText('What needs correcting?')).props.value,
    ).toBe('Wrong recipient account. ');
  });

  it('a second rejection is warned about and asked about before it cancels the booking', async () => {
    api.post[REJECT] = () => ok({ data: proof({ status: 'rejected' }) });
    openProof(
      <CorrectionScreen />,
      ellaSubmitted({
        payment_review_state: {
          submitted_attempts: 1,
          rejected_attempts: 1,
          is_paused: true,
        },
      }),
    );
    expect(
      await screen.findByText('Sending this cancels the booking'),
    ).toBeOnTheScreen();
    fireEvent.changeText(
      screen.getByLabelText('What needs correcting?'),
      'Still no matching transfer',
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Reject and cancel booking' }),
    );
    expect(posts(REJECT)).toHaveLength(0);
    const decision = useDecisionStore.getState().decision;
    expect(decision).toMatchObject({
      title: 'Cancel this booking?',
      confirmLabel: 'Reject and cancel',
    });
    act(() => decision?.onConfirm());
    await waitFor(() => expect(posts(REJECT)).toHaveLength(1));
  });

  it('proof-correction refused: a proof already reviewed', async () => {
    api.post[REJECT] = fail(
      409,
      'Only submitted digital booking payments may be rejected.',
      'PAYMENT_INVALID_TRANSITION',
    );
    openProof(<CorrectionScreen />);
    fireEvent.changeText(
      await screen.findByLabelText('What needs correcting?'),
      'Wrong amount',
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Send correction request' }),
    );
    expect(
      await screen.findByText('This proof can’t be returned'),
    ).toBeOnTheScreen();
  });

  it('proof-returned: waiting for the corrected proof, with the reason sent and the server’s deadline', async () => {
    api.returned = proof({
      status: 'rejected',
      rejection_reason: 'The reference didn’t match.',
    });
    open(
      ellaDue({
        payment_review_state: {
          submitted_attempts: 0,
          rejected_attempts: 1,
          is_paused: false,
        },
        payment_correction_due_at: '2026-09-28T02:57:00Z',
      }),
    );
    expect(await screen.findByText('You told Ella')).toBeOnTheScreen();
    expect(
      await screen.findByText('“The reference didn’t match.”'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Still expecting')).toBeOnTheScreen();
    expect(api.GET).toHaveBeenCalledWith('/store-owner/payment-references', {
      params: { query: { booking_id: 1046, status: 'rejected', per_page: 1 } },
    });
  });

  it.each([
    [0, 'The payment window closed', 'Payment deadline passed'],
    [2, 'The corrected proof was rejected', 'Corrected proof rejected'],
  ])(
    'payment-deadline (%s rejections): released, evidence kept',
    async (rejected, title, reason) => {
      open(
        ellaDue({
          status: 'cancelled',
          cancellation_reason: 'payment_expired',
          payment_review_state: {
            submitted_attempts: 0,
            rejected_attempts: rejected,
            is_paused: false,
          },
        }),
      );
      expect(await screen.findByText(title)).toBeOnTheScreen();
      expect(screen.getByText(reason)).toBeOnTheScreen();
      expect(screen.getByText('3 spaces released')).toBeOnTheScreen();
      expect(screen.getByText('Evidence is kept')).toBeOnTheScreen();
    },
  );
});
