import { act, renderHook } from '@testing-library/react-native';
import { useAddressSearch } from '@/features/discovery/use-address-search';
import { geocode } from '@/features/discovery/geocoding';
import type { AddressResult } from '@/features/discovery/types';

jest.mock('@/features/discovery/geocoding', () => ({ geocode: jest.fn() }));
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());
it('debounces, aborts superseded searches and ignores stale responses', async () => {
  let finishFirst!: (results: AddressResult[]) => void;
  jest
    .mocked(geocode)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    )
    .mockResolvedValueOnce([
      { id: 'new', label: 'New area', coordinate: [121, 14] },
    ]);
  const { result, rerender, unmount } = renderHook(
    ({ query }: { query: string }) => useAddressSearch(query, true),
    { initialProps: { query: 'old' } },
  );
  act(() => jest.advanceTimersByTime(349));
  expect(geocode).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1));
  const firstSignal = jest.mocked(geocode).mock.calls[0]![1];
  rerender({ query: 'new' });
  expect(firstSignal.aborted).toBe(true);
  await act(async () => jest.advanceTimersByTime(350));
  await act(async () =>
    finishFirst([{ id: 'old', label: 'Old area', coordinate: [122, 15] }]),
  );
  expect(result.current.results.map((result) => result.id)).toEqual(['new']);
  act(() => jest.advanceTimersByTime(10000));
  expect(result.current.error).toBe(false);
  unmount();
});
it('aborts when search closes and offers recovery after timeout', async () => {
  jest.mocked(geocode).mockImplementation(() => new Promise(() => {}));
  const { result, rerender } = renderHook(
    ({ enabled }: { enabled: boolean }) => useAddressSearch('Cubao', enabled),
    { initialProps: { enabled: true } },
  );
  act(() => jest.advanceTimersByTime(350));
  const signal = jest.mocked(geocode).mock.calls[0]![1];
  act(() => jest.advanceTimersByTime(10000));
  expect(signal.aborted).toBe(true);
  expect(result.current.error).toBe(true);
  act(() => result.current.retry());
  act(() => jest.advanceTimersByTime(350));
  const retrySignal = jest.mocked(geocode).mock.calls[1]![1];
  rerender({ enabled: false });
  expect(retrySignal.aborted).toBe(true);
  expect(result.current.results).toEqual([]);
});
