import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { BookingsScreen } from '@/features/booking/bookings-screen';
import { bookingApi, type Booking } from '@/features/booking/booking-api';
import { mutateOnce } from '@/features/booking/recovery';
import { DecisionSheet } from '@/components/ui/decision-sheet';
import { useDecisionStore } from '@/stores/decision-store';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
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
  bookingApi: { list: jest.fn(), cancel: jest.fn() },
}));

const summary = { total: 1, pending: 1, received: 0, claimed: 0, expired: 0 };
const booking = (overrides: Partial<Booking>) =>
  ({
    id: 7,
    store: { id: 1, name: 'Aling Nena Store' },
    booking_type: 'walk_in',
    status: 'pending',
    service_fee: '25.00',
    service_fee_payment_method: 'cash',
    payment_status: 'pending',
    allowed_actions: ['cancel'],
    payment_obligations: [],
    parcels: [],
    parcel_summary: summary,
    created_at: '2026-09-28T02:00:00Z',
    ...overrides,
  }) as unknown as Booking;
const page = (data: Booking[]) =>
  ({
    data,
    meta: { current_page: 1, last_page: 1, total: data.length },
  }) as never;

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BookingsScreen />
      <DecisionSheet />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useDecisionStore.setState({ decision: null });
  // The list only fetches while the app is in the foreground; jest-expo does not default to that.
  (AppState as unknown as { currentState: string }).currentState = 'active';
});

it('offers the booking QR and a cancel on a pending walk-in', async () => {
  jest.mocked(bookingApi.list).mockResolvedValue(page([booking({})]));
  mount();
  await screen.findByText('Aling Nena Store');
  expect(bookingApi.list).toHaveBeenCalledWith(1, { scope: 'current' });
  expect(screen.getByRole('tab', { name: 'Active, 1' })).toBeSelected();
  // The status hangs on the line, which is decoration; the card's own name says it.
  expect(
    screen.getByText('Pending', { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(
    screen.getByRole('button', {
      name: /^Aling Nena Store, Walk-In booking 7, Pending\. Booked /,
    }),
  ).toBeOnTheScreen();
  // Filters belong to History only.
  expect(screen.queryByRole('button', { name: /^Status filter/ })).toBeNull();

  fireEvent.press(screen.getByRole('button', { name: 'Show booking QR' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/shopper/bookings/[id]',
    params: { id: 7, view: 'qr' },
  });
});

it('cancels a pending request only after confirmation, through the idempotent path', async () => {
  jest.mocked(bookingApi.list).mockResolvedValue(page([booking({})]));
  jest.mocked(bookingApi.cancel).mockResolvedValue({} as never);
  mount();
  fireEvent.press(
    await screen.findByRole('button', { name: 'Cancel request' }),
  );
  expect(bookingApi.cancel).not.toHaveBeenCalled();
  // The sheet names the request it would end before anything is sent.
  const sheet = screen.getByTestId('decision-sheet');
  expect(
    within(sheet).getByText('Booking #7 · Aling Nena Store'),
  ).toBeOnTheScreen();
  await act(async () =>
    fireEvent.press(
      within(sheet).getByRole('button', { name: 'Cancel request' }),
    ),
  );
  expect(mutateOnce).toHaveBeenCalledWith(
    1,
    'booking.cancel',
    expect.any(Function),
    7,
  );
  expect(bookingApi.cancel).toHaveBeenCalledWith(
    7,
    expect.any(String),
    'same-key',
  );
});

it('opens the claim QR from an active booking the store is holding a parcel for', async () => {
  jest.mocked(bookingApi.list).mockResolvedValue(
    page([
      booking({
        status: 'active',
        allowed_actions: [],
        parcel_summary: { ...summary, pending: 0, received: 1 },
      }),
    ]),
  );
  mount();
  expect(
    await screen.findByText('Ready for pickup', {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Show claim QR' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/shopper/bookings/[id]',
    params: { id: 7, view: 'claim' },
  });
});

it('sends a shopper who owes payment back to the payment screen', async () => {
  jest
    .mocked(bookingApi.list)
    .mockResolvedValue(
      page([
        booking({ status: 'payment_required', booking_type: 'on_demand' }),
      ]),
    );
  mount();
  fireEvent.press(
    await screen.findByRole('button', { name: 'Continue to payment' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/shopper/bookings/[id]',
    params: { id: 7 },
  });
});

it('filters history by status and explains an empty result', async () => {
  jest
    .mocked(bookingApi.list)
    .mockImplementation(async (_page, filters) =>
      filters?.scope === 'history' && !filters.status
        ? page([booking({ status: 'completed', allowed_actions: [] })])
        : page([]),
    );
  mount();
  expect(await screen.findByText('No bookings in progress')).toBeOnTheScreen();

  fireEvent.press(screen.getByRole('tab', { name: 'History' }));
  expect(await screen.findByText('Completed')).toBeOnTheScreen();
  expect(bookingApi.list).toHaveBeenCalledWith(1, {
    scope: 'history',
    sort: 'newest',
  });

  fireEvent.press(
    screen.getByRole('button', { name: 'Status filter: All statuses' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Cancelled' }));
  await waitFor(() =>
    expect(bookingApi.list).toHaveBeenCalledWith(1, {
      scope: 'history',
      sort: 'newest',
      status: 'cancelled',
    }),
  );
  expect(
    await screen.findByText('No bookings match these filters'),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
  expect(await screen.findByText('Completed')).toBeOnTheScreen();
});

it('hangs one tag per parcel from the server counts', async () => {
  jest.mocked(bookingApi.list).mockResolvedValue(
    page([
      booking({
        status: 'active',
        allowed_actions: [],
        parcel_summary: {
          total: 3,
          pending: 1,
          received: 0,
          claimed: 1,
          expired: 1,
        },
      }),
    ]),
  );
  mount();
  const hidden = { includeHiddenElements: true };
  expect(await screen.findByText('Claimed', hidden)).toBeTruthy();
  expect(screen.getByText('Expired', hidden)).toBeTruthy();
  expect(screen.getByText('Not yet', hidden)).toBeTruthy();
  expect(screen.queryByText('At store', hidden)).toBeNull();
  // No move from the list without the server's leave: the card offers its details instead.
  expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
  expect(
    screen.getByRole('button', { name: 'View details of booking 7' }),
  ).toBeOnTheScreen();
});

it('stamps a past booking and quotes the store reason', async () => {
  jest.mocked(bookingApi.list).mockImplementation(async (_page, filters) =>
    filters?.scope === 'history'
      ? page([
          booking({
            status: 'declined',
            allowed_actions: [],
            decision_reason: 'We are full until Friday.',
          }),
        ])
      : page([]),
  );
  mount();
  fireEvent.press(await screen.findByRole('tab', { name: 'History' }));
  expect(await screen.findByText('Declined')).toBeOnTheScreen();
  expect(screen.getByText('“We are full until Friday.”')).toBeOnTheScreen();
  fireEvent.press(
    screen.getByRole('button', {
      name: /^Aling Nena Store, booking 7, Declined/,
    }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/shopper/bookings/[id]',
    params: { id: 7 },
  });
});

it('says the count did not load rather than showing 0', async () => {
  jest
    .mocked(bookingApi.list)
    .mockRejectedValue(
      Object.assign(new Error('Server error'), { status: 500 }),
    );
  mount();
  expect(await screen.findByText("Bookings didn't load")).toBeOnTheScreen();
  expect(
    screen.getByRole('tab', { name: 'Active, count not loaded' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Go to Home' })).toBeOnTheScreen();
});
