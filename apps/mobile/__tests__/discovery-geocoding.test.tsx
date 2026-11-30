import { act, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { useDiscovery } from '@/features/discovery/use-discovery';
import { geocode } from '@/features/discovery/geocoding';

jest.mock('@/features/discovery/location', () => ({
  foregroundLocation: jest.fn().mockResolvedValue({ status: 'denied' }),
  lastKnownLocation: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/features/discovery/geocoding', () => ({
  geocode: jest.fn().mockResolvedValue([]),
}));

it('does not geocode on entry, settled map pans, or address selection', async () => {
  jest.useFakeTimers();
  const client = new QueryClient({
    defaultOptions: {
      queries: { enabled: false, retry: false, gcTime: Infinity },
    },
  });
  const { result, unmount } = renderHook(() => useDiscovery(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  try {
    await act(async () => jest.advanceTimersByTime(1000));
    expect(geocode).not.toHaveBeenCalled();
    act(() => result.current.setArea([121.1, 14.6]));
    await act(async () => jest.advanceTimersByTime(1000));
    expect(geocode).not.toHaveBeenCalled();
    act(() =>
      result.current.chooseAddress({
        id: 'address',
        label: 'Selected address',
        coordinate: [121.2, 14.7],
      }),
    );
    await act(async () => jest.advanceTimersByTime(1000));
    expect(result.current.center).toEqual([121.2, 14.7]);
    expect(geocode).not.toHaveBeenCalled();
  } finally {
    unmount();
    client.clear();
    jest.useRealTimers();
  }
});
