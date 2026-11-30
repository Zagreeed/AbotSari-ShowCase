import type { Coordinate } from './types';
import type * as ExpoLocation from 'expo-location';

export type LocationResult =
  | { status: 'ready'; coordinate: Coordinate }
  | { status: 'denied' | 'disabled' | 'timeout' | 'unavailable' | 'cancelled' };

/** A single foreground fix. The watch is removed on completion, timeout, background, or unmount. */
export async function foregroundLocation(
  signal: AbortSignal,
): Promise<LocationResult> {
  if (signal.aborted) return { status: 'cancelled' };
  let subscription: ExpoLocation.LocationSubscription | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish: (value: LocationResult) => void = () => {};
  let done = false;
  const result = new Promise<LocationResult>((resolve) => {
    finish = (value) => {
      if (!done) {
        done = true;
        resolve(value);
        subscription?.remove();
      }
    };
  });
  const abort = () => finish({ status: 'cancelled' });
  signal.addEventListener('abort', abort);
  void (async () => {
    try {
      // Metro resolves this statically but evaluates the native module only on entry.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const location: typeof ExpoLocation = require('expo-location');
      if (done) return;
      // Read before asking: on Android every request opens the system permission screen, even
      // when already granted, and that pauses the app. Ask only when there is something to ask.
      let permission = await location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted' && permission.canAskAgain)
        permission = await location.requestForegroundPermissionsAsync();
      if (done) return;
      if (permission.status !== 'granted') return finish({ status: 'denied' });
      timer = setTimeout(() => finish({ status: 'timeout' }), 12000);
      if (!(await location.hasServicesEnabledAsync()))
        return finish({ status: 'disabled' });
      if (done) return;
      subscription = await location.watchPositionAsync(
        { accuracy: location.Accuracy.Balanced },
        (fix) => {
          finish({
            status: 'ready',
            coordinate: [fix.coords.longitude, fix.coords.latitude],
          });
        },
        () => finish({ status: 'unavailable' }),
      );
      if (done) subscription.remove();
    } catch {
      finish({ status: 'unavailable' });
    }
  })();
  try {
    return await result;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
    subscription?.remove();
  }
}

/**
 * Where the phone last was, only if location is already allowed: never prompts, never waits for a
 * fresh fix, and answers null rather than throwing. For backdrops, not for anything that is saved.
 */
export async function lastKnownLocation(): Promise<Coordinate | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const location: typeof ExpoLocation = require('expo-location');
    if ((await location.getForegroundPermissionsAsync()).status !== 'granted')
      return null;
    const fix = await location.getLastKnownPositionAsync();
    return fix ? [fix.coords.longitude, fix.coords.latitude] : null;
  } catch {
    return null;
  }
}
