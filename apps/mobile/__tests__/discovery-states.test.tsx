import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { bookingApi } from '@/features/booking/booking-api';
import { DiscoveryScreen } from '@/features/discovery/discovery-screen';
import { geocode } from '@/features/discovery/geocoding';
import { foregroundLocation } from '@/features/discovery/location';
import type { DiscoveryMapProps } from '@/features/discovery/map-types';

let mockMapProps: DiscoveryMapProps;
let mockLive: {
  data?: { pages: { data: unknown[] }[] };
  isPending: boolean;
  error: Error | null;
  refetch: jest.Mock;
};
jest.mock('expo-router', () => ({
  useFocusEffect: require('react').useEffect,
  useLocalSearchParams: () => ({}),
  router: { push: jest.fn() },
}));
jest.mock('@/features/booking/booking-native', () => ({
  copyText: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/features/discovery/location', () => ({
  foregroundLocation: jest.fn(),
  lastKnownLocation: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/features/discovery/geocoding', () => ({ geocode: jest.fn() }));
jest.mock('@/features/discovery/map-boundary', () => ({
  MapBoundary: (props: DiscoveryMapProps) => {
    mockMapProps = props;
    return null;
  },
}));
jest.mock('@/features/discovery/live-stores', () => ({
  useLiveStores: () => ({
    hasNextPage: false,
    isFetchingNextPage: false,
    isRefetching: false,
    dataUpdatedAt: Date.parse('2026-10-14T01:38:00Z'),
    fetchNextPage: jest.fn(),
    ...mockLive,
  }),
  storePreview: (store: unknown) => store,
}));
jest.mock('@/features/booking/booking-api', () => ({
  bookingApi: {
    store: jest.fn(),
    availability: jest.fn(),
    ratings: jest.fn(() => new Promise(() => {})),
  },
}));

const stores = () => require('../test-fixtures/stores').fixtureStores;

beforeEach(() => {
  jest.clearAllMocks();
  onlineManager.setOnline(true);
  mockLive = {
    data: { pages: [{ data: stores() }] },
    isPending: false,
    error: null,
    refetch: jest.fn(),
  };
  jest.mocked(foregroundLocation).mockResolvedValue({
    status: 'ready',
    coordinate: [121.062, 14.616],
  });
  jest.mocked(geocode).mockResolvedValue([]);
  jest.mocked(bookingApi.store).mockImplementation(() => new Promise(() => {}));
});
afterAll(() => onlineManager.setOnline(true));

async function show() {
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
  await waitFor(() => expect(mockMapProps).toBeDefined());
}

it('nearby: the dock counts stores and available ones, stalls carry their word and fee', async () => {
  await show();
  await waitFor(() =>
    expect(screen.getByText(/3 within 5 km/)).toBeOnTheScreen(),
  );
  expect(screen.getByText(/2 available/)).toBeOnTheScreen();
  expect(screen.getAllByText('Bukas').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Sarado').length).toBeGreaterThan(0);
  expect(screen.getAllByText('₱25').length).toBeGreaterThan(0);
});

it('nearby-collapsed: an awning tab with the same counts', async () => {
  await show();
  fireEvent.press(await screen.findByTestId('collapse-nearby'));
  expect(screen.getByText('3 stores nearby')).toBeOnTheScreen();
  expect(screen.getByText('2 available now')).toBeOnTheScreen();
  fireEvent.press(screen.getByTestId('expand-nearby'));
  expect(screen.getByTestId('store-card-aling-nena')).toBeOnTheScreen();
});

it('nearby-loading: stall skeletons and no false count', async () => {
  mockLive = { ...mockLive, data: undefined, isPending: true };
  await show();
  expect(
    screen.getAllByLabelText('Finding stores near you').length,
  ).toBeGreaterThan(0);
  expect(screen.queryByText(/within 5 km/)).toBeNull();
});

it('nearby-empty: with a filter on, Reset filters and Return to my location', async () => {
  // Every store nearby is open, so showing only closed ones leaves none.
  mockLive = { ...mockLive, data: { pages: [{ data: stores().slice(0, 2) }] } };
  await show();
  fireEvent.press(
    screen.getByRole('checkbox', { name: 'Sarado, Unavailable' }),
  );
  expect(
    await screen.findByText('No stores match within 5 km.'),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Availability filters are on. Clearing them may bring stores back.',
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getAllByRole('button', { name: 'Return to my location' }).length,
  ).toBeGreaterThan(0);
  fireEvent.press(screen.getAllByRole('button', { name: 'Reset filters' })[0]!);
  expect(screen.queryByText('No stores match within 5 km.')).toBeNull();
});

it('nearby-location-off: the notice replaces the count, and there is no dot', async () => {
  jest.mocked(foregroundLocation).mockResolvedValue({ status: 'denied' });
  await show();
  expect(
    await screen.findByText(
      'Location permission is off. Search or browse the default area.',
    ),
  ).toBeOnTheScreen();
  expect(mockMapProps.location).toBeFalsy();
});

it('nearby-offline: nothing cached says offline, with a way back', async () => {
  mockLive = { ...mockLive, data: { pages: [{ data: [] }] } };
  act(() => onlineManager.setOnline(false));
  await show();
  expect(await screen.findByText('You are offline.')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Return to my location' }),
  ).toBeOnTheScreen();
});

it('nearby-error: a danger notice and Refresh nearby stores', async () => {
  mockLive = { ...mockLive, data: undefined, error: new Error('boom') };
  await show();
  expect(
    await screen.findByText('Could not load nearby stores.'),
  ).toBeOnTheScreen();
  fireEvent.press(
    screen.getByRole('button', { name: 'Refresh nearby stores' }),
  );
  expect(mockLive.refetch).toHaveBeenCalled();
});

it('store-details-failed: what the listing had, a warning, and Try again', async () => {
  jest.mocked(bookingApi.store).mockRejectedValue(new Error('down'));
  await show();
  fireEvent.press(await screen.findByTestId('store-card-aling-nena'));
  expect(
    await screen.findByText('Some details could not load.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Aling Nena’s Sari-Sari Store')).toBeOnTheScreen();
  fireEvent.press(screen.getByTestId('retry-store-details'));
  expect(mockLive.refetch).toHaveBeenCalled();
});

describe('search', () => {
  it('search-focused: stores near you lead, places wait for three characters', async () => {
    await show();
    fireEvent.press(await screen.findByTestId('open-search'));
    expect(screen.getByText('Stores near you')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Type at least 3 characters to search streets and places.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Return to my location')).toBeOnTheScreen();
  });

  it('search-typing: store matches and street plates', async () => {
    jest.mocked(geocode).mockResolvedValue([
      {
        id: 'p1',
        label: 'Alibangbang Street, Lahug, Cebu City',
        coordinate: [123.9, 10.3],
      },
    ]);
    await show();
    fireEvent.press(await screen.findByTestId('open-search'));
    fireEvent.changeText(
      screen.getByLabelText('Find stores or pickup areas'),
      'ali',
    );
    expect(await screen.findByText('Lahug, Cebu City')).toBeOnTheScreen();
    expect(screen.getByText('3 matches')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByLabelText(
        'Move the map to Alibangbang Street, Lahug, Cebu City',
      ),
    );
    expect(screen.queryByTestId('search-page')).toBeNull();
    expect(mockMapProps.center).toEqual([123.9, 10.3]);
  });

  it('search-loading: place skeletons while the geocoder is out', async () => {
    jest.mocked(geocode).mockImplementation(() => new Promise(() => {}));
    await show();
    fireEvent.press(await screen.findByTestId('open-search'));
    fireEvent.changeText(
      screen.getByLabelText('Find stores or pickup areas'),
      'rosal',
    );
    expect(await screen.findByLabelText('Searching places')).toBeOnTheScreen();
  });

  it('search-address-error: a warning with Retry, while store names still match', async () => {
    jest.mocked(geocode).mockRejectedValue(new Error('down'));
    await show();
    fireEvent.press(await screen.findByTestId('open-search'));
    fireEvent.changeText(
      screen.getByLabelText('Find stores or pickup areas'),
      'ros',
    );
    expect(
      await screen.findByText('Address search is unavailable.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('3 matches')).toBeOnTheScreen();
    jest.mocked(geocode).mockResolvedValue([]);
    fireEvent.press(
      screen.getByRole('button', { name: 'Retry address search' }),
    );
    await waitFor(() =>
      expect(screen.queryByText('Address search is unavailable.')).toBeNull(),
    );
  });

  it('search-none: nothing matches, and one button resets filters and search', async () => {
    mockLive = { ...mockLive, data: { pages: [{ data: [] }] } };
    await show();
    fireEvent.press(await screen.findByTestId('open-search'));
    fireEvent.changeText(
      screen.getByLabelText('Find stores or pickup areas'),
      'xyz',
    );
    expect(await screen.findByText('Nothing matches “xyz”.')).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('button', { name: 'Reset filters and search' }),
    );
    expect(screen.queryByText('Nothing matches “xyz”.')).toBeNull();
  });
});
