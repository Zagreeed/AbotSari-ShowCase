/* eslint-disable @typescript-eslint/no-require-imports -- Route evaluation is the regression under test. */
// Reproduce an older development APK: native packages throw if evaluated.
jest.mock('@react-native-community/datetimepicker', () => {
  throw new Error('RNCDatePicker could not be found');
});
jest.mock('expo-clipboard', () => {
  throw new Error("Cannot find native module 'ExpoClipboard'");
});
jest.mock('expo-image-picker', () => {
  throw new Error("Cannot find native module 'ExponentImagePicker'");
});
jest.mock('react-native-qrcode-svg', () => 'QRCode');

it.each([
  ['booking wizard', () => require('@/app/(private)/shopper/book/[store]')],
  ['booking details', () => require('@/app/(private)/shopper/bookings/[id]')],
  ['booking list', () => require('@/app/(private)/shopper/bookings/index')],
])(
  'loads the %s route without evaluating optional native features',
  (_name, load) => {
    expect(typeof load().default).toBe('function');
  },
);
