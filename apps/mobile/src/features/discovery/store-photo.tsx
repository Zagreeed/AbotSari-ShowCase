import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState, type ReactElement } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { copy } from '@/i18n/copy';
import { privateImage, useAuthToken } from '@/lib/private-image';

/**
 * The store's administrator-approved storefront photo, streamed from `GET /stores/{store}/photo`.
 * `fallback` draws instead while the token loads, when the listing says there is no photo, or
 * when the server answers 404 (a booking's store can lose its listing or its photo).
 *
 * A failure belongs to the source that failed, not to the component: a new token, a store that
 * gains a photo, or the device coming back online each earns the photo another request.
 */
export function StorePhoto({
  storeId,
  name,
  hasPhoto = true,
  style,
  fallback,
  path,
  resizeMode = 'cover',
}: {
  storeId: number | string;
  /**
   * The owner's own photo comes from `/store-owner/store/photo`, which serves it before the store is
   * listed. It is re-read every time, so a photo the owner just replaced never shows stale.
   */
  path?: string;
  name: string;
  /** From the listing's `has_photo`. Omit it where the response has no flag, such as a booking. */
  hasPhoto?: boolean;
  style: StyleProp<ImageStyle>;
  fallback: ReactElement | null;
  /** `contain` shows the whole photo, as the full-screen viewer does. */
  resizeMode?: 'cover' | 'contain';
}) {
  const token = useAuthToken();
  const source = `${path ?? storeId}:${hasPhoto}:${token}`;
  const [failedSource, setFailedSource] = useState<string | null>(null);
  useEffect(
    () =>
      onlineManager.subscribe((online) => {
        if (online) setFailedSource(null);
      }),
    [],
  );
  if (!hasPhoto || failedSource === source || !token) return fallback;
  return (
    <Image
      accessibilityIgnoresInvertColors
      accessibilityLabel={copy('Storefront of {{name}}', { name })}
      source={
        path
          ? privateImage(path, token)
          : privateImage(`/stores/${storeId}/photo`, token, 'default')
      }
      resizeMode={resizeMode}
      style={style}
      onError={() => setFailedSource(source)}
    />
  );
}
