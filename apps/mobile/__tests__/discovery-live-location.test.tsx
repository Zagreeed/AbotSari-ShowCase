import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useDiscovery } from '@/features/discovery/use-discovery';
import {
  foregroundLocation,
  type LocationResult,
} from '@/features/discovery/location';
import { useLiveStores } from '@/features/discovery/live-stores';
import { fixtureStores } from '../test-fixtures/stores';

jest.mock('@/features/discovery/location', () => ({
  foregroundLocation: jest.fn(),
  lastKnownLocation: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/features/discovery/live-stores', () => ({
  useLiveStores: jest.fn(),
  storePreview: (store: unknown) => store,
}));

function renderDiscovery() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { enabled: false, retry: false, gcTime: Infinity },
    },
  });
  return renderHook(() => useDiscovery(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLiveStores).mockReturnValue({
    data: {
      pages: [{ data: [{ ...fixtureStores[0], coordinate: [123.9, 10.3] }] }],
    },
    isPending: false,
  } as never);
});

it('searches and shows stores near the initial device location outside the default area', async () => {
  jest
    .mocked(foregroundLocation)
    .mockResolvedValue({ status: 'ready', coordinate: [123.9, 10.3] });
  const { result } = renderDiscovery();
  await waitFor(() => expect(result.current.locationStatus).toBe('ready'));
  expect(useLiveStores).toHaveBeenLastCalledWith([123.9, 10.3], '', true);
  expect(result.current.center).toEqual([123.9, 10.3]);
  expect(result.current.stores).toHaveLength(1);
});

it('keeps the default search area when location permission is denied', async () => {
  jest.mocked(foregroundLocation).mockResolvedValue({ status: 'denied' });
  const { result } = renderDiscovery();
  await waitFor(() => expect(result.current.locationStatus).toBe('denied'));
  expect(useLiveStores).toHaveBeenLastCalledWith([121.062, 14.616], '', true);
  expect(result.current.center).toEqual([121.062, 14.616]);
});

it('does not replace an area chosen while the initial location request is pending', async () => {
  let finish!: (value: LocationResult) => void;
  jest.mocked(foregroundLocation).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result } = renderDiscovery();
  act(() =>
    result.current.chooseAddress({
      id: 'chosen',
      label: 'Chosen area',
      coordinate: [122, 11],
    }),
  );
  await act(async () => finish({ status: 'ready', coordinate: [123.9, 10.3] }));
  expect(useLiveStores).toHaveBeenLastCalledWith([122, 11], '', true);
  expect(result.current.center).toEqual([122, 11]);
  expect(result.current.location).toEqual([123.9, 10.3]);
});

// Android's permission prompt pauses the app, which React Native reports as a trip to the
// background. Cancelling on that, then retrying on return, asked again forever (2026-10-12).
it('keeps the first location request through a background-and-back, and asks once', async () => {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  const subscribe = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    });
  let finish!: (value: LocationResult) => void;
  jest.mocked(foregroundLocation).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result } = renderDiscovery();
  act(() => {
    listeners.forEach((listener) => listener('background'));
    listeners.forEach((listener) => listener('active'));
  });
  await act(async () => finish({ status: 'ready', coordinate: [123.9, 10.3] }));
  expect(foregroundLocation).toHaveBeenCalledTimes(1);
  expect(result.current.center).toEqual([123.9, 10.3]);
  expect(result.current.locationStatus).toBe('ready');
  subscribe.mockRestore();
});

it('waits for the first location answer before searching', async () => {
  let finish!: (value: LocationResult) => void;
  jest.mocked(foregroundLocation).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result } = renderDiscovery();
  expect(result.current.ready).toBe(false);
  expect(result.current.loading).toBe(true);
  expect(useLiveStores).toHaveBeenLastCalledWith([121.062, 14.616], '', false);
  await act(async () => finish({ status: 'ready', coordinate: [123.9, 10.3] }));
  expect(result.current.ready).toBe(true);
  expect(useLiveStores).toHaveBeenLastCalledWith([123.9, 10.3], '', true);
});

it('keeps the searched area for a settle within 1 km and re-searches past it', async () => {
  jest
    .mocked(foregroundLocation)
    .mockResolvedValue({ status: 'ready', coordinate: [123.9, 10.3] });
  const { result } = renderDiscovery();
  await waitFor(() => expect(result.current.ready).toBe(true));
  // About 550 m east: the 5 km results already cover it.
  act(() => result.current.setArea([123.905, 10.3]));
  expect(useLiveStores).toHaveBeenLastCalledWith([123.9, 10.3], '', true);
  // About 5.5 km east, rounded to about 100 m so the query key is stable.
  act(() => result.current.setArea([123.95012, 10.30049]));
  expect(useLiveStores).toHaveBeenLastCalledWith([123.95, 10.3], '', true);
});

it('returns to the shopper’s location rather than the default area', async () => {
  jest
    .mocked(foregroundLocation)
    .mockResolvedValue({ status: 'ready', coordinate: [123.9, 10.3] });
  const { result } = renderDiscovery();
  await waitFor(() => expect(result.current.locationStatus).toBe('ready'));
  act(() =>
    result.current.chooseAddress({
      id: 'far',
      label: 'Far away',
      coordinate: [122, 11],
    }),
  );
  expect(result.current.stores).toHaveLength(0);
  act(() => result.current.returnToDefault());
  expect(result.current.center).toEqual([123.9, 10.3]);
  expect(result.current.stores).toHaveLength(1);
});
