export function mapConfiguration() {
  // Expo only inlines direct EXPO_PUBLIC access. Validate at use time, never import time.
  const key = process.env.EXPO_PUBLIC_MAPTILER_API_KEY?.trim();
  return key
    ? {
        key,
        styleUrl: `https://api.maptiler.com/maps/streets-v4/style.json?key=${encodeURIComponent(key)}`,
      }
    : null;
}

export function unsupportedMapRuntime(
  platform: string,
  executionEnvironment: string | undefined,
) {
  if (executionEnvironment === 'storeClient')
    return 'The map needs the AbotSari app. Install it from your app store, then open it there.';
  if (platform !== 'android' && platform !== 'ios')
    return 'The map works in the AbotSari app for Android.';
  return null;
}
