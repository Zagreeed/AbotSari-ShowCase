import { Platform, TurboModuleRegistry } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import {
  copyText,
  imageUpload,
  loadBookingDateTimePicker,
  selectBookingProof,
} from '@/features/booking/booking-native';

// What expo-file-system reads from disk for each picked copy, by uri.
const mockFiles: Record<string, { size: number; type: string }> = {};
jest.mock('expo-file-system', () => ({
  File: class {
    constructor(uri: string) {
      Object.assign(this, mockFiles[uri]);
    }
  },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));
jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
const originalPlatform = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: 'android',
  });
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  jest.mocked(requireOptionalNativeModule).mockReturnValue(null);
});
afterEach(() => {
  jest.restoreAllMocks();
  Object.defineProperty(Platform, 'OS', originalPlatform);
});
it('explains the required APK update before invoking unavailable native features', async () => {
  await expect(loadBookingDateTimePicker()).rejects.toThrow(
    'Picking a date and time needs a newer version of AbotSari. Update the app',
  );
  await expect(copyText('09123456789')).rejects.toThrow(
    'Copying the account number needs a newer version',
  );
  await expect(selectBookingProof()).rejects.toThrow('Adding a payment photo');
  expect(DateTimePickerAndroid.open).not.toHaveBeenCalled();
  expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
});
it('loads the installed date/time picker only when all required Android modules exist', async () => {
  jest
    .mocked(TurboModuleRegistry.get)
    .mockImplementation((name) => (name === 'RNCTimePicker' ? null : {}));
  await expect(loadBookingDateTimePicker()).rejects.toThrow(
    'Picking a date and time needs a newer version',
  );
  jest.mocked(TurboModuleRegistry.get).mockReturnValue({});
  expect(await loadBookingDateTimePicker()).toBe(DateTimePickerAndroid);
});
it('copies the exact receiving account and opens image-only proof selection on a compatible APK', async () => {
  jest.mocked(requireOptionalNativeModule).mockReturnValue({});
  jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
  await copyText('09123456789');
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('09123456789');
  const selection = { canceled: true, assets: null } as const;
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(selection);
  expect(await selectBookingProof()).toBe(selection);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    quality: 1,
    legacy: true,
  });
});
it('does not report a failed clipboard write as successful', async () => {
  jest.mocked(requireOptionalNativeModule).mockReturnValue({});
  jest.mocked(Clipboard.setStringAsync).mockResolvedValue(false);
  await expect(copyText('09123456789')).rejects.toThrow('could not be copied');
});
// Android's picker reports the original's size and type, not the compressed copy that is sent.
it('checks the picked copy that is sent, not the original the picker describes', () => {
  mockFiles['file:///cache/shot.jpeg'] = {
    size: 2_000_000,
    type: 'image/jpeg',
  };
  mockFiles['file:///cache/huge.jpeg'] = {
    size: 6_000_000,
    type: 'image/jpeg',
  };
  mockFiles['file:///cache/anim.gif'] = { size: 1_000, type: 'image/gif' };
  const cameraShot = {
    uri: 'file:///cache/shot.jpeg',
    fileName: null,
    fileSize: 8_000_000,
    mimeType: 'image/jpeg',
  };
  expect(imageUpload(cameraShot, 'store_photo.jpg')).toEqual({
    uri: 'file:///cache/shot.jpeg',
    name: 'store_photo.jpg',
    type: 'image/jpeg',
  });
  expect(imageUpload({ uri: 'file:///cache/huge.jpeg' }, 'x.jpg')).toBeNull();
  expect(imageUpload({ uri: 'file:///cache/anim.gif' }, 'x.jpg')).toBeNull();
  expect(
    imageUpload({ uri: 'file:///cache/missing.jpeg' }, 'x.jpg'),
  ).toBeNull();
});
