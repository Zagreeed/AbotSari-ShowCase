import NetInfo from '@react-native-community/netinfo';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { NotificationCenter } from '@/features/notifications/notification-center';
import { getApiClient } from '@/lib/api-client';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));
jest.mock('@/features/notifications/use-push', () => ({
  usePushPermission: jest.fn(() => 'granted'),
}));
jest.mock('@/features/discovery/shopper-tab-bar', () => ({
  useShopperNavFrame: () => ({ height: 64, bottom: 16, left: 16, right: 16 }),
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
// Relative to the real clock: Manila has no DST, so now − 24h is always yesterday there.
const ago = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();
const note = (over: Record<string, unknown>) => ({
  id: 1,
  type: 'parcel.received',
  title: 'Parcel received',
  message: 'Your parcel is ready for claim.',
  booking_id: 1051,
  read_at: null,
  created_at: ago(0),
  ...over,
});

function serve(rows: object[], unread: number) {
  const GET = jest.fn((path: string) =>
    Promise.resolve(
      path === '/notifications/unread-count'
        ? ok({ data: { count: unread } })
        : ok({
            data: rows,
            meta: { current_page: 1, last_page: 1, total: rows.length },
          }),
    ),
  );
  const POST = jest.fn(() =>
    Promise.resolve(ok({ data: { updated: unread } })),
  );
  const PATCH = jest.fn(() => Promise.resolve(ok({ data: {} })));
  jest.mocked(getApiClient).mockReturnValue({ GET, POST, PATCH } as never);
  return { GET, POST, PATCH };
}

function mount(actor: 'shopper' | 'store-owner' = 'shopper') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: 0 },
    },
  });
  render(
    <QueryClientProvider client={client}>
      <NotificationCenter actor={actor} />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(NetInfo.addEventListener).mockImplementation(() => jest.fn());
});

it('pins an unread note and opens its booking after marking it read', async () => {
  const api = serve([note({})], 1);
  mount();
  const slip = await screen.findByRole('button', {
    name: /^Unread\. Parcel received\. Your parcel is ready for claim\. .+\. Opens booking 1051\.$/,
  });
  expect(within(slip).getByText('NEW')).toBeOnTheScreen();
  expect(within(slip).getByText('#1051')).toBeOnTheScreen();
  await act(async () => fireEvent.press(slip));
  expect(api.PATCH).toHaveBeenCalledWith('/notifications/{notification}/read', {
    params: { path: { notification: 1 } },
  });
  expect(router.push).toHaveBeenCalledWith('/shopper/bookings/1051');
});

it('groups notes by Manila day, and a note with no booking just opens', async () => {
  serve(
    [
      note({ id: 1 }),
      note({
        id: 2,
        title: 'Payment confirmed',
        read_at: ago(1),
        created_at: ago(24),
      }),
      note({
        id: 3,
        title: 'Booking declined',
        booking_id: null,
        read_at: ago(1),
        created_at: ago(72),
      }),
    ],
    1,
  );
  mount();
  await screen.findByText('Parcel received');
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(
    expect.arrayContaining(['Today', 'Yesterday', 'Earlier']),
  );
  const old = screen.getByRole('button', { name: /^Booking declined\./ });
  expect(within(old).getByText('Open')).toBeOnTheScreen();
  expect(within(old).queryByText('NEW')).toBeNull();
});

it('marks everything read, but only online and with something unread', async () => {
  const api = serve([note({})], 2);
  mount();
  await act(async () =>
    fireEvent.press(
      await screen.findByRole('button', { name: 'Mark all read' }),
    ),
  );
  await waitFor(() =>
    expect(api.POST).toHaveBeenCalledWith('/notifications/read-all'),
  );
  expect(screen.getByRole('tab', { name: 'Unread, 2' })).toBeOnTheScreen();
});

it('hides mark all read offline', async () => {
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    (listener as (s: object) => void)({
      isConnected: false,
      isInternetReachable: false,
    });
    return jest.fn();
  });
  serve([note({})], 2);
  mount();
  await screen.findByText('Parcel received');
  expect(screen.queryByRole('button', { name: 'Mark all read' })).toBeNull();
  expect(
    screen.getByText('New updates arrive when you reconnect.', {
      exact: false,
    }),
  ).toBeOnTheScreen();
});

it('tells an empty inbox apart from being caught up', async () => {
  serve([], 0);
  mount();
  expect(await screen.findByText('No notifications yet')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Mark all read' })).toBeNull();
  fireEvent.press(screen.getByRole('tab', { name: 'Unread' }));
  expect(await screen.findByText('All caught up')).toBeOnTheScreen();
});

it('draws the owner page in rust with a way back', async () => {
  serve([note({ type: 'booking.requested', title: 'New request' })], 0);
  mount('store-owner');
  expect(
    await screen.findByRole('header', { name: 'Notifications' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Updates from your stores.')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(router.back).toHaveBeenCalled();
});
