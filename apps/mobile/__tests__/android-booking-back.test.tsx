import { AppState, BackHandler, DeviceEventEmitter, Text } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/query-client';
import { SessionProvider } from '@/features/auth/session-provider';
import { SessionRoutes } from '@/app/_layout';
import { authApi, type Account } from '@/features/auth/auth-api';
import { getAuthToken } from '@/lib/auth-token';
import { clearDrafts, readDraft } from '@/features/booking/draft-memory';
import { bookingApi } from '@/features/booking/booking-api';

// Jest defaults to the iOS no-op. Exercise Android's actual reverse-order
// event dispatch and default-exit path, with the real Router/focus lifecycle.
jest.mock('react-native/Libraries/Utilities/BackHandler', () =>
  jest.requireActual('react-native/Libraries/Utilities/BackHandler.android'),
);
jest.mock('@/global.css', () => ({}));
// The confirmation's decorative layer reaches for real reanimated: jest.setup.ts's mock does not
// apply to modules expo-router pulls in through its app-dir context. This suite tests Back routing,
// not motion, so stub the layer out rather than chasing the resolution.
jest.mock('@/features/booking/booking-celebration', () => ({
  CelebrationBackdrop: () => null,
  Confetti: () => null,
  SuccessMark: () => null,
}));
jest.mock('@/features/auth/auth-api', () => ({
  ...jest.requireActual('@/features/auth/auth-api'),
  authApi: { me: jest.fn() },
}));
jest.mock('@/lib/auth-token', () => ({
  getAuthToken: jest.fn(),
}));
jest.mock('@/features/booking/recovery', () => ({
  ...jest.requireActual('@/features/booking/recovery'),
  readOperation: jest.fn().mockResolvedValue(null),
  // Back routing is under test, not the operation journal.
  mutateOnce: (
    _account: number,
    _scope: string,
    send: (key: string) => Promise<unknown>,
  ) => send('test-key'),
}));
// The wizard walks the in-memory fake (store -1, negative booking ids); booking 9 is a plain
// live-shaped record for the list and detail routes.
jest.mock('@/features/booking/booking-api', () => {
  const fake = require('../test-fixtures/fake-booking-api').demoBookingApi;
  const live = {
    id: 9,
    store_id: 1,
    store: { name: 'Live Store' },
    status: 'pending',
    booking_type: 'walk_in',
    allowed_actions: [],
    payment_obligations: [],
    parcels: [],
  };
  const empty = { data: [], meta: { current_page: 1, last_page: 1 } };
  return {
    ...jest.requireActual('@/features/booking/booking-api'),
    bookingApi: {
      ...fake,
      list: jest.fn().mockResolvedValue(empty),
      detail: jest.fn((id: number) =>
        id < 0 ? fake.detail(id) : Promise.resolve(live),
      ),
      paymentPage: jest.fn((id: number, page?: number) =>
        id < 0 ? fake.paymentPage(id, page) : Promise.resolve(empty),
      ),
    },
  };
});

const account: Account = {
  id: 1,
  name: 'Ana Santos',
  first_name: 'Ana',
  last_name: 'Santos',
  email: 'ana@example.com',
  email_verified: true,
  email_verified_at: '2026-09-05T00:00:00Z',
  mobile_number: '+639171234567',
  role: 'shopper',
  is_active: true,
};

let exitApp: jest.SpyInstance;
beforeEach(() => {
  clearDrafts();
  jest.clearAllMocks();
  // Booking screens query only while focused, foregrounded and online (useLiveScreen); jest-expo
  // does not default AppState to active.
  (AppState as unknown as { currentState: string }).currentState = 'active';
  jest.mocked(getAuthToken).mockResolvedValue('saved');
  jest.mocked(authApi.me).mockResolvedValue(account);
  exitApp = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  exitApp.mockRestore();
});

async function renderApp(initialUrl = '/') {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false, gcTime: Infinity } });
  function Root() {
    return (
      <QueryClientProvider client={client}>
        <SessionProvider>
          <SessionRoutes />
        </SessionProvider>
      </QueryClientProvider>
    );
  }
  const app = renderRouter(
    {
      appDir: './src/app',
      overrides: {
        _layout: Root,
        // The map is outside this test. Keep the real booking routes, protected
        // groups, redirect entry, and both native-stack navigators.
        '(private)/shopper/home': () => <Text>Shopper home</Text>,
      },
    },
    { initialUrl },
  );
  await waitFor(() =>
    expect(screen.queryByLabelText('Restoring your session')).toBeNull(),
  );
  if (initialUrl === '/')
    await waitFor(() => expect(app.getPathname()).toBe('/shopper/home'));
  return app;
}

async function nativeBack() {
  await act(async () => {
    DeviceEventEmitter.emit('hardwareBackPress');
  });
}

async function openParcelCount() {
  act(() => router.push('/shopper/book/-1'));
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Walk-In' })).toBeOnTheScreen(),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Walk-In' }));
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Continue with Walk-In' }),
    ).toBeEnabled(),
  );
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with Walk-In' }),
  );
  expect(
    screen.getByRole('header', { name: 'How many parcels?' }),
  ).toBeOnTheScreen();
}

it('consumes Back for wizard steps, pops to home, and preserves the draft on re-entry', async () => {
  const app = await renderApp();
  await openParcelCount();
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/book/-1');
  expect(
    screen.getByRole('header', { name: 'How should the store receive it?' }),
  ).toBeOnTheScreen();
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/home');
  expect(exitApp).not.toHaveBeenCalled();

  act(() => router.push('/shopper/book/-1'));
  expect(screen.getByRole('radio', { name: 'Walk-In' })).toBeChecked();
  expect(readDraft(1, -1)?.type).toBe('walk_in');
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/home');
  expect(exitApp).not.toHaveBeenCalled();

  // No booking listener may swallow the root's normal Android exit behavior.
  await nativeBack();
  expect(exitApp).toHaveBeenCalledTimes(1);
});

it('gives the focused booking list priority and restores the wizard listener after popping', async () => {
  const app = await renderApp();
  await openParcelCount();
  act(() => router.push('/shopper/bookings'));
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/book/-1');
  expect(
    screen.getByRole('header', { name: 'How many parcels?' }),
  ).toBeOnTheScreen();
  await nativeBack();
  expect(
    screen.getByRole('header', { name: 'How should the store receive it?' }),
  ).toBeOnTheScreen();
  expect(exitApp).not.toHaveBeenCalled();

  app.unmount();
  await nativeBack();
  expect(exitApp).toHaveBeenCalledTimes(1);
});

it.each([
  ['/shopper/book/-1', '/shopper/home'],
  ['/shopper/bookings', '/shopper/home'],
  // PrivateLayout anchors cold links with its redirect-only index. Back pops
  // that real history entry, which resolves to the shopper's home.
  ['/shopper/bookings/9', '/shopper/home'],
])(
  'keeps a cold booking deep link %s inside the app on Back',
  async (url, destination) => {
    const app = await renderApp(url);
    await waitFor(() => expect(app.getPathname()).toBe(url));
    await nativeBack();
    expect(app.getPathname()).toBe(destination);
    expect(exitApp).not.toHaveBeenCalled();
  },
);

it('moves between Home, Bookings and Profile with the one nav bar', async () => {
  const app = await renderApp();
  fireEvent.press(screen.getByRole('button', { name: 'Bookings' }));
  await waitFor(() => expect(app.getPathname()).toBe('/shopper/bookings'));
  expect(screen.getByRole('button', { name: 'Bookings' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Bookings' })).toBeEnabled();
  fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
  await waitFor(() => expect(app.getPathname()).toBe('/shopper/profile'));
  // Bookings and Profile replace one another, so Back lands on the map, not on Bookings.
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/home');
  fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
  await waitFor(() => expect(app.getPathname()).toBe('/shopper/profile'));
  fireEvent.press(screen.getByRole('button', { name: 'Home' }));
  await waitFor(() => expect(app.getPathname()).toBe('/shopper/home'));
  expect(exitApp).not.toHaveBeenCalled();
  await nativeBack();
  expect(exitApp).toHaveBeenCalledTimes(1);
});

it('keeps the nav bar off a booking and brings it back on the list', async () => {
  const app = await renderApp();
  act(() => router.push('/shopper/bookings'));
  await waitFor(() => expect(app.getPathname()).toBe('/shopper/bookings'));
  expect(screen.getByRole('button', { name: 'Profile' })).toBeOnTheScreen();
  act(() => router.push('/shopper/bookings/9'));
  await waitFor(() => expect(app.getPathname()).toBe('/shopper/bookings/9'));
  expect(screen.queryByRole('button', { name: 'Profile' })).toBeNull();
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/bookings');
  expect(screen.getByRole('button', { name: 'Profile' })).toBeOnTheScreen();
});

it('returns from booking details to the bookings list before going home', async () => {
  const app = await renderApp();
  act(() => router.push('/shopper/bookings'));
  act(() => router.push('/shopper/bookings/9'));
  fireEvent.press(screen.getByRole('button', { name: 'Refresh booking' }));
  await screen.findByLabelText(/^Booking progress: /);
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/bookings');
  await nativeBack();
  expect(app.getPathname()).toBe('/shopper/home');
  expect(exitApp).not.toHaveBeenCalled();
});

it('leaves the booking on Back from the confirmation rather than showing a look-alike', async () => {
  const app = await renderApp();
  await openParcelCount();
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
  fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
  const policy = await screen.findByRole('checkbox', {
    name: 'I’ve checked the charges and agree to the booking policy',
  });
  await waitFor(() => expect(policy).toBeEnabled());
  fireEvent.press(policy);
  fireEvent.press(screen.getByRole('button', { name: 'Confirm booking' }));
  await screen.findByRole('header', { name: 'Your booking QR is ready' });

  await nativeBack();
  // Out of the booking entirely. It must never land on a second, plainer confirmation.
  expect(app.getPathname()).not.toMatch(/^\/shopper\/bookings\/\d/);
  expect(
    screen.queryByRole('header', { name: 'Your booking QR is ready' }),
  ).toBeNull();
  expect(exitApp).not.toHaveBeenCalled();
});

it('comes back to the confirmation from the booking QR, not to the status page', async () => {
  // The QR is the confirmation's own primary action, so backing out of it has to land where it
  // was opened from. Sending every exit to the status page took the shopper off the page they
  // were still reading — celebration hero and all — for pressing Back once.
  await renderApp();
  await openParcelCount();
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
  fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
  const policy = await screen.findByRole('checkbox', {
    name: 'I’ve checked the charges and agree to the booking policy',
  });
  await waitFor(() => expect(policy).toBeEnabled());
  fireEvent.press(policy);
  fireEvent.press(screen.getByRole('button', { name: 'Confirm booking' }));
  await screen.findByRole('header', { name: 'Your booking QR is ready' });

  fireEvent.press(screen.getByRole('button', { name: 'Open full-size QR' }));
  await screen.findByRole('header', { name: 'Booking QR' });

  await nativeBack();
  expect(
    await screen.findByRole('header', { name: 'Your booking QR is ready' }),
  ).toBeOnTheScreen();
  expect(exitApp).not.toHaveBeenCalled();
});

it('returns through individual parcels and payment without losing entered details', async () => {
  const app = await renderApp();
  await openParcelCount();
  fireEvent.press(screen.getByRole('button', { name: 'Add one parcel' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with 2 parcels' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  // Courier and tracking start open on every parcel.
  fireEvent.changeText(
    screen.getByLabelText('What it looks like'),
    'First parcel',
  );
  fireEvent.press(
    screen.getByRole('button', { name: /^Save and go to parcel/ }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  fireEvent.changeText(
    screen.getByLabelText('What it looks like'),
    'Second parcel',
  );
  await nativeBack();
  expect(screen.getByDisplayValue('First parcel')).toBeOnTheScreen();
  fireEvent.press(
    screen.getByRole('button', { name: /^Save and go to parcel/ }),
  );
  expect(screen.getByDisplayValue('Second parcel')).toBeOnTheScreen();
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
  fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
  await screen.findByText('Service fee');
  fireEvent.press(screen.getByRole('button', { name: 'Edit parcel 1' }));
  fireEvent.changeText(
    screen.getByLabelText('What it looks like'),
    'Edited first parcel',
  );
  await nativeBack();
  expect(
    screen.getByRole('header', { name: 'Check your parcels' }),
  ).toBeOnTheScreen();
  // The row reads the box (what's inside, size, payment); the edit itself is in the draft.
  expect(readDraft(1, -1)?.parcels[0]?.description).toBe('Edited first parcel');
  await nativeBack();
  expect(
    screen.getByRole('header', { name: 'How will you pay?' }),
  ).toBeOnTheScreen();
  // The edit changed the parcel cursor; return to the second parcel before
  // exercising Back through both parcels and then the count step.
  await nativeBack();
  // The line's box for parcel 2 jumps to it.
  fireEvent.press(screen.getByRole('button', { name: /^Parcel 2, / }));
  expect(screen.getByDisplayValue('Second parcel')).toBeOnTheScreen();
  await nativeBack();
  expect(screen.getByDisplayValue('Edited first parcel')).toBeOnTheScreen();
  await nativeBack();
  expect(
    screen.getByRole('header', { name: 'How many parcels?' }),
  ).toBeOnTheScreen();
  expect(app.getPathname()).toBe('/shopper/book/-1');
  expect(readDraft(1, -1)?.parcels.map((parcel) => parcel.description)).toEqual(
    ['Edited first parcel', 'Second parcel'],
  );
  expect(exitApp).not.toHaveBeenCalled();
});

it('consumes Back during submission and restores step navigation after a failed request', async () => {
  const app = await renderApp();
  await openParcelCount();
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue with 1 parcel' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Documents' }));
  fireEvent.press(
    screen.getByRole('button', { name: 'Continue to how you’ll pay' }),
  );
  fireEvent.press(screen.getByRole('radio', { name: 'Cash' }));
  fireEvent.press(screen.getByRole('button', { name: 'Review my booking' }));
  const policy = await screen.findByRole('checkbox', {
    name: 'I’ve checked the charges and agree to the booking policy',
  });
  await waitFor(() => expect(policy).toBeEnabled());
  fireEvent.press(policy);
  let rejectRequest!: (error: Error) => void;
  const create = jest.spyOn(bookingApi, 'create').mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        rejectRequest = reject;
      }),
  );
  try {
    fireEvent.press(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    await nativeBack();
    expect(
      screen.getByRole('header', { name: 'Check your parcels' }),
    ).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/shopper/book/-1');
    expect(exitApp).not.toHaveBeenCalled();
    await act(async () =>
      rejectRequest(new Error('Request unavailable. Try again.')),
    );
    await screen.findByText('Request unavailable. Try again.');
    await nativeBack();
    expect(
      screen.getByRole('header', { name: 'How will you pay?' }),
    ).toBeOnTheScreen();
    expect(readDraft(1, -1)?.method).toBe('cash');
  } finally {
    create.mockRestore();
  }
});
