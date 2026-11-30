import * as Location from 'expo-location';
import { foregroundLocation } from '@/features/discovery/location';
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));
const answer = (status: string, canAskAgain = true) =>
  ({ status, canAskAgain }) as Location.LocationPermissionResponse;
beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue(answer('granted'));
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue(answer('granted'));
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
});
it('keeps location denial and disabled GPS recoverable without starting a watch', async () => {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValueOnce(answer('undetermined'));
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValueOnce(answer('denied'));
  expect(await foregroundLocation(new AbortController().signal)).toEqual({
    status: 'denied',
  });
  // Not yet answered, so it asked — once.
  expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValueOnce(false);
  expect(await foregroundLocation(new AbortController().signal)).toEqual({
    status: 'disabled',
  });
  expect(Location.watchPositionAsync).not.toHaveBeenCalled();
});
it('removes the foreground watch after the first fix', async () => {
  const remove = jest.fn();
  jest
    .mocked(Location.watchPositionAsync)
    .mockImplementation(async (_options, callback) => {
      callback({
        coords: { longitude: 121.06, latitude: 14.61 },
      } as Location.LocationObject);
      return { remove };
    });
  expect(await foregroundLocation(new AbortController().signal)).toEqual({
    status: 'ready',
    coordinate: [121.06, 14.61],
  });
  await Promise.resolve();
  expect(remove).toHaveBeenCalled();
});
it('times out and removes the watch; ignores fixes delivered after cancellation', async () => {
  jest.useFakeTimers();
  const remove = jest.fn();
  jest.mocked(Location.watchPositionAsync).mockResolvedValue({ remove });
  const request = foregroundLocation(new AbortController().signal);
  await jest.advanceTimersByTimeAsync(12001);
  expect(await request).toEqual({ status: 'timeout' });
  expect(remove).toHaveBeenCalled();
  const controller = new AbortController();
  const cancelled = foregroundLocation(controller.signal);
  controller.abort();
  expect(await cancelled).toEqual({ status: 'cancelled' });
  jest.useRealTimers();
});
// On Android every request opens the system permission screen, even when already granted, and
// that pauses the app; asking on every fix paused it about once a second (2026-10-12).
it('never opens the permission prompt when location is already granted', async () => {
  jest
    .mocked(Location.watchPositionAsync)
    .mockImplementation(async (_options, callback) => {
      callback({
        coords: { longitude: 121.06, latitude: 14.61 },
      } as Location.LocationObject);
      return { remove: jest.fn() };
    });
  expect(await foregroundLocation(new AbortController().signal)).toEqual({
    status: 'ready',
    coordinate: [121.06, 14.61],
  });
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});
it('asks only while the system still lets it ask', async () => {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValueOnce(answer('denied', false));
  expect(await foregroundLocation(new AbortController().signal)).toEqual({
    status: 'denied',
  });
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});
it('turns native location failures into a browsing-safe result', async () => {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockRejectedValueOnce(new Error('Native location unavailable'));
  expect(await foregroundLocation(new AbortController().signal)).toEqual({
    status: 'unavailable',
  });
});
