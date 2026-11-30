import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { requireOptionalNativeModule } from 'expo';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { getApiClient } from '@/lib/api-client';
import { ScanHubScreen } from '@/features/store-owner/scan/scan-hub-screen';
import { ScanCameraScreen } from '@/features/store-owner/scan/scan-camera-screen';
import { ClaimScreen } from '@/features/store-owner/scan/claim-screen';
import { WalkInScreen } from '@/features/store-owner/scan/walk-in-screen';
import { useScanSession } from '@/features/store-owner/scan/scan-session';
import { useAlertStore } from '@/stores/alert-store';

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
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { name: 'Maria Reyes' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: jest.fn(() => ({})),
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => jest.fn()), refresh: jest.fn() },
}));

/** The scanner: the test plays the camera by calling the read handler it was given. */
const mockCamera = {
  props: {} as {
    onBarcodeScanned?: (r: { data: string }) => void;
    enableTorch?: boolean;
  },
  permission: { granted: true, canAskAgain: true } as {
    granted: boolean;
    canAskAgain: boolean;
  } | null,
  request: jest.fn(),
};
jest.mock(
  'expo-camera',
  () => ({
    CameraView: (props: typeof mockCamera.props) => {
      mockCamera.props = props;
      return null;
    },
    useCameraPermissions: () => [
      mockCamera.permission,
      mockCamera.request,
      jest.fn(),
    ],
  }),
  { virtual: true },
);
const read = (data: string) =>
  act(() => mockCamera.props.onBarcodeScanned?.({ data }));

// --- fixtures -------------------------------------------------------------------------------

type Parcel = Record<string, unknown> & { id: number; status: string };
const parcel = (id: number, position: number, extra: Partial<Parcel> = {}) => ({
  id,
  position,
  courier_name: 'J&T Express',
  tracking_number: `JT10410${position}`,
  size_category: 'small',
  status: 'received',
  received_at: '2026-09-28T01:14:00Z',
  claimed_at: null as string | null,
  is_cod: false,
  cod_amount: null,
  ...extra,
});
const booking = (extra: Record<string, unknown> = {}) => ({
  id: 1041,
  booking_type: 'pre_scheduled',
  status: 'active',
  service_fee: '25.00',
  service_fee_payment_method: 'cash',
  currency: 'PHP',
  payment_due_at: null as string | null,
  completed_at: null,
  shopper: { id: 1, first_name: 'Paolo', last_initial: 'L.' },
  parcels: [parcel(11, 1)] as Parcel[],
  payment_obligations: [] as unknown[],
  ...extra,
});
const verification = (extra: Record<string, unknown> = {}) => ({
  id: 77,
  result: 'valid',
  booking_id: 1041,
  parcel_id: 11,
  parcel_status: 'received',
  verified_at: '2026-10-05T10:00:00Z',
  expires_at: '2026-10-05T10:02:00Z',
  completed_at: null,
  release_eligibility: { is_eligible: true, blocking_reasons: [] },
  ...extra,
});

// --- the API double -------------------------------------------------------------------------

const ok = (data: unknown, status = 200) => ({
  data,
  response: { ok: true, status },
});
const fail = (status: number, message: string, code?: string) => ({
  error: { message, errors: code ? { domain: [code] } : undefined },
  response: { ok: false, status, headers: new Map([['Retry-After', '42']]) },
});
type Reply = unknown | (() => unknown);
const api = {
  booking: booking() as ReturnType<typeof booking>,
  bookingReply: null as Reply,
  post: {} as Record<string, Reply>,
  GET: jest.fn(),
  POST: jest.fn(),
};
const answer = (reply: Reply) =>
  typeof reply === 'function' ? (reply as () => unknown)() : reply;

beforeEach(() => {
  jest.clearAllMocks();
  useAlertStore.setState({ message: '' });
  useScanSession.setState({ bookingQr: {}, verifications: {}, released: {} });
  mockCamera.props = {};
  mockCamera.permission = { granted: true, canAskAgain: true };
  jest.mocked(requireOptionalNativeModule).mockReturnValue({});
  api.booking = booking();
  api.bookingReply = null;
  api.post = {};
  api.GET.mockImplementation(async () =>
    api.bookingReply ? answer(api.bookingReply) : ok({ data: api.booking }),
  );
  api.POST.mockImplementation(async (path: string) => {
    if (!(path in api.post)) throw new Error(`Unexpected ${path}`);
    return answer(api.post[path]);
  });
  jest.mocked(getApiClient).mockReturnValue(api as never);
});

function mount(ui: React.ReactElement, params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}
const posts = (path: string) => api.POST.mock.calls.filter(([p]) => p === path);

const VERIFY = '/store-owner/claim-verifications';
const PREVIEW = '/store-owner/booking-acceptances';
const COMPLETE = '/store-owner/claim-verifications/{verification}/complete';
const ACCEPT = '/store-owner/bookings/{booking}/accept';
const DECLINE = '/store-owner/bookings/{booking}/decline';
const CASH = '/store-owner/bookings/{booking}/cash-confirmations';

// --- scan-hub -------------------------------------------------------------------------------

it('scan-hub: offers the two QR doors and opens the matching scanner', () => {
  mount(<ScanHubScreen />);
  expect(screen.getByText('A good handover starts here.')).toBeOnTheScreen();
  expect(screen.getByText('One scan. One parcel.')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Scan pickup QR' }));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/store-owner/scan/camera',
    params: { mode: 'claim' },
  });
  fireEvent.press(screen.getByRole('button', { name: 'Scan booking QR' }));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/store-owner/scan/camera',
    params: { mode: 'booking' },
  });
});

// --- the camera -----------------------------------------------------------------------------

describe('camera', () => {
  it('scan-claim: one read sends one verify, then opens the verified parcel', async () => {
    api.post[VERIFY] = ok({ data: verification() }, 201);
    mount(<ScanCameraScreen />, { mode: 'claim' });
    expect(
      screen.getByText('Pickup QR · Verifies one parcel'),
    ).toBeOnTheScreen();
    read('abotsari_claim:v1:abc');
    read('abotsari_claim:v1:abc');
    expect(
      await screen.findByLabelText('Checking with AbotSari'),
    ).toBeOnTheScreen();
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/store-owner/scan/claim/[verification]',
        params: { verification: 77 },
      }),
    );
    expect(posts(VERIFY)).toHaveLength(1);
    expect(posts(VERIFY)[0]?.[1]).toEqual({
      body: { qr_payload: 'abotsari_claim:v1:abc' },
    });
    expect(useScanSession.getState().verifications[77]?.parcel_id).toBe(11);
  });

  it('scan-invalid: a pickup code the server rejects says nothing was released, and scans again', async () => {
    api.post[VERIFY] = ok({ data: { result: 'invalid' } });
    mount(<ScanCameraScreen />, { mode: 'claim' });
    read('nope');
    expect(await screen.findByText('Let’s try a fresh code')).toBeOnTheScreen();
    expect(screen.getByText('No parcel has been released')).toBeOnTheScreen();
    expect(
      screen.getByText('Everything stays on your shelf.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Scan again' }));
    expect(
      screen.getByText('Point at the shopper’s pickup QR. One QR, one parcel.'),
    ).toBeOnTheScreen();
  });

  it('bad booking QR: its own copy, and Scan again stays in booking mode', async () => {
    api.post[PREVIEW] = ok({ data: { valid: false } });
    mount(<ScanCameraScreen />, { mode: 'booking' });
    read('abotsari_claim:v1:abc');
    expect(
      await screen.findByText('Booking QR can’t be used'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No booking has been accepted.')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Scan again' }));
    expect(
      screen.getByText('Booking QR · Opens a Walk-In request'),
    ).toBeOnTheScreen();
  });

  it('scan-booking: a valid preview keeps the QR in memory and opens the request', async () => {
    api.post[PREVIEW] = ok({
      data: {
        valid: true,
        booking_id: 1048,
        booking_type: 'walk_in',
        parcel_count: 1,
        service_fee: '25.00',
        currency: 'PHP',
      },
    });
    mount(<ScanCameraScreen />, { mode: 'booking' });
    read('abotsari_booking:v1:xyz');
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/store-owner/scan/walk-in/[booking]',
        params: { booking: 1048 },
      }),
    );
    expect(useScanSession.getState().bookingQr[1048]).toBe(
      'abotsari_booking:v1:xyz',
    );
  });

  it('rate limited: waits for the server’s Retry-After before scanning again', async () => {
    api.post[VERIFY] = fail(429, 'Too Many Attempts.');
    mount(<ScanCameraScreen />, { mode: 'claim' });
    read('abotsari_claim:v1:abc');
    expect(await screen.findByText('Give it a moment')).toBeOnTheScreen();
    expect(screen.getByText(/scan again in 4[12] seconds/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Scan again' })).toBeDisabled();
  });

  it('a dropped connection is not a verdict: the code was not checked', async () => {
    api.post[VERIFY] = () => Promise.reject(new TypeError('Network'));
    mount(<ScanCameraScreen />, { mode: 'claim' });
    read('abotsari_claim:v1:abc');
    expect(
      await screen.findByText('We couldn’t reach AbotSari'),
    ).toBeOnTheScreen();
    expect(screen.getByText('No parcel has been released.')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(NetInfo.refresh).toHaveBeenCalled();
  });

  it('scan-offline: no camera and no call while the phone is offline', () => {
    jest.mocked(NetInfo.addEventListener).mockImplementationOnce((listener) => {
      listener({ isConnected: false } as never);
      return jest.fn();
    });
    mount(<ScanCameraScreen />, { mode: 'claim' });
    expect(screen.getByText('No connection right now')).toBeOnTheScreen();
    expect(api.POST).not.toHaveBeenCalled();
  });

  it('scan-camera-denied: sends the owner to settings', () => {
    mockCamera.permission = { granted: false, canAskAgain: false };
    const settings = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined);
    mount(<ScanCameraScreen />, { mode: 'claim' });
    expect(screen.getByText('Let AbotSari see the QR')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Open phone settings' }),
    );
    expect(settings).toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Try scanning again' }));
    expect(mockCamera.request).toHaveBeenCalled();
  });

  it('an APK without the scanner says so instead of crashing', () => {
    jest.mocked(requireOptionalNativeModule).mockReturnValue(null);
    mount(<ScanCameraScreen />, { mode: 'claim' });
    expect(
      screen.getByText('Install the latest app to scan'),
    ).toBeOnTheScreen();
  });

  it('the Light toggle drives the torch', () => {
    mount(<ScanCameraScreen />, { mode: 'claim' });
    const light = screen.getByRole('switch', { name: 'Light' });
    expect(light).not.toBeChecked();
    fireEvent.press(light);
    expect(light).toBeChecked();
    expect(mockCamera.props.enableTorch).toBe(true);
  });
});

// --- verify and release ---------------------------------------------------------------------

const verified = (extra: Record<string, unknown> = {}) => {
  useScanSession.getState().keepVerification(verification(extra) as never);
  return mount(<ClaimScreen />, { verification: '77' });
};
const tickAndRelease = () => {
  fireEvent.press(
    screen.getByRole('checkbox', { name: 'Paolo L. is at your counter.' }),
  );
  fireEvent.press(screen.getByRole('checkbox', { name: /The label matches/ }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Confirm parcel release' }),
  );
};

describe('claim', () => {
  it('never flashes the multi-parcel "to go" page while a single release re-reads', async () => {
    api.post[COMPLETE] = ok({ data: verification({ result: 'completed' }) });
    verified();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue to hand over' }),
    );
    // The re-read after the release hangs until the test lets it answer.
    let reread: (value: unknown) => void = () => {};
    api.bookingReply = () =>
      new Promise((resolve) => {
        reread = resolve;
      });
    tickAndRelease();
    await waitFor(() => expect(posts(COMPLETE)).toHaveLength(1));
    await waitFor(() => expect(api.GET).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/^Scan parcel \d+ pickup QR$/)).toBeNull();
    expect(screen.queryByText(/still on your shelf/)).toBeNull();

    await act(async () =>
      reread(
        ok({
          data: booking({
            status: 'completed',
            parcels: [
              parcel(11, 1, {
                status: 'claimed',
                claimed_at: '2026-09-28T03:30:00Z',
              }),
            ],
          }),
        }),
      ),
    );
    expect(await screen.findByText('Hand it over now')).toBeOnTheScreen();
    expect(screen.queryByText(/^Scan parcel \d+ pickup QR$/)).toBeNull();
  });

  it('scan-single-verified → scan-release-single → released', async () => {
    api.post[COMPLETE] = () => {
      api.booking = booking({
        status: 'completed',
        parcels: [
          parcel(11, 1, {
            status: 'claimed',
            claimed_at: '2026-09-28T03:30:00Z',
          }),
        ],
      });
      return ok({ data: verification({ result: 'completed' }) });
    };
    verified();
    expect(
      await screen.findByText(
        'The QR is valid and nothing is left to pay for this parcel.',
      ),
    ).toBeOnTheScreen();
    // The sign and the ticket both name the shopper and the booking type.
    expect(screen.getAllByText('Paolo L.')).toHaveLength(2);
    expect(screen.getAllByText(/Pre-Scheduled/)).toHaveLength(2);
    expect(screen.getByText('JT104101')).toBeOnTheScreen();
    expect(screen.getByText('Verified')).toBeOnTheScreen();
    // The 2-minute window is the server's: this one has already run out, but the release stays
    // the server's call, so the button is not taken away.
    expect(screen.getByText('This scan has expired')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue to hand over' }),
    );

    // Gated on both attestations, which are never sent: the server is the release.
    const confirm = screen.getByRole('button', {
      name: 'Confirm parcel release',
    });
    expect(confirm).toBeDisabled();
    expect(screen.getByText('Tick both after checking.')).toBeOnTheScreen();
    tickAndRelease();

    expect(await screen.findByText('Hand it over now')).toBeOnTheScreen();
    expect(screen.getByText('Completed')).toBeOnTheScreen();
    expect(screen.getByText('Claimed')).toBeOnTheScreen();
    expect(posts(COMPLETE)).toHaveLength(1);
    const [, init] = posts(COMPLETE)[0] as [
      string,
      { params: { header: Record<string, string> } },
    ];
    expect(init.params.header['Idempotency-Key']).toMatch(/^owner-release-/);
    fireEvent.press(screen.getByRole('button', { name: 'Back to parcels' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/parcels');
    fireEvent.press(screen.getByRole('button', { name: 'Scan another QR' }));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/store-owner/scan/camera',
      params: { mode: 'claim' },
    });
  });

  it('verified but blocked: names what blocks it and offers no release', async () => {
    verified({
      release_eligibility: {
        is_eligible: false,
        blocking_reasons: [
          'outstanding_payment_obligation',
          'deferred_cod_reimbursement_required',
        ],
      },
    });
    expect(
      await screen.findByText('Verified, but not releasable yet'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'The shopper has not yet paid back the COD your store covered.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('No parcel has been released.')).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Continue to hand over' }),
    ).toBeNull();
    expect(screen.queryByText(/no outstanding obligations/)).toBeNull();
  });

  // A claim-settled On-Demand parcel whose COD the store fronted: the shopper owes it back, with
  // the premium and (until a claim pays it) the booking fee, all priced by the server.
  const deferredCod = (extra: Record<string, unknown> = {}) => ({
    status: 'paid_by_store',
    is_overdue: false,
    reimbursement_due_at: '2026-10-05T02:00:00Z',
    reimbursed_at: null as string | null,
    reimbursement_breakdown: {
      currency: 'PHP',
      principal_amount: '800.00',
      premium_rate: '3.00',
      options: [
        {
          payment_method: 'cash',
          conversion_fee: '0.00',
          premium_fee: '24.00',
          service_fee: '25.00',
          total_due: '849.00',
        },
      ],
      allocated_amount: '0.00',
      outstanding_amount: '800.00',
      is_satisfied: false,
      is_estimate: false,
    },
    ...extra,
  });
  const claimFee = (outstanding: string) => ({
    id: 5,
    parcel_id: null,
    type: 'service_fee',
    direction: 'inbound',
    due_stage: 'claim',
    payment_method: 'cash',
    amount: '25.00',
    allocated_amount: outstanding === '0.00' ? '25.00' : '0.00',
    outstanding_amount: outstanding,
    is_satisfied: outstanding === '0.00',
  });
  const REIMBURSE =
    '/store-owner/bookings/{booking}/parcels/{parcel}/deferred-cod/confirm-reimbursement';
  const CLAIM_FEE = '/store-owner/bookings/{booking}/claim-fee';
  const owing = () =>
    booking({
      booking_type: 'on_demand',
      parcels: [
        parcel(11, 1, {
          is_cod: true,
          cod_amount: '800.00',
          deferred_cod: deferredCod(),
        }),
      ],
      payment_obligations: [claimFee('25.00')],
    });
  const repaid = () =>
    booking({
      booking_type: 'on_demand',
      parcels: [
        parcel(11, 1, {
          is_cod: true,
          cod_amount: '800.00',
          deferred_cod: deferredCod({
            status: 'reimbursed',
            reimbursed_at: '2026-09-28T03:00:00Z',
          }),
        }),
      ],
      payment_obligations: [claimFee('0.00')],
    });
  const blockedOnCash = {
    release_eligibility: {
      is_eligible: false,
      blocking_reasons: [
        'outstanding_payment_obligation',
        'deferred_cod_reimbursement_required',
      ],
    },
  };

  it('collect-before-release: records the COD repayment, then releases on the same check', async () => {
    api.booking = owing();
    api.post[REIMBURSE] = () => {
      api.booking = repaid();
      return ok({ data: deferredCod({ status: 'reimbursed' }) });
    };
    api.post[COMPLETE] = () => {
      api.booking = booking({
        ...repaid(),
        status: 'completed',
        parcels: [
          parcel(11, 1, {
            status: 'claimed',
            claimed_at: '2026-09-28T03:30:00Z',
          }),
        ],
      });
      return ok({ data: verification({ result: 'completed' }) });
    };
    verified(blockedOnCash);

    // The turn band and the tag both say it.
    expect(await screen.findAllByText('Collect ₱849.00 in cash')).toHaveLength(
      2,
    );
    expect(screen.getByText('COD you paid the courier')).toBeOnTheScreen();
    expect(screen.getByText('Deferred COD premium, 3%')).toBeOnTheScreen();
    expect(screen.getByText('Cash to collect')).toBeOnTheScreen();
    expect(screen.getByText('No parcel has been released.')).toBeOnTheScreen();
    expect(screen.queryByText('Verified, but not releasable yet')).toBeNull();

    // The tick gates the confirmation and is never sent; the server prices the cash.
    const confirm = screen.getByRole('button', {
      name: 'Confirm cash received',
    });
    expect(confirm).toBeDisabled();
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'I received the full ₱849.00 in cash.',
      }),
    );
    fireEvent.press(confirm);

    expect(
      await screen.findByText(
        'Cash recorded: ₱849.00. You can release the parcel now.',
      ),
    ).toBeOnTheScreen();
    expect(posts(REIMBURSE)).toHaveLength(1);
    const [, init] = posts(REIMBURSE)[0] as [
      string,
      {
        params: {
          path: Record<string, number>;
          header: Record<string, string>;
        };
        body: unknown;
      },
    ];
    expect(init.body).toEqual({ payment_method: 'cash' });
    expect(init.params.path).toEqual({ booking: 1041, parcel: 11 });
    expect(init.params.header['Idempotency-Key']).toMatch(/^owner-reimburse-/);

    tickAndRelease();
    expect(await screen.findByText('Hand it over now')).toBeOnTheScreen();
    expect(posts(COMPLETE)).toHaveLength(1);
  });

  it('collect-fee: a prepaid parcel claimed first records the booking fee alone', async () => {
    api.booking = booking({
      booking_type: 'on_demand',
      payment_obligations: [claimFee('25.00')],
    });
    api.post[CLAIM_FEE] = () => {
      api.booking = booking({
        booking_type: 'on_demand',
        payment_obligations: [claimFee('0.00')],
      });
      return ok({ data: api.booking });
    };
    verified({
      release_eligibility: {
        is_eligible: false,
        blocking_reasons: ['outstanding_payment_obligation'],
      },
    });

    expect(await screen.findAllByText('Collect ₱25.00 in cash')).toHaveLength(
      2,
    );
    expect(screen.getByText('Parcel fee')).toBeOnTheScreen();
    expect(screen.queryByText('Cash to collect')).toBeNull();
    fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'I received the full ₱25.00 in cash.',
      }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm cash received' }),
    );
    expect(
      await screen.findByText(
        'Cash recorded: ₱25.00. You can release the parcel now.',
      ),
    ).toBeOnTheScreen();
    expect(posts(CLAIM_FEE)).toHaveLength(1);
    expect(posts(REIMBURSE)).toHaveLength(0);
  });

  it('a dropped connection on the cash re-reads the booking and never re-sends', async () => {
    api.booking = owing();
    api.post[REIMBURSE] = () => Promise.reject(new TypeError('Network'));
    verified(blockedOnCash);
    fireEvent.press(
      await screen.findByRole('checkbox', {
        name: 'I received the full ₱849.00 in cash.',
      }),
    );
    // The re-read finds the repayment landed, so the handover opens without a second send.
    api.booking = repaid();
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm cash received' }),
    );
    expect(
      await screen.findByText(
        'Cash recorded: ₱849.00. You can release the parcel now.',
      ),
    ).toBeOnTheScreen();
    expect(posts(REIMBURSE)).toHaveLength(1);
  });

  it('expired verification: the 409 asks for a fresh scan', async () => {
    api.post[COMPLETE] = fail(
      409,
      'The claim verification expired.',
      'CLAIM_VERIFICATION_EXPIRED',
    );
    verified();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue to hand over' }),
    );
    tickAndRelease();
    expect(await screen.findByText('This check has expired')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Scan pickup QR again' }),
    );
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/store-owner/scan/camera',
      params: { mode: 'claim' },
    });
    fireEvent.press(screen.getByRole('button', { name: 'Back to parcels' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/parcels');
  });

  it.each([
    [
      'COURIER_SETTLEMENT_REQUIRED',
      'The COD paid to the courier is not settled yet.',
    ],
    ['SERVICE_FEE_PAYMENT_REQUIRED', 'The service fee is not confirmed yet.'],
    [
      'DEFERRED_COD_REIMBURSEMENT_REQUIRED',
      'The shopper has not yet paid back the COD your store covered.',
    ],
    [
      'CLAIM_RELEASE_INELIGIBLE',
      'A payment on this booking still blocks the release.',
    ],
  ])('a refusal at release (%s) names its reason', async (code, reason) => {
    api.post[COMPLETE] = fail(
      409,
      'The parcel is not eligible for release.',
      code,
    );
    verified();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue to hand over' }),
    );
    tickAndRelease();
    expect(await screen.findByText(reason)).toBeOnTheScreen();
    expect(screen.getByText('No parcel has been released.')).toBeOnTheScreen();
  });

  it('a release still running under its key is not a refusal: it reads the status', async () => {
    api.post[COMPLETE] = fail(
      409,
      'This request is already being processed.',
      'IDEMPOTENCY_IN_PROGRESS',
    );
    verified();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue to hand over' }),
    );
    tickAndRelease();
    expect(
      await screen.findByText('We don’t know yet if it was released'),
    ).toBeOnTheScreen();
    expect(posts(COMPLETE)).toHaveLength(1);
  });

  it('unknown release result: refreshes the parcel, never re-sends', async () => {
    api.post[COMPLETE] = () => Promise.reject(new TypeError('Network'));
    verified();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue to hand over' }),
    );
    tickAndRelease();
    expect(
      await screen.findByText('We don’t know yet if it was released'),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Confirm parcel release' }),
    ).toBeNull();

    api.booking = booking({
      status: 'completed',
      parcels: [
        parcel(11, 1, {
          status: 'claimed',
          claimed_at: '2026-09-28T03:30:00Z',
        }),
      ],
    });
    fireEvent.press(screen.getByRole('button', { name: 'Refresh status' }));
    expect(await screen.findByText('Hand it over now')).toBeOnTheScreen();
    expect(posts(COMPLETE)).toHaveLength(1);
  });

  it('a failed status read is not an answer: it stays on the unknown page', async () => {
    api.post[COMPLETE] = () => Promise.reject(new TypeError('Network'));
    verified();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue to hand over' }),
    );
    tickAndRelease();
    const refresh = await screen.findByRole('button', {
      name: 'Refresh status',
    });
    api.bookingReply = fail(503, 'Service unavailable.');
    fireEvent.press(refresh);
    expect(
      await screen.findByText(
        'Something went wrong on our side. Try again in a moment.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('We don’t know yet if it was released'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/has no record of this release/)).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Confirm parcel release' }),
    ).toBeNull();
  });

  it('unknown, then still held: confirming again replays the same key', async () => {
    api.post[COMPLETE] = () => Promise.reject(new TypeError('Network'));
    verified();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Continue to hand over' }),
    );
    tickAndRelease();
    fireEvent.press(
      await screen.findByRole('button', { name: 'Refresh status' }),
    );
    expect(
      await screen.findByText(/AbotSari has no record of this release/),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm parcel release' }),
    );
    await waitFor(() => expect(posts(COMPLETE)).toHaveLength(2));
    const keys = posts(COMPLETE).map(
      ([, init]) =>
        (init as { params: { header: Record<string, string> } }).params.header[
          'Idempotency-Key'
        ],
    );
    expect(keys[0]).toBe(keys[1]);
  });

  const three = (status: string[], claimedAt: (string | null)[] = []) =>
    booking({
      id: 1043,
      booking_type: 'walk_in',
      shopper: { id: 2, first_name: 'Ana', last_initial: 'R.' },
      parcels: status.map((s, i) =>
        parcel(21 + i, i + 1, { status: s, claimed_at: claimedAt[i] ?? null }),
      ),
    });

  it('scan-bulk-verified → released-one-of-three', async () => {
    api.booking = three(['received', 'received', 'received']);
    api.post[COMPLETE] = () => {
      api.booking = three(
        ['claimed', 'received', 'received'],
        ['2026-09-28T03:30:00Z'],
      );
      return ok({ data: verification({ result: 'completed', parcel_id: 21 }) });
    };
    verified({ booking_id: 1043, parcel_id: 21 });
    expect(
      await screen.findByText('Hand over parcel 1 only'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/The other 2 parcels need their own pickup scans\.$/),
    ).toBeOnTheScreen();
    expect(screen.getByText('Verified')).toBeOnTheScreen();
    expect(screen.getAllByText('Scan required')).toHaveLength(2);
    fireEvent.press(
      screen.getByRole('button', { name: 'Continue to hand over parcel 1' }),
    );
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'Ana R. is at your counter.' }),
    );
    fireEvent.press(
      screen.getByRole('checkbox', { name: /The label matches/ }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm parcel release' }),
    );
    expect(await screen.findByText('Hand parcel 1 over now')).toBeOnTheScreen();
    expect(
      screen.getByText('Claimed 1 of 3. 2 are still on your shelf.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Your shelf: 2 of 3 still here'),
    ).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Scan parcel 2 pickup QR' }),
    );
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/store-owner/scan/camera',
      params: { mode: 'claim' },
    });
  });

  it('released-bulk: one release time per parcel', async () => {
    const times = [
      '2026-09-28T03:10:00Z',
      '2026-09-28T03:20:00Z',
      '2026-09-28T03:30:00Z',
    ];
    api.booking = three(['claimed', 'claimed', 'received'], times.slice(0, 2));
    api.post[COMPLETE] = () => {
      api.booking = {
        ...three(['claimed', 'claimed', 'claimed'], times),
        status: 'completed',
      };
      return ok({ data: verification({ result: 'completed', parcel_id: 23 }) });
    };
    verified({ booking_id: 1043, parcel_id: 23 });
    fireEvent.press(
      await screen.findByRole('button', {
        name: 'Continue to hand over parcel 3',
      }),
    );
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'Ana R. is at your counter.' }),
    );
    fireEvent.press(
      screen.getByRole('checkbox', { name: /The label matches/ }),
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'Confirm parcel release' }),
    );
    expect(await screen.findByText('All 3 handed over')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Your shelf: 3 of 3 claimed'),
    ).toBeOnTheScreen();
    // Each box left at its own time: the shelf keeps one claimed tag per parcel.
    for (const time of ['11:10', '11:20', '11:30'])
      expect(
        screen.getByText(time, { includeHiddenElements: true }),
      ).toBeOnTheScreen();
  });

  it('an unknown parcel status reads as unavailable, never as held or released', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    api.booking = booking({ parcels: [parcel(11, 1, { status: 'lost' })] });
    verified();
    expect(await screen.findByText('Status unavailable')).toBeOnTheScreen();
    expect(screen.queryByText('Received')).toBeNull();
  });

  it('the scan’s 2-minute window counts down from the server’s own times', async () => {
    const now = Date.now();
    verified({
      verified_at: new Date(now - 18_000).toISOString(),
      expires_at: new Date(now + 102_000).toISOString(),
    });
    expect(
      await screen.findByText(/^1m \d+s left on this scan$/),
    ).toBeOnTheScreen();
    expect(screen.getByRole('timer')).toBeOnTheScreen();
  });

  it('a lost check asks for a fresh scan', () => {
    mount(<ClaimScreen />, { verification: '999' });
    expect(screen.getByText('This check is no longer open')).toBeOnTheScreen();
  });

  it('a booking that fails to load offers a reload', async () => {
    api.bookingReply = fail(500, 'Server error.');
    verified();
    expect(
      await screen.findByText('This booking could not load'),
    ).toBeOnTheScreen();
    api.bookingReply = null;
    fireEvent.press(screen.getByRole('button', { name: 'Reload booking' }));
    expect(
      await screen.findByText(
        'The QR is valid and nothing is left to pay for this parcel.',
      ),
    ).toBeOnTheScreen();
  });
});

// --- Walk-In ---------------------------------------------------------------------------------

const walkIn = (extra: Record<string, unknown> = {}) =>
  booking({
    id: 1048,
    booking_type: 'walk_in',
    status: 'pending',
    shopper: { id: 3, first_name: 'Mia', last_initial: 'T.' },
    parcels: [parcel(31, 1, { status: 'pending', tracking_number: null })],
    ...extra,
  });
const due = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const cashOwed = {
  status: 'payment_required',
  payment_due_at: due(20),
  payment_obligations: [
    {
      direction: 'inbound',
      due_stage: 'activation',
      payment_method: 'cash',
      outstanding_amount: '25.00',
    },
  ],
};
const openWalkIn = (qr: string | null = 'abotsari_booking:v1:xyz') => {
  if (qr) useScanSession.getState().keepBookingQr(1048, qr);
  return mount(<WalkInScreen />, { booking: '1048' });
};

// Reviewing, accepting, declining and the cash are the booking flow's screens; their tests moved
// to owner-booking-flow.test.tsx with them. Scan keeps scan-found.
describe('walk-in', () => {
  it('scan-found shows the request, then opens the booking flow to review it', async () => {
    api.booking = walkIn();
    openWalkIn();
    expect(await screen.findByText('Ready to review')).toBeOnTheScreen();
    expect(screen.getByText('Mia T.')).toBeOnTheScreen();
    expect(screen.getByText('Walk-In')).toBeOnTheScreen();
    expect(screen.getByText('Awaiting arrival')).toBeOnTheScreen();
    expect(screen.getByText('Not provided')).toBeOnTheScreen();
    expect(screen.getByText('₱25.00')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Review Walk-In booking' }),
    );
    expect(router.push).toHaveBeenCalledWith('/store-owner/booking/1048');
    expect(posts(ACCEPT)).toHaveLength(0);
  });

  it.each([
    ['decided', walkIn(cashOwed), 'abotsari_booking:v1:xyz'],
    ['missing its QR', walkIn(), null],
  ])('hands a booking %s to the booking flow', async (_, b, qr) => {
    api.booking = b;
    openWalkIn(qr);
    await waitFor(() =>
      expect(mockRedirect).toHaveBeenCalledWith('/store-owner/booking/1048'),
    );
  });

  it('a booking that fails to load offers a reload', async () => {
    api.bookingReply = fail(500, 'Server error.');
    openWalkIn();
    expect(
      await screen.findByText('This booking could not load'),
    ).toBeOnTheScreen();
  });
});
