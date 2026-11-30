import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { bookingApi } from '@/features/booking/booking-api';
import { router } from 'expo-router';
import { BackHandler, ToastAndroid } from 'react-native';
import { copyText } from '@/features/booking/booking-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { DiscoveryScreen } from '@/features/discovery/discovery-screen';
import { useShopperShell } from '@/stores/shopper-shell-store';
import { foregroundLocation } from '@/features/discovery/location';
import type { DiscoveryMapProps } from '@/features/discovery/map-types';
let mockMapProps: DiscoveryMapProps;
let mockMapMounts = 0;
// Real-motion runs: a slide that can be interrupted before it finishes.
const mockMotion = { reduced: true, finished: true };
jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  useReducedMotion: () => mockMotion.reduced,
  withTiming: (
    to: number,
    _config: unknown,
    done?: (finished: boolean) => void,
  ) => {
    done?.(mockMotion.finished);
    return to;
  },
}));
jest.mock('expo-router', () => ({
  useFocusEffect: require('react').useEffect,
  useLocalSearchParams: () => ({}),
  router: { push: jest.fn() },
}));
jest.mock('@/features/auth/session-provider', () => ({
  useSession: () => ({
    user: { name: 'Ana Santos', email: 'ana@example.com' },
    logout: jest.fn(),
  }),
}));
jest.mock('@/features/booking/booking-native', () => ({
  copyText: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/features/discovery/location', () => ({
  foregroundLocation: jest.fn(),
  lastKnownLocation: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/features/discovery/geocoding', () => ({
  geocode: jest.fn().mockResolvedValue([]),
}));
jest.mock('@/features/discovery/map-boundary', () => ({
  MapBoundary: (props: DiscoveryMapProps) => {
    const React = require('react');
    React.useEffect(() => {
      mockMapMounts++;
    }, []);
    mockMapProps = props;
    return null;
  },
}));
jest.mock('@/features/discovery/live-stores', () => {
  const data = {
    pages: [
      {
        data: require('../test-fixtures/stores').fixtureStores.map(
          (s: { availability: string }) => ({
            ...s,
            availability:
              s.availability === 'Unavailable' ? 'Unavailable' : 'Available',
          }),
        ),
      },
    ],
  };
  return {
    useLiveStores: () => ({ data, isPending: false, hasNextPage: false }),
    storePreview: (store: unknown) => store,
  };
});
jest.mock('@/features/booking/booking-api', () => ({
  bookingApi: {
    store: jest.fn(() => new Promise(() => {})),
    availability: jest.fn(),
    ratings: jest.fn(),
  },
}));
beforeEach(() => {
  jest.clearAllMocks();
  mockMapMounts = 0;
  mockMotion.reduced = true;
  mockMotion.finished = true;
  jest.mocked(foregroundLocation).mockResolvedValue({ status: 'denied' });
});
async function renderDiscovery() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: Infinity } },
        })
      }
    >
      <GestureHandlerRootView>
        <DiscoveryScreen />
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
  // The map mounts once the first location request answers.
  await waitFor(() => expect(mockMapMounts).toBe(1));
}
it('shares filters and selection between map and cards without remounting the map', async () => {
  await renderDiscovery();
  expect(mockMapProps.stores).toHaveLength(3);
  fireEvent.press(
    screen.getByRole('checkbox', { name: 'Sarado, Unavailable' }),
  );
  expect(mockMapProps.stores.map((store) => store.id)).toEqual(['tita-rosa']);
  expect(screen.queryByTestId('store-card-aling-nena')).toBeNull();
  fireEvent.press(screen.getByTestId('store-card-tita-rosa'));
  expect(mockMapProps.selectedId).toBe('tita-rosa');
  expect(screen.getByTestId('store-sheet-selected')).toBeOnTheScreen();
  expect(screen.queryByText('0 of 10 slots open')).toBeNull();
  // A store that is not taking bookings says so above its disabled Book.
  expect(
    screen.getByText(
      'This store isn’t taking bookings right now. Check back later or pick another store.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Book this store' }),
  ).toBeDisabled();
  fireEvent(
    screen.getByRole('button', { name: 'Expand store preview' }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'escape' } },
  );
  fireEvent.press(
    screen.getByRole('checkbox', { name: 'Sarado, Unavailable' }),
  );
  expect(mockMapProps.stores).toHaveLength(3);
  act(() => mockMapProps.onSelect('aling-nena'));
  expect(screen.getByText('Aling Nena’s Sari-Sari Store')).toBeOnTheScreen();
  expect(mockMapMounts).toBe(1);
});
it('expands, collapses, dismisses and explains deferred booking', async () => {
  jest
    .mocked(bookingApi.availability)
    .mockResolvedValue({ is_bookable: true, unavailable_reasons: [] } as never);
  jest.mocked(bookingApi.ratings).mockResolvedValue({
    data: [
      {
        id: 1,
        score: 4,
        comment: 'Friendly owner',
        created_at: '2026-09-01T02:00:00Z',
        updated_at: '2026-09-01T02:00:00Z',
      },
    ],
    meta: { current_page: 1, last_page: 1 },
  } as never);
  await renderDiscovery();
  fireEvent.press(screen.getByTestId('store-card-aling-nena'));
  expect(screen.queryByText('Full details')).toBeNull();
  expect(bookingApi.ratings).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Expand store preview' }));
  expect(screen.getByTestId('store-sheet-expanded')).toBeOnTheScreen();
  expect(screen.getByText('Payments and COD')).toBeOnTheScreen();
  // COD terms come from the store's cod_options, trailing zeros dropped. Each offered service
  // shows its short terms; its full sentence is one tap away.
  expect(screen.getByText('2% fee, up to ₱100,000')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: /Prepay COD online/ }));
  expect(
    screen.getByText(
      'Pay by GCash or Maya before delivery and the store pays your courier in cash. 2% fee. Up to ₱100,000 COD per booking.',
    ),
  ).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: /Deferred COD/ }));
  expect(
    screen.getByText(
      'The store pays your courier and you repay it in cash at pickup, plus a 3% fee. Up to ₱1,500 per booking. On-Demand only.',
    ),
  ).toBeOnTheScreen();
  // Copying the address answers with a toast, not text in the sheet.
  const toast = jest
    .spyOn(ToastAndroid, 'show')
    .mockImplementation(() => undefined);
  fireEvent.press(screen.getByRole('button', { name: 'Copy store address' }));
  await waitFor(() =>
    expect(toast).toHaveBeenCalledWith(
      'Store address copied',
      ToastAndroid.SHORT,
    ),
  );
  expect(copyText).toHaveBeenCalledWith(expect.any(String), 'store address');
  expect(screen.getByText('Medium')).toBeOnTheScreen();
  // Booking types are informational tiles, not choices.
  expect(screen.getByText('Pre-Scheduled')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Walk-In' })).toBeNull();
  // Reviews load once the sheet is open, as pinned notes, with a way to all of them.
  expect(await screen.findByText('“Friendly owner”')).toBeOnTheScreen();
  expect(screen.getByLabelText('4 out of 5 stars')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('link', { name: 'See all 124 reviews' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/shopper/reviews/[store]',
    params: { store: 'aling-nena', name: 'Aling Nena’s Sari-Sari Store' },
  });
  fireEvent.press(screen.getByRole('button', { name: 'Book this store' }));
  await waitFor(() =>
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/shopper/book/[store]',
      params: { store: 'aling-nena' },
    }),
  );
  fireEvent.press(
    screen.getAllByRole('button', { name: 'Collapse store preview' })[0]!,
  );
  expect(screen.getByTestId('store-sheet-selected')).toBeOnTheScreen();
  fireEvent.press(
    screen.getByRole('button', { name: 'Return to map focused on this store' }),
  );
  expect(screen.queryByTestId('store-sheet-selected')).toBeNull();
  expect(mockMapProps.center).toEqual([121.0631, 14.6164]);
});
it('handles Android Back in sheet order before normal navigation', async () => {
  let back: (() => boolean | null | undefined) | undefined;
  const listener = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_name, callback) => {
      back = () =>
        callback({ type: 'hardwareBackPress', timeStamp: Date.now() });
      return { remove: jest.fn() };
    });
  await renderDiscovery();
  fireEvent.press(screen.getByTestId('store-card-mang-jo'));
  fireEvent.press(screen.getByRole('button', { name: 'Expand store preview' }));
  act(() => {
    expect(back?.()).toBe(true);
  });
  expect(screen.getByTestId('store-sheet-selected')).toBeOnTheScreen();
  act(() => {
    expect(back?.()).toBe(true);
  });
  expect(screen.queryByTestId('store-sheet-selected')).toBeNull();
  expect(back?.()).toBe(false);
  listener.mockRestore();
});
it('collapses nearby cards while keeping map selection and reopening available', async () => {
  await renderDiscovery();
  const expandedPadding = mockMapProps.padding.bottom;
  fireEvent.press(
    screen.getByRole('button', { name: 'Collapse nearby pickup stores' }),
  );
  expect(screen.queryByTestId('store-card-aling-nena')).toBeNull();
  expect(mockMapProps.padding.bottom).toBeLessThan(expandedPadding);
  expect(mockMapProps.stores).toHaveLength(3);
  act(() => mockMapProps.onSelect('aling-nena'));
  fireEvent(
    screen.getByRole('button', { name: 'Expand store preview' }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'escape' } },
  );
  fireEvent.press(
    screen.getByRole('button', { name: /Show nearby pickup stores/ }),
  );
  expect(screen.getByTestId('store-card-aling-nena')).toBeOnTheScreen();
  expect(mockMapMounts).toBe(1);
});
it('collapses the nearby dock with a swipe down, and springs back from a short one', async () => {
  await renderDiscovery();
  act(() =>
    fireGestureHandler(getByGestureTestId('nearby-dock-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: 12, velocityY: 0 },
    ]),
  );
  expect(screen.getByTestId('store-card-aling-nena')).toBeOnTheScreen();
  act(() =>
    fireGestureHandler(getByGestureTestId('nearby-dock-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: 300, velocityY: 900 },
    ]),
  );
  expect(screen.queryByTestId('store-card-aling-nena')).toBeNull();
  expect(
    screen.getByRole('button', { name: /Show nearby pickup stores/ }),
  ).toBeOnTheScreen();
});
it('keeps details mounted and allows a continuous drag through preview to dismissal', async () => {
  await renderDiscovery();
  fireEvent.press(screen.getByTestId('store-card-aling-nena'));
  const details = screen.getByText('Payments and COD');
  act(() =>
    fireGestureHandler(getByGestureTestId('store-sheet-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: -400, velocityY: -600 },
    ]),
  );
  expect(screen.getByTestId('store-sheet-expanded')).toBeOnTheScreen();
  expect(screen.getByText('Payments and COD')).toBe(details);
  act(() =>
    fireGestureHandler(getByGestureTestId('store-sheet-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: 1000, velocityY: 800 },
    ]),
  );
  expect(screen.queryByTestId('store-sheet-expanded')).toBeNull();
  expect(screen.queryByTestId('store-sheet-selected')).toBeNull();
  expect(mockMapProps.selectedId).toBeNull();
});
it('returns to the shopper’s location, not the default area, once located', async () => {
  await renderDiscovery();
  jest
    .mocked(foregroundLocation)
    .mockResolvedValueOnce({ status: 'ready', coordinate: [120.5, 14.5] });
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Locate me' })),
  );
  expect(mockMapProps.location).toEqual([120.5, 14.5]);
  expect(mockMapProps.stores).toHaveLength(0);
  fireEvent.press(
    screen.getByRole('button', { name: 'Return to my location' }),
  );
  expect(mockMapProps.center).toEqual([120.5, 14.5]);
  expect(mockMapProps.stores).toHaveLength(0);
});

it('still closes the store when its slide away is interrupted, so the nav and the dock come back', async () => {
  mockMotion.reduced = false;
  mockMotion.finished = false;
  await renderDiscovery();
  fireEvent.press(screen.getByTestId('store-card-aling-nena'));
  expect(useShopperShell.getState().homeNavHidden).toBe(true);
  act(() =>
    fireGestureHandler(getByGestureTestId('store-sheet-pan'), [
      { translationY: 0, velocityY: 0 },
      { translationY: 1000, velocityY: 800 },
    ]),
  );
  expect(mockMapProps.selectedId).toBeNull();
  expect(screen.getByTestId('store-card-aling-nena')).toBeOnTheScreen();
  expect(useShopperShell.getState().homeNavHidden).toBe(false);
});
