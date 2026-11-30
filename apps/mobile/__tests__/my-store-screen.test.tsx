import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { getApiClient } from '@/lib/api-client';
import { MyStoreScreen } from '@/features/store-owner/my-store-screen';
import { useAlertStore } from '@/stores/alert-store';

const mockLogout = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: () => null,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useFocusEffect: require('react').useEffect,
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({
    actor: 'store-owner',
    user: {
      name: 'Rosa Dela Cruz',
      email: 'rosa@email.com',
      mobile_number: '+63 917 123 4567',
    },
    logout: mockLogout,
  }),
}));
jest.mock('@/lib/api-client', () => ({ getApiClient: jest.fn() }));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const fail = (status: number, message = 'Server error.') => ({
  error: { message },
  response: { ok: false, status },
});
const day = (weekday: number, closed = false) => ({
  weekday,
  is_closed: closed,
  opens_at: closed ? null : '07:00:00',
  closes_at: closed ? null : '21:00:00',
});

const base = {
  store: {
    id: 1,
    name: 'Tindahan ni Rosa',
    description: 'Corner store beside the Lahug chapel.',
    address: '12 Gorordo Ave',
    barangay: 'Brgy. Lahug',
    city: 'Cebu City',
    latitude: 10.3,
    longitude: 123.9,
    application_status: 'approved',
    listing_status: 'active',
    has_photo: false,
  },
  availability: {
    store_id: 1,
    max_parcel_capacity: 12,
    held_parcels: 5,
    reserved_parcels: 2,
    is_bookable: true,
    unavailable_reasons: [] as string[],
    credit_balance: 40,
    reserved_credits: 2,
    available_credits: 38,
  },
  settings: {
    small_parcel_fee: '20.00',
    medium_parcel_fee: '35.00',
    max_parcel_capacity: 12,
    current_parcel_count: 5,
    reserved_parcel_count: 2,
    deferred_cod_enabled: true,
    max_deferred_cod_amount: '1000.00',
    deferred_cod_premium_rate: '3.00',
    digital_cod_prefunding_enabled: true,
    cod_conversion_enabled: true,
    cod_conversion_rate: '2.00',
    max_digital_cod_amount: '3000.00',
    mixed_cod_funding_enabled: false,
    operating_hours: [1, 2, 3, 4, 5, 6].map((d) => day(d)).concat(day(7, true)),
    payment_methods: [
      {
        method: 'cash',
        is_enabled: true,
        account_identifier: null,
        instructions: null,
      },
      {
        method: 'gcash',
        is_enabled: true,
        account_identifier: '09171234567',
        instructions: null,
      },
    ],
    setup_completed_at: '2026-10-01T00:00:00Z' as string | null,
  },
  ratings: {
    data: [
      {
        id: 7,
        booking_id: 3,
        score: 5,
        comment: 'Very easy pickup.',
        shopper: { first_name: 'Maria', last_initial: 'S.' },
        created_at: '2026-10-12T02:00:00Z',
        updated_at: '2026-10-12T02:00:00Z',
        editable_until: '2026-10-19T02:00:00Z',
      },
    ],
    meta: {
      current_page: 1,
      last_page: 1,
      aggregate: { average: 4.8, count: 23 },
    },
  },
  purchases: {
    data: [
      {
        id: 2,
        plan_name: 'Suki pack',
        status: 'pending',
        parcel_credits: 20,
        amount: '199.00',
      },
    ],
    meta: { current_page: 1, last_page: 1 },
  },
};

let GET: jest.Mock;
function serve(
  over: Partial<typeof base> = {},
  failures: Record<string, unknown> = {},
  hang: string[] = [],
) {
  const data = { ...base, ...over };
  GET = jest.fn(async (path: string) => {
    if (hang.includes(path)) return new Promise(() => {});
    if (failures[path]) return failures[path];
    switch (path) {
      case '/store-owner/store':
        return ok({ data: data.store });
      case '/store-owner/store/availability':
        return ok({ data: data.availability });
      case '/store-owner/store/settings':
        return ok({ data: data.settings });
      case '/store-owner/ratings':
        return ok(data.ratings);
      case '/store-owner/credit-purchases':
        return ok(data.purchases);
    }
    throw new Error(`Unexpected ${path}`);
  });
  jest.mocked(getApiClient).mockReturnValue({ GET } as never);
}

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MyStoreScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useAlertStore.setState({ message: '' });
  (AppState as unknown as { currentState: string }).currentState = 'active';
});

it('my-store: the open store in the owner’s order, every figure from the server', async () => {
  serve();
  mount();
  expect(await screen.findByText('Tindahan ni Rosa')).toBeOnTheScreen();
  expect(screen.getByLabelText('Bukas, Taking bookings')).toBeOnTheScreen();
  expect(screen.getByText('4.8 from 23 reviews')).toBeOnTheScreen();
  // Space: free is what is left of the server's counts.
  expect(
    screen.getByLabelText(
      'Parcel space: 5 free of 12, 5 held, 2 reserved. Change capacity',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('38 credits ready')).toBeOnTheScreen();
  expect(
    screen.getByText('2 reserved for accepted bookings. Balance 40.'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Suki pack #2 is waiting for payment'),
  ).toBeOnTheScreen();
  // How shoppers book you, from the saved settings.
  expect(screen.getAllByText('₱20').length).toBeGreaterThan(0);
  expect(screen.getByText('••• 4567')).toBeOnTheScreen();
  expect(screen.getByText('Add Maya')).toBeOnTheScreen();
  expect(
    screen.getByLabelText('Prepay COD online, offered. Change'),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText('Split COD payment, not offered. Change'),
  ).toBeOnTheScreen();
  expect(screen.getByText('2% fee, up to ₱3,000.00')).toBeOnTheScreen();
  expect(
    screen.getByText('“Corner store beside the Lahug chapel.”'),
  ).toBeOnTheScreen();
  expect(screen.getByText('“Very easy pickup.”')).toBeOnTheScreen();

  // Every control goes where the map says.
  fireEvent.press(screen.getByTestId('space-shelf'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/store-owner/setup/[section]',
    params: { section: 'capacity' },
  });
  fireEvent.press(screen.getByLabelText('Change pickup hours'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/store-owner/setup/[section]',
    params: { section: 'hours' },
  });
  fireEvent.press(screen.getByTestId('wallet-glass'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/store-owner/setup/[section]',
    params: { section: 'payments' },
  });
  fireEvent.press(screen.getByLabelText('Deferred COD, offered. Change'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/store-owner/setup/[section]',
    params: { section: 'cod' },
  });
  fireEvent.press(screen.getByTestId('earnings-row'));
  expect(router.push).toHaveBeenLastCalledWith('/store-owner/earnings');
  fireEvent.press(screen.getByTestId('credits-row'));
  expect(router.push).toHaveBeenLastCalledWith('/store-owner/credits/history');
  fireEvent.press(screen.getByRole('link', { name: 'Buy credits' }));
  expect(router.push).toHaveBeenLastCalledWith('/store-owner/credits');
  fireEvent.press(screen.getByTestId('see-all-reviews'));
  expect(router.push).toHaveBeenLastCalledWith('/store-owner/reviews');
  fireEvent.press(
    screen.getAllByLabelText('Edit store name, photo and description')[0]!,
  );
  expect(router.push).toHaveBeenLastCalledWith('/store-owner/store-edit');
});

it('my-store-paused: Sarado, the server’s reason in the owner’s words, Buy credits first', async () => {
  serve({
    availability: {
      ...base.availability,
      is_bookable: false,
      unavailable_reasons: ['parcel_credits_exhausted'],
      credit_balance: 2,
      available_credits: 0,
    },
  });
  mount();
  expect(
    await screen.findByLabelText('Sarado, Not taking bookings'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Shoppers can’t book you right now'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('You have no parcel credits left.'),
  ).toBeOnTheScreen();
  expect(screen.queryByText('parcel_credits_exhausted')).toBeNull();
  expect(screen.getByText('bookings are off')).toBeOnTheScreen();
  // The ticket drops its own link; the notice holds the one Buy credits.
  expect(screen.queryByRole('link', { name: 'Buy credits' })).toBeNull();
  fireEvent.press(screen.getByTestId('paused-buy'));
  expect(router.push).toHaveBeenLastCalledWith('/store-owner/credits');
});

it('my-store-setup: Soon, the saved sections, Continue setup', async () => {
  serve({ settings: { ...base.settings, setup_completed_at: null } });
  mount();
  expect(await screen.findByLabelText('Soon, Not open yet')).toBeOnTheScreen();
  expect(screen.getByText('Finish setup to open')).toBeOnTheScreen();
  // Hours are the one section the server requires before opening.
  expect(screen.getByText('Done')).toBeOnTheScreen();
  expect(screen.getByText('Cash, GCash')).toBeOnTheScreen();
  expect(screen.queryByText('4.8 from 23 reviews')).toBeNull();
  fireEvent.press(screen.getByTestId('continue-setup'));
  expect(router.push).toHaveBeenLastCalledWith('/store-owner/setup');
  fireEvent.press(
    screen.getByLabelText('COD options, Deferred COD, Prepay online'),
  );
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/store-owner/setup/[section]',
    params: { section: 'cod' },
  });
});

it('my-store-loading: a skeleton in the new order, and the account disc already works', async () => {
  serve({}, {}, [
    '/store-owner/store',
    '/store-owner/store/availability',
    '/store-owner/store/settings',
  ]);
  mount();
  expect(screen.getByTestId('my-store-loading')).toBeOnTheScreen();
  fireEvent.press(screen.getByTestId('account-disc'));
  expect(screen.getByText('Log out of AbotSari?')).toBeOnTheScreen();
});

it('my-store-error: a blank sign keeps the account disc, and Try again reads the store again', async () => {
  serve({}, { '/store-owner/store': fail(500) });
  mount();
  expect(await screen.findByTestId('my-store-error')).toBeOnTheScreen();
  expect(screen.getByText('Couldn’t load your store')).toBeOnTheScreen();
  const before = GET.mock.calls.filter(
    ([p]) => p === '/store-owner/store',
  ).length;
  serve();
  await act(async () => fireEvent.press(screen.getByTestId('my-store-retry')));
  await waitFor(() =>
    expect(screen.getByLabelText('Bukas, Taking bookings')).toBeOnTheScreen(),
  );
  expect(before).toBeGreaterThan(0);
});

it('my-store-logout: the account sheet is the confirmation; Stay signed in keeps the session', async () => {
  serve();
  mount();
  await screen.findByText('Tindahan ni Rosa');
  fireEvent.press(screen.getByTestId('account-disc'));
  expect(screen.getByText('Rosa Dela Cruz')).toBeOnTheScreen();
  expect(screen.getByText('rosa@email.com')).toBeOnTheScreen();
  expect(screen.getByText('+63 917 123 4567')).toBeOnTheScreen();
  expect(mockLogout).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Stay signed in' }));
  expect(mockLogout).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('account-disc'));
  fireEvent.press(screen.getByTestId('logout'));
  expect(mockLogout).toHaveBeenCalledTimes(1);
  // A second press while it runs never logs out twice.
  fireEvent.press(screen.getByTestId('logout'));
  expect(mockLogout).toHaveBeenCalledTimes(1);
});
