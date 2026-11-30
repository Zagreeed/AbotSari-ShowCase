import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { getApiClient } from '@/lib/api-client';
import { OwnerHomeScreen } from '@/features/store-owner/owner-home-screen';
import { router } from 'expo-router';
import { useAlertStore } from '@/stores/alert-store';

jest.mock('expo-router', () => ({
  Redirect: () => null,
  router: { push: jest.fn(), dismissTo: jest.fn() },
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({ actor: 'store-owner', user: { name: 'Maria Reyes' } }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));

type Responses = Record<string, unknown>;
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const fail = (status: number, message = 'Server error.') => ({
  error: { message },
  response: { ok: false, status },
});

const base = {
  dashboard: { pending_requests: 0, pending_parcels: 3, held_parcels: 4 },
  availability: {
    store_id: 1,
    max_parcel_capacity: 20,
    held_parcels: 4,
    reserved_parcels: 10,
    is_bookable: true,
    unavailable_reasons: [] as string[],
    credit_balance: 16,
    reserved_credits: 10,
    available_credits: 6,
  },
  settings: { operating_hours: [] },
  payments: 0,
  onDemand: [] as unknown[],
  active: [
    {
      id: 1,
      shopper: { first_name: 'Ana', last_initial: 'R.' },
      parcels: [
        { status: 'received' },
        { status: 'received' },
        { status: 'received' },
      ],
    },
  ],
  earnings: { total: '425.00', currency: 'PHP', completed_parcels: 12 },
};

/** Serves each endpoint Home reads, by path, from `base` with per-test overrides. */
function serve(over: Partial<typeof base> = {}, failures: Responses = {}) {
  const data = { ...base, ...over };
  jest.mocked(getApiClient).mockReturnValue({
    GET: jest.fn(
      async (
        path: string,
        init?: { params?: { query?: { status?: string } } },
      ) => {
        if (failures[path]) return failures[path];
        switch (path) {
          case '/store-owner/dashboard/summary':
            return ok({ data: data.dashboard });
          case '/store-owner/store/availability':
            return ok({ data: data.availability });
          case '/store-owner/store/settings':
            return ok({ data: data.settings });
          case '/store-owner/payment-references':
            return ok({ data: [], meta: { total: data.payments } });
          case '/store-owner/bookings':
            return ok({
              data:
                init?.params?.query?.status === 'active'
                  ? data.active
                  : data.onDemand,
            });
          case '/store-owner/earnings':
            return ok({ data: data.earnings });
          case '/store-owner/store-application':
            return fail(404, 'No query results for model.');
          case '/me':
            return ok({
              data: { store_owner_profile: { id: 1, welcome_credits: 7 } },
            });
        }
        throw new Error(`Unexpected ${path}`);
      },
    ),
  } as never);
}

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <OwnerHomeScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useAlertStore.setState({ message: '' });
  (AppState as unknown as { currentState: string }).currentState = 'active';
});

it('says all caught up only when every count it rests on is zero', async () => {
  serve({
    dashboard: {
      pending_requests: 0,
      pending_parcels: 0,
      held_parcels: 0,
      payment_required_bookings: 0,
    } as typeof base.dashboard,
  });
  mount();
  expect(await screen.findByText("You're all caught up")).toBeOnTheScreen();
});

it('draws the store, its tallies and groups, with no lead while parcels are in', async () => {
  serve();
  mount();
  expect(await screen.findByText('Open for bookings')).toBeOnTheScreen();
  // Parcels arriving and on the shelf are work: Home never claims "all caught up" over them.
  expect(screen.queryByText("You're all caught up")).toBeNull();
  expect(screen.getByLabelText('3 parcels arriving')).toBeOnTheScreen();
  expect(screen.getByLabelText('4 ready for pickup')).toBeOnTheScreen();
  // The shelf card names who can collect, and how many boxes are on the shelf for them.
  expect(screen.getByText('3 parcels ready')).toBeOnTheScreen();
  expect(screen.getByText('₱425.00')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/^6 parcel credits available, 10 reserved/),
  ).toBeOnTheScreen();
});

it('counts requests without inventing a deadline for them', async () => {
  serve({ dashboard: { ...base.dashboard, pending_requests: 2 }, payments: 1 });
  mount();
  expect(
    await screen.findByText('2 requests are waiting for your answer'),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/to respond/)).toBeNull();
  expect(
    await screen.findByLabelText('1 payments to verify'),
  ).toBeOnTheScreen();
});

it('leads with a live On-Demand request and its server deadline', async () => {
  serve({
    dashboard: { ...base.dashboard, pending_requests: 1 },
    onDemand: [
      {
        id: 9,
        status: 'pending',
        response_deadline_at: new Date(
          Date.now() + 6 * 60_000 + 42_000,
        ).toISOString(),
        shopper: { first_name: 'Juan', last_initial: 'S.' },
        parcels: [
          { status: 'pending', deferred_cod: { cod_amount: '650.00' } },
        ],
      },
    ],
  });
  mount();
  expect(
    await screen.findByLabelText(/^6m 4\ds to respond$/),
  ).toBeOnTheScreen();
  expect(screen.getByText('Juan S.')).toBeOnTheScreen();
  expect(
    screen.getByText('1 parcel · Deferred COD requested'),
  ).toBeOnTheScreen();
  expect(screen.getByText('₱650.00')).toBeOnTheScreen();
  expect(screen.getByText('to advance')).toBeOnTheScreen();
  // request-urgent: the booking review with the reply clock as its hero.
  fireEvent.press(
    screen.getByRole('button', { name: 'Review urgent request' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/store-owner/booking/[booking]',
    params: { booking: 9, urgent: '1' },
  });
});

it.each([
  [['capacity_full'], 'At full capacity', 'Your store is full'],
  [
    ['parcel_credits_exhausted'],
    'Out of parcel credits',
    "You're out of parcel credits",
  ],
  [['listing_inactive'], 'New bookings paused', 'New bookings are paused'],
])('explains %j from the server', async (reasons, sign, title) => {
  serve({
    availability: {
      ...base.availability,
      is_bookable: false,
      unavailable_reasons: reasons,
    },
  });
  mount();
  expect(await screen.findByText(title)).toBeOnTheScreen();
  expect(screen.getByText(sign)).toBeOnTheScreen();
});

it('follows the application when there is no approved store, leading with the server credit count', async () => {
  serve({}, { '/store-owner/store/availability': fail(404, 'Not found.') });
  mount();
  expect(
    await screen.findByText('Your neighbourhood pickup point starts here.'),
  ).toBeOnTheScreen();
  expect(
    await screen.findByLabelText(
      '7 free parcel credits. Granted once when your store is approved.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Register my store' }),
  ).toBeOnTheScreen();
});

it('keeps the application Home, and its map, mounted while a poll re-reads the 404', async () => {
  const failures: Responses = {
    '/store-owner/dashboard/summary': fail(404, 'Not found.'),
  };
  serve({}, failures);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <OwnerHomeScreen />
    </QueryClientProvider>,
  );
  const welcome = 'Your neighbourhood pickup point starts here.';
  expect(await screen.findByText(welcome)).toBeOnTheScreen();
  // The next read never answers: the query is pending again, with its error cleared.
  failures['/store-owner/dashboard/summary'] = new Promise(() => {}) as never;
  await act(async () => {
    void client.refetchQueries({ queryKey: ['store-owner', 'dashboard'] });
  });
  expect(screen.getByText(welcome)).toBeOnTheScreen();
});

it('leads an approved store with no saved hours into setup', async () => {
  serve();
  mount();
  expect(await screen.findByText('Your store is approved')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Finish store setup' }),
  ).toBeOnTheScreen();
});

it('offers a reload when the store fails to load', async () => {
  serve({}, { '/store-owner/dashboard/summary': fail(500) });
  mount();
  expect(
    await screen.findByText('Your store could not load'),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Reload your store' }),
  ).toBeOnTheScreen();
});

it('keeps Home up when one figure fails, and never shows it as zero', async () => {
  serve({}, { '/store-owner/payment-references': fail(500) });
  mount();
  expect(
    await screen.findByText('Some figures could not load.'),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText('payments to verify, not loaded'),
  ).toBeOnTheScreen();
  // Without the payments count, "all caught up" cannot be claimed.
  expect(screen.queryByText("You're all caught up")).toBeNull();
});

it('sends the requests lead to the Bookings tab', async () => {
  serve({ dashboard: { ...base.dashboard, pending_requests: 1 } });
  mount();
  fireEvent.press(
    await screen.findByRole('button', { name: 'Review requests' }),
  );
  expect(router.push).toHaveBeenCalledWith('/store-owner/bookings');
});

it('opens Bookings on Payments from the payments bin', async () => {
  serve({ payments: 2 });
  mount();
  fireEvent.press(await screen.findByLabelText('2 payments to verify'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/store-owner/bookings',
    params: { tab: 'payments' },
  });
});

it('hangs the door sign from the server and opens My store from it', async () => {
  serve({
    availability: {
      ...base.availability,
      is_bookable: false,
      unavailable_reasons: ['capacity_full'],
    },
  });
  mount();
  fireEvent.press(
    await screen.findByRole('button', {
      name: 'Sarado, At full capacity. Opens My store',
    }),
  );
  expect(router.push).toHaveBeenCalledWith('/store-owner/store');
});
