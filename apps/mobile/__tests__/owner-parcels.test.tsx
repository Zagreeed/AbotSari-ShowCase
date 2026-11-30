import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { getApiClient } from '@/lib/api-client';
import { ParcelsScreen } from '@/features/store-owner/parcels/parcels-screen';
import {
  bandFor,
  courierPaidTotal,
  footFor,
  groupActive,
  historyDays,
  owesCourier,
  parcelCountLabel,
  recordOf,
} from '@/features/store-owner/parcels/parcels';
import {
  ana,
  booking,
  dashboard,
  ella,
  fail,
  iris,
  mia,
  ok,
  page,
  paolo,
  parcel,
  transaction,
} from '../test-fixtures/owner-parcels';

jest.mock('expo-router', () => ({
  Redirect: () => null,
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
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => jest.fn()), refresh: jest.fn() },
}));

type Reply = unknown | (() => unknown);
const answer = (reply: Reply) =>
  typeof reply === 'function' ? (reply as () => unknown)() : reply;
const api = {
  active: ok(page([])) as Reply,
  history: ok(page([])) as Reply,
  dashboard: ok({ data: dashboard() }) as Reply,
  GET: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  api.active = ok(page([ana(), paolo(), ella(), mia()]));
  api.history = ok(page([]));
  api.dashboard = ok({ data: dashboard() });
  api.GET.mockImplementation(async (path: string) => {
    if (path === '/store-owner/bookings') return answer(api.active);
    if (path === '/store-owner/transactions') return answer(api.history);
    if (path === '/store-owner/dashboard/summary') return answer(api.dashboard);
    throw new Error(`Unexpected GET ${path}`);
  });
  jest.mocked(getApiClient).mockReturnValue(api as never);
});

const offline = () =>
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    (listener as (s: object) => void)({
      isConnected: false,
      isInternetReachable: false,
    });
    return jest.fn();
  });

function mount(
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  }),
) {
  render(
    <QueryClientProvider client={client}>
      <ParcelsScreen />
    </QueryClientProvider>,
  );
  return client;
}

// --- the pure rules ---------------------------------------------------------------------------

describe('parcels rules', () => {
  it('groups by booking: anything held is Ready for pickup, otherwise Awaiting arrival', () => {
    const { ready, arriving } = groupActive([ana(), mia(), ella()] as never);
    expect(ready.map((b) => b.id)).toEqual([1043, 1046]);
    expect(arriving.map((b) => b.id)).toEqual([1045]);
  });

  it('owes the courier only for an arriving COD parcel with no recorded payment', () => {
    const [p1, p2] = mia().parcels as never[];
    expect(owesCourier(p1!)).toBe(false);
    expect(owesCourier(p2!)).toBe(true);
    expect(owesCourier(ella().parcels[0] as never)).toBe(false);
  });

  it('ends each card on the fact that matters next', () => {
    expect(footFor(mia() as never)).toEqual({
      kind: 'pay',
      position: 2,
      amount: '650.00',
    });
    expect(footFor(ella() as never)).toEqual({
      kind: 'toArrive',
      position: 3,
      courier: 'Ninja Van',
    });
    expect(footFor(paolo() as never)).toEqual({
      kind: 'received',
      at: '2026-09-28T01:14:00Z',
    });
    expect(footFor(ana() as never)).toEqual({
      kind: 'couriers',
      names: 'J&T Express, SPX, Ninja Van',
    });
  });

  it('ends on the cash to collect for a held parcel whose COD the store fronted', () => {
    const fronted = (status: string, extra = {}) =>
      parcel(1, 1, {
        status: 'received',
        received_at: '2026-09-28T01:14:00Z',
        is_cod: true,
        cod_amount: '800.00',
        deferred_cod: {
          status,
          is_overdue: false,
          reimbursement_due_at: '2026-10-05T01:00:00Z',
          reimbursed_at: null,
          reimbursement_breakdown: {
            principal_amount: '800.00',
            premium_rate: '3.00',
            options: [
              {
                payment_method: 'cash',
                premium_fee: '24.00',
                service_fee: '50.00',
                total_due: '874.00',
              },
            ],
            allocated_amount: '0.00',
          },
          ...extra,
        },
      });
    expect(
      footFor(booking({ parcels: [fronted('paid_by_store')] }) as never),
    ).toEqual({
      kind: 'collect',
      position: 1,
      amount: '874.00',
      overdue: false,
    });
    expect(
      footFor(booking({ parcels: [fronted('defaulted')] }) as never),
    ).toMatchObject({ kind: 'collect', overdue: true });
    // Repaid: nothing left to collect, and the record keeps the moment.
    const done = booking({
      parcels: [
        fronted('reimbursed', { reimbursed_at: '2026-09-28T03:00:00Z' }),
      ],
    });
    expect(footFor(done as never)).toMatchObject({ kind: 'received' });
    expect(recordOf(done as never).map((e) => e.kind)).toContain('repaid');
  });

  it('bands a booking by its own dates: space held, courier window, or last received', () => {
    expect(bandFor(mia() as never)).toEqual({
      kind: 'held',
      until: '2026-09-29T10:00:00Z',
    });
    expect(bandFor(ella() as never)).toMatchObject({ kind: 'window' });
    expect(bandFor(ana() as never)).toEqual({
      kind: 'received',
      at: '2026-09-27T08:05:00Z',
    });
  });

  it('labels counts, groups history by day, and orders the record by time', () => {
    expect(parcelCountLabel([{ size_category: 'medium' }])).toBe(
      '1 medium parcel',
    );
    expect(parcelCountLabel([parcel(1, 1), parcel(2, 2)] as never)).toBe(
      '2 parcels',
    );
    const days = historyDays([
      transaction(),
      transaction({ id: 1034, completed_at: '2026-09-19T03:00:00Z' }),
    ] as never);
    expect(days.map((d) => d.rows.length)).toEqual([1, 1]);
    expect(days.map((d) => d.complete)).toEqual([true, true]);
    // The last day may continue on the next page: no total over half a day.
    const partial = historyDays(
      [
        transaction(),
        transaction({ id: 1034, completed_at: '2026-09-19T03:00:00Z' }),
      ] as never,
      true,
    );
    expect(partial[0]?.total).not.toBeNull();
    expect(partial[1]).toMatchObject({ complete: false, total: null });
    const kinds = recordOf(iris() as never).map((e) => e.kind);
    expect(kinds[0]).toBe('accepted');
    expect(kinds.at(-1)).toBe('completed');
    expect(kinds.filter((k) => k === 'claimed')).toHaveLength(3);
    expect(courierPaidTotal(iris() as never)).toBe('650.00');
  });
});

// --- active -----------------------------------------------------------------------------------

describe('active', () => {
  it('shows the server tally and a card per booking, grouped, with each one’s next fact', async () => {
    mount();
    expect(await screen.findByText('Ana R.')).toBeOnTheScreen();
    expect(screen.getByLabelText('6 at your store')).toBeOnTheScreen();
    expect(screen.getByLabelText('3 still arriving')).toBeOnTheScreen();
    expect(screen.getByText('Ready for pickup')).toBeOnTheScreen();
    expect(screen.getByText('Awaiting arrival')).toBeOnTheScreen();
    expect(screen.getByText('All 3 at your store')).toBeOnTheScreen();
    expect(screen.getByText('2 of 3 at your store')).toBeOnTheScreen();
    expect(screen.getByText('0 of 2 at your store')).toBeOnTheScreen();
    expect(screen.getByText('J&T Express, SPX, Ninja Van')).toBeOnTheScreen();
    expect(
      screen.getByText('Parcel 3 still to arrive, Ninja Van'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('You pay the courier for parcel 2'),
    ).toBeOnTheScreen();
    expect(screen.getByText('₱650.00')).toBeOnTheScreen();
    // Nothing on an active card claims a parcel can leave before the scan checks it.
    expect(screen.queryByText('Ready')).toBeNull();
    // The tally reads the dashboard, never a client sum.
    expect(api.GET).toHaveBeenCalledWith('/store-owner/dashboard/summary');
    expect(api.GET).toHaveBeenCalledWith('/store-owner/bookings', {
      params: { query: { status: 'active', per_page: 100, page: 1 } },
    });
  });

  it('opens a booking’s parcels from its card', async () => {
    mount();
    fireEvent.press(await screen.findByText('Mia T.'));
    expect(router.push).toHaveBeenCalledWith('/store-owner/parcels/1045');
  });

  it('draws a tally that did not load as "–", never 0', async () => {
    api.dashboard = fail(500, 'Server error');
    mount();
    expect(await screen.findByText('Ana R.')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getAllByText('–')).toHaveLength(2));
  });

  it('loading: a busy skeleton and no false rows', () => {
    api.active = () => new Promise(() => undefined);
    mount();
    expect(screen.getByLabelText('Loading parcels')).toBeOnTheScreen();
    expect(screen.queryByText('Ready for pickup')).toBeNull();
  });

  it('couldn’t load: the full error with Try again and Go to Home', async () => {
    api.active = fail(0, 'Connection interrupted.');
    mount();
    expect(await screen.findByText("Parcels didn't load")).toBeOnTheScreen();
    expect(
      screen.getByText('Check your connection, then try again.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Go to Home' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/store-owner/home');
    api.active = ok(page([mia()]));
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Mia T.')).toBeOnTheScreen();
  });

  it('refresh failed: keeps the cards under an amber notice with Retry', async () => {
    const client = mount();
    expect(await screen.findByText('Ana R.')).toBeOnTheScreen();
    api.active = fail(500, 'Server error');
    await client
      .refetchQueries({ queryKey: ['store-owner', 'bookings'] })
      .catch(() => undefined);
    expect(
      await screen.findByText(
        /Couldn't refresh parcels\. Showing what loaded at/,
        {},
        { timeout: 5000 },
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Ana R.')).toBeOnTheScreen();
    api.active = ok(page([ana()]));
    fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() =>
      expect(screen.queryByText(/Couldn't refresh parcels/)).toBeNull(),
    );
  });

  it('offline with a loaded list: says what needs a connection and keeps the cards', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    client.setQueryData(
      ['store-owner', 'bookings', { status: 'active', list: 'parcels' }],
      { pages: [page([mia()])], pageParams: [1] },
    );
    offline();
    mount(client);
    expect(
      await screen.findByText(
        /^Offline.*Receiving and releasing need a connection\.$/,
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Mia T.')).toBeOnTheScreen();
  });

  it('parcels-empty: says why it is empty and offers Review bookings', async () => {
    api.active = ok(page([]));
    mount();
    expect(await screen.findByText('No parcels here yet')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Active bookings appear here once their required payment is confirmed.',
      ),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Review bookings' }));
    expect(router.replace).toHaveBeenCalledWith('/store-owner/bookings');
  });
});

// --- history ----------------------------------------------------------------------------------

describe('history', () => {
  it('lists completed handovers by day with what each one earned', async () => {
    api.history = ok(
      page([
        transaction(),
        transaction({
          id: 1034,
          booking_type: 'pre_scheduled',
          shopper: { id: 3, first_name: 'Ben', last_initial: 'G.' },
          parcels: [parcel(41, 1, { size_category: 'medium' })],
          earned: {
            service_fee: '63.00',
            cod_conversion_fee: '0.00',
            total: '63.00',
          },
          completed_at: '2026-09-19T03:00:00Z',
        }),
      ]),
    );
    mount();
    fireEvent.press(screen.getByRole('tab', { name: 'History' }));
    expect(await screen.findByText('Iris F.')).toBeOnTheScreen();
    expect(screen.getByText('Parcel history')).toBeOnTheScreen();
    expect(screen.getByText('+₱88.00')).toBeOnTheScreen();
    expect(screen.getByText('+₱63.00')).toBeOnTheScreen();
    expect(screen.getByText(/^#1034 · Handed over /)).toBeOnTheScreen();
    // Both days are whole (no older page), so each carries its earned total.
    expect(screen.getByText('₱88.00')).toBeOnTheScreen();
    expect(screen.getByText('₱63.00')).toBeOnTheScreen();
    expect(screen.getByText('No older handovers')).toBeOnTheScreen();
    // Only completed handovers belong here; the server filters, the app never does.
    expect(api.GET).toHaveBeenCalledWith('/store-owner/transactions', {
      params: { query: { status: 'completed', page: 1 } },
    });
    fireEvent.press(screen.getByText('Iris F.'));
    expect(router.push).toHaveBeenCalledWith('/store-owner/parcels/1047');
  });

  it('opens on History after a release, and says so when there is none yet', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'history' });
    mount();
    expect(
      await screen.findByText('No completed handovers yet'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'History' })).toBeSelected();
  });

  it('history couldn’t load: its own error', async () => {
    api.history = fail(500, 'History is unavailable.');
    jest.mocked(useLocalSearchParams).mockReturnValue({ tab: 'history' });
    mount();
    expect(await screen.findByText("History didn't load")).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Something went wrong on our side. Try again in a moment.',
      ),
    ).toBeOnTheScreen();
  });
});

it('a lone parcel booking reads 1 parcel and shows its received time', async () => {
  api.active = ok(page([paolo(), booking({ id: 2, parcels: [] })]));
  mount();
  expect(await screen.findByText('Paolo L.')).toBeOnTheScreen();
  expect(screen.getByText('At your store')).toBeOnTheScreen();
  expect(screen.getByText(/^Received /)).toBeOnTheScreen();
});
