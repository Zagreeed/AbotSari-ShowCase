import appConfig from '../app.json';

it('provides the Android splash drawable required by the Expo splash theme', () => {
  const plugin = appConfig.expo.plugins.find(
    (entry) => Array.isArray(entry) && entry[0] === 'expo-splash-screen',
  );

  expect(plugin).toEqual([
    'expo-splash-screen',
    expect.objectContaining({
      backgroundColor: '#FBF6EF',
      image: './assets/abotsari-logo-mobile.png',
      imageWidth: 120,
      resizeMode: 'contain',
    }),
  ]);
});

it('gives the launcher the AbotSari logo instead of the Android default', () => {
  const { existsSync } =
    jest.requireActual<typeof import('node:fs')>('node:fs');
  const { resolve } =
    jest.requireActual<typeof import('node:path')>('node:path');
  const { icon, android } = appConfig.expo;
  expect(android.adaptiveIcon).toEqual({
    foregroundImage: './assets/adaptive-icon.png',
    backgroundColor: '#FBF6EF',
  });
  for (const file of [icon, android.adaptiveIcon.foregroundImage])
    expect(existsSync(resolve(__dirname, '..', file))).toBe(true);
});

it('asks for the camera for QR scanning and documents, with one purpose string and no microphone', () => {
  const entry = (name: string) =>
    appConfig.expo.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === name,
    ) as [string, Record<string, unknown>] | undefined;
  const camera = entry('expo-camera')?.[1];
  const picker = entry('expo-image-picker')?.[1];
  expect(camera).toEqual({
    cameraPermission: expect.stringContaining('QR'),
    microphonePermission: false,
    recordAudioAndroid: false,
    barcodeScannerEnabled: true,
  });
  // Both plugins write the same iOS key; two different sentences would make the last one win.
  expect(picker?.cameraPermission).toBe(camera?.cameraPermission);
});
