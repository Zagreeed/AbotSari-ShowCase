import NetInfo from '@react-native-community/netinfo';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { AppState } from 'react-native';
import { OwnerBookingsScreen } from '@/features/store-owner/owner-bookings-screen';
import { getApiClient } from '@/lib/api-client';
import { useAlertStore } from '@/stores/alert-store';

jest.mock('expo-router', () => ({
  Redirect: () => null,
  router: { push: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { name: 'Maria Reyes' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));

const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
const none = { parcels: [], totals: { digital_due: '0.00' } };
const booking = (over: Record<string, unknown>) => ({
  status: 'pending',
  service_fee: '25.00',
  service_fee_payment_method: 'gcash',
  response_deadline_at: null,
  payment_deadline_at: null,
  decision_requires_booking_qr: false,
  open_payment_references: [],
  payment_breakdown: none,
  parcels: [{ position: 1, size_category: 'small', courier_name: null }],
  ...over,
});
const parcel = (over: Record<string, unknown> = {}) => ({
  position: 1,
  size_category: 'small',
  courier_name: null,
  ...over,
});
const reference = (over: Record<string, unknown>) => ({
  id: 1,
  payment_method: 'gcash',
  status: 'submitted',
  amount: '0.00',
  expected_amount: '0.00',
  proof_available: true,
  submitted_at: minutes(-5),
  ...over,
});

const juan = booking({
  id: 1042,
  booking_type: 'on_demand',
  service_fee_payment_method: 'cash',
  response_deadline_at: minutes(8),
  shopper: { first_name: 'Juan', last_initial: 'S.' },
  parcels: [
    parcel({
      courier_name: 'J&T Express',
      deferred_cod: { cod_amount: '650.00' },
    }),
  ],
});
const ellaRequest = booking({
  id: 1047,
  booking_type: 'pre_scheduled',
  service_fee: '75.00',
  shopper: { first_name: 'Ella', last_initial: 'V.' },
  parcels: [parcel(), parcel({ position: 2 }), parcel({ position: 3 })],
  payment_breakdown: {
    parcels: [
      { digital_cod_amount: '650.00', digital_payment_provider: 'gcash' },
    ],
    totals: { digital_due: '725.00' },
  },
});
const ellaProof = booking({
  id: 1046,
  status: 'payment_required',
  booking_type: 'pre_scheduled',
  shopper: { first_name: 'Ella', last_initial: 'V.' },
  parcels: [parcel(), parcel({ position: 2 }), parcel({ position: 3 })],
  open_payment_references: [
    reference({ id: 7, amount: '738.00', expected_amount: '738.00' }),
  ],
});
const bea = booking({
  id: 1039,
  status: 'payment_required',
  booking_type: 'pre_scheduled',
  service_fee_payment_method: 'maya',
  shopper: { first_name: 'Bea', last_initial: 'S.' },
  open_payment_references: [
    reference({
      id: 8,
      payment_method: 'maya',
      expected_amount: '25.00',
      proof_available: false,
    }),
  ],
});
const liza = booking({
  id: 1044,
  status: 'payment_required',
  booking_type: 'pre_scheduled',
  payment_deadline_at: '2026-09-28T02:42:00+00:00',
  shopper: { first_name: 'Liza', last_initial: 'R.' },
  parcels: [parcel(), parcel({ position: 2 })],
  payment_outstanding: [{ payment_method: 'gcash', amount: '50.00' }],
});
const rosa = booking({
  id: 1050,
  status: 'payment_required',
  booking_type: 'walk_in',
  service_fee_payment_method: 'cash',
  payment_deadline_at: minutes(25),
  payment_outstanding: [{ payment_method: 'cash', amount: '25.00' }],
  shopper: { first_name: 'Rosa', last_initial: 'L.' },
  open_payment_references: [
    reference({
      id: 9,
      payment_method: 'cash',
      status: 'cash_due',
      expected_amount: '25.00',
      proof_available: false,
    }),
  ],
});

type Rows = Record<string, unknown[]>;
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const fail = () => ({
  error: { message: 'Server error.' },
  response: { ok: false, status: 500 },
});
const page = (data: unknown[], current = 1, last = 1, total = data.length) =>
  ok({ data, meta: { current_page: current, last_page: last, total } });

/** Serves the two Bookings lists by status; `pending` and `payment_required` default to the mock's rows. */
function serve(
  rows: Rows = {
    pending: [juan, ellaRequest],
    payment_required: [ellaProof, bea, liza, rosa],
  },
  failing = false,
) {
  const GET = jest.fn(
    async (
      path: string,
      init: { params: { query: { status: string; page?: number } } },
    ) => {
      if (path !== '/store-owner/bookings')
        throw new Error(`Unexpected ${path}`);
      if (failing) return fail();
      return page(rows[init.params.query.status] ?? []);
    },
  );
  jest.mocked(getApiClient).mockReturnValue({ GET } as never);
  return GET;
}

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <OwnerBookingsScreen />
    </QueryClientProvider>,
  );
  return client;
}

const offline = () =>
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    (listener as (s: object) => void)({
      isConnected: false,
      isInternetReachable: false,
    });
    return jest.fn();
  });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  useAlertStore.setState({ message: '' });
  (AppState as unknown as { currentState: string }).currentState = 'active';
});

it('lists requests with the server counts, deadline first, and the reply window', async () => {
  const GET = serve();
  mount();
  expect(await screen.findByText('Juan S.')).toBeOnTheScreen();
  expect(GET).toHaveBeenCalledWith('/store-owner/bookings', {
    params: {
      query: {
        status: 'pending',
        sort: 'deadline',
        page: 1,
        // A Walk-In is decided by scanning its QR at the counter, never from Requests.
        exclude_booking_type: 'walk_in',
      },
    },
  });
  expect(screen.getByRole('tab', { name: 'Requests, 2' })).toBeSelected();
  expect(
    await screen.findByRole('tab', { name: 'Payments, 4' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('On-Demand requests need your decision first.'),
  ).toBeOnTheScreen();
  expect(screen.getByText(/^Reply in [78]m/)).toBeOnTheScreen();
  expect(screen.getByText('Requested advance')).toBeOnTheScreen();
  expect(screen.getByText('₱650.00')).toBeOnTheScreen();
  expect(screen.getByText('1 small · J&T Express')).toBeOnTheScreen();
  // Ella's request: three parcels, a GCash fee and the COD she prefunds.
  expect(screen.getByLabelText('3 parcels')).toBeOnTheScreen();
  expect(screen.getByText('Parcel fees')).toBeOnTheScreen();
  expect(screen.getByText('GCash')).toBeOnTheScreen();
  expect(screen.getByText('Includes ₱650.00 COD funding.')).toBeOnTheScreen();

  fireEvent.press(
    screen.getByRole('button', { name: "Review Juan's request" }),
  );
  expect(router.push).toHaveBeenCalledWith('/store-owner/booking/1042');
});

it('splits payments into receipts to verify and bookings still waiting', async () => {
  serve();
  mount();
  fireEvent.press(await screen.findByRole('tab', { name: 'Payments, 4' }));
  expect(await screen.findByText('Ready to verify')).toBeOnTheScreen();
  expect(screen.getByText(/^Check your wallet first\. /)).toBeOnTheScreen();
  expect(
    screen.getByRole('button', {
      name: 'Ella V., GCash, expected ₱738.00, Proof submitted, Verify payment',
    }),
  ).toBeOnTheScreen();
  // A receipt sent as a reference number only is not called a proof.
  expect(
    screen.getByRole('button', {
      name: 'Bea S., Maya, expected ₱25.00, Reference submitted, Verify payment',
    }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Waiting for shopper')).toBeOnTheScreen();
  expect(screen.getByText('No proof yet')).toBeOnTheScreen();
  expect(screen.getByText(/^Payment deadline .*10:42/)).toBeOnTheScreen();
  expect(screen.getByText('Cash at counter')).toBeOnTheScreen();
  expect(screen.getByText('Cash')).toBeOnTheScreen();

  // A card opens its booking, which routes a submitted receipt straight to its proof review.
  fireEvent.press(screen.getByText('Ella V.'));
  expect(router.push).toHaveBeenCalledWith('/store-owner/booking/1046');
});

it('shows an empty Requests tab with a way home', async () => {
  serve({ pending: [], payment_required: [] });
  mount();
  expect(await screen.findByText('No requests right now')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Requests, 0' })).toBeOnTheScreen();
  expect(screen.getByText('A little breathing room.')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Go to Home' }));
  expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/home');
});

it('shows an empty Payments tab', async () => {
  serve({ pending: [juan], payment_required: [] });
  mount();
  fireEvent.press(await screen.findByRole('tab', { name: 'Payments, 0' }));
  expect(await screen.findByText('All payments checked')).toBeOnTheScreen();
});

it('opens on Payments when Earnings sends the owner to confirm payments', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({ tab: 'payments' });
  serve({ pending: [juan], payment_required: [] });
  mount();
  expect(await screen.findByText('All payments checked')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Payments, 0' })).toBeSelected();
});

it('holds a skeleton, and no count, while the lists first load', async () => {
  jest.mocked(getApiClient).mockReturnValue({
    GET: jest.fn(() => new Promise(() => {})),
  } as never);
  mount();
  expect(await screen.findByLabelText('Loading bookings')).toBeOnTheScreen();
  expect(
    screen.getByRole('tab', { name: 'Requests, loading' }),
  ).toBeOnTheScreen();
});

it('says the list did not load, never a zero count, and tries again', async () => {
  const GET = serve(undefined, true);
  mount();
  expect(await screen.findByText("Bookings didn't load")).toBeOnTheScreen();
  expect(
    screen.getByRole('tab', { name: 'Requests, count not loaded' }),
  ).toBeOnTheScreen();
  serve();
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Juan S.')).toBeOnTheScreen();
  expect(GET).toHaveBeenCalled();
});

it('keeps the list when a refresh fails, and retries on request', async () => {
  serve();
  const client = mount();
  expect(await screen.findByText('Juan S.')).toBeOnTheScreen();
  serve(undefined, true);
  await act(() => client.refetchQueries());
  expect(
    await screen.findByText(
      /^Couldn't refresh bookings\. Showing what loaded at/,
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText('Juan S.')).toBeOnTheScreen();
  serve();
  fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() =>
    expect(screen.queryByText(/^Couldn't refresh bookings/)).toBeNull(),
  );
});

it('reads offline from the last list, with every control off', async () => {
  offline();
  serve();
  mount();
  expect(await screen.findByText('Juan S.')).toBeOnTheScreen();
  // Offline is a strip under the awning, with the time of the last read.
  expect(
    screen.getByText(/^Offline.*Accepting and verifying need a connection\.$/),
  ).toBeOnTheScreen();
  // Offline the band states the server deadline rather than counting it down.
  expect(screen.getByText(/^Reply by /)).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: "Review Juan's request" }),
  ).toBeDisabled();
  fireEvent.press(screen.getByRole('tab', { name: 'Payments, 4' }));
  expect(
    await screen.findByText(/Confirming payments needs a connection\.$/),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^Ella V\./ })).toBeDisabled();
});

it('pages through a long list', async () => {
  const extra = booking({
    id: 2000,
    booking_type: 'pre_scheduled',
    shopper: { first_name: 'Nora', last_initial: 'D.' },
  });
  jest.mocked(getApiClient).mockReturnValue({
    GET: jest.fn(
      async (
        _: string,
        init: { params: { query: { status: string; page: number } } },
      ) =>
        init.params.query.status !== 'pending'
          ? page([])
          : init.params.query.page === 1
            ? page([juan], 1, 2, 2)
            : page([extra], 2, 2, 2),
    ),
  } as never);
  mount();
  expect(await screen.findByText('Juan S.')).toBeOnTheScreen();
  expect(screen.queryByText('Nora D.')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Show more bookings' }));
  expect(await screen.findByText('Nora D.')).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', { name: 'Show more bookings' }),
  ).toBeNull();
});

it('keeps the loaded rows when the next page fails, and says so', async () => {
  jest.mocked(getApiClient).mockReturnValue({
    GET: jest.fn(
      async (
        _: string,
        init: { params: { query: { status: string; page: number } } },
      ) =>
        init.params.query.status !== 'pending'
          ? page([])
          : init.params.query.page === 1
            ? page([juan], 1, 2, 2)
            : fail(),
    ),
  } as never);
  mount();
  fireEvent.press(
    await screen.findByRole('button', { name: 'Show more bookings' }),
  );
  expect(
    await screen.findByText(
      "More bookings didn't load. Press Show more to try again.",
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText('Juan S.')).toBeOnTheScreen();
  expect(screen.queryByText(/^Couldn't refresh/)).toBeNull();
});

it('shows what a ready booking still owes besides its receipt, with the running deadline', async () => {
  const mixed = booking({
    id: 1060,
    status: 'payment_required',
    booking_type: 'pre_scheduled',
    payment_deadline_at: '2026-09-28T02:42:00+00:00',
    shopper: { first_name: 'Nina', last_initial: 'P.' },
    open_payment_references: [reference({ id: 11, expected_amount: '650.00' })],
    payment_outstanding: [
      { payment_method: 'gcash', amount: '650.00' },
      { payment_method: 'cash', amount: '25.00' },
    ],
  });
  serve({ pending: [], payment_required: [mixed] });
  mount();
  fireEvent.press(await screen.findByRole('tab', { name: 'Payments, 1' }));
  expect(await screen.findByText('Cash ₱25.00 still due')).toBeOnTheScreen();
  expect(screen.getByText(/^Payment deadline .*10:42/)).toBeOnTheScreen();
  expect(
    screen.getByRole('button', {
      name: /^Nina P\., GCash, expected ₱650\.00, Proof submitted, Cash ₱25\.00 still due, Payment deadline/,
    }),
  ).toBeOnTheScreen();
});
