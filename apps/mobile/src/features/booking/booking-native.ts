import { Platform, TurboModuleRegistry } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/** `feature` starts the sentence, e.g. "Picking a date and time". */
const updateRequired = (feature: string) =>
  new Error(
    `${feature} needs a newer version of AbotSari. Update the app, then try again. Your entered details are kept.`,
  );

// Keep native package evaluation out of Expo Router's initial route scan.
// An older development APK cannot acquire native modules through Metro reloads.
export async function loadBookingDateTimePicker() {
  const modules = [
    'RNCDatePicker',
    'RNCTimePicker',
    'RNCMaterialDatePicker',
    'RNCMaterialTimePicker',
  ];
  if (
    Platform.OS !== 'android' ||
    modules.some((name) => !TurboModuleRegistry.get(name))
  ) {
    throw updateRequired('Picking a date and time');
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Evaluate only after checking the installed APK.
  const picker: typeof import('@react-native-community/datetimepicker') = require('@react-native-community/datetimepicker');
  return picker.DateTimePickerAndroid;
}

/** `what` names the copied thing in the failure messages, e.g. "store address". */
export async function copyText(value: string, what = 'account number') {
  if (!requireOptionalNativeModule('ExpoClipboard')) {
    throw updateRequired(`Copying the ${what}`);
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Native feature loads on user action.
  const clipboard: typeof import('expo-clipboard') = require('expo-clipboard');
  if (!(await clipboard.setStringAsync(value))) {
    throw new Error(
      `The ${what} could not be copied. Select it above to copy it manually.`,
    );
  }
}

export async function selectBookingProof() {
  if (!requireOptionalNativeModule('ExponentImagePicker')) {
    throw updateRequired('Adding a payment photo');
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Native feature loads on user action.
  const picker: typeof import('expo-image-picker') = require('expo-image-picker');
  return picker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    quality: 1,
    // See pickImage: the document chooser opens faster than the system photo picker.
    legacy: true,
  });
}

/** A photo from the camera or the gallery, for the owner's application documents. */
export async function pickImage(source: 'camera' | 'library') {
  if (!requireOptionalNativeModule('ExponentImagePicker')) {
    throw updateRequired(
      source === 'camera' ? 'Taking a photo' : 'Choosing a photo',
    );
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Native feature loads on user action.
  const picker: typeof import('expo-image-picker') = require('expo-image-picker');
  if (source === 'library')
    return picker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      // 0.7 keeps a typical phone photo near 1-2 MB, well under the 5 MB rule; the server re-encodes anyway.
      quality: 0.7,
      // The system photo picker is a slow cold start on phones that get it through the Play
      // services backport; the document chooser opens at once.
      legacy: true,
    });
  if (!(await picker.requestCameraPermissionsAsync()).granted)
    throw new Error(
      'Camera access is off. Allow it in your phone settings, or choose the photo from your gallery.',
    );
  return picker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * The upload descriptor for a picked image, or null when it breaks the server's rule (JPG, PNG or
 * WebP, at most 5 MB) — checked here so a bad pick never costs an upload. It checks the file at
 * `uri`, the one that is sent: on Android the picker's `fileSize` and `mimeType` describe the
 * original it compressed from, so a 6 MB camera shot was refused though its copy was 2 MB.
 */
export function imageUpload(
  asset: { uri: string; fileName?: string | null },
  fallbackName: string,
) {
  const { size, type } = filePart(asset);
  if (!IMAGE_TYPES.includes(type) || !size || size > IMAGE_MAX_BYTES)
    return null;
  return { uri: asset.uri, name: asset.fileName ?? fallbackName, type };
}

/**
 * The form part for a picked image. The app's global fetch is expo/fetch, whose multipart encoder
 * reads a part's bytes and rejects React Native's bare `{ uri, name, type }` descriptor, so the
 * upload failed before it was sent. An expo-file-system File supplies the bytes from the URI.
 * The part carries `name` itself: Expo's FormData keeps append()'s filename only for a real Blob,
 * which File is not, so photos went up under the picker's cache name, a UUID.
 */
export function filePart(file: { uri: string; name?: string }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Native module loads on upload.
  const fs: typeof import('expo-file-system') = require('expo-file-system');
  const disk = new fs.File(file.uri);
  return {
    name: file.name ?? disk.name,
    type: disk.type,
    size: disk.size,
    bytes: () => disk.bytes(),
  } as unknown as Blob;
}
