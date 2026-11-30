import type { ReactNode } from 'react';
import { Image, Modal, View, type ImageSourcePropType } from 'react-native';
import Animated, { Easing, ZoomIn } from 'react-native-reanimated';
import { AppButton } from '@/components/ui/app-button';
import type { AuthActor } from '@/features/auth/auth-types';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';

const [x1, y1, x2, y2] = theme.motion.collapse.bezier as [
  number,
  number,
  number,
  number,
];

/**
 * A photo full screen over the scrim, whole (never cropped), with Close under it. The photo grows
 * in from small as the scrim fades. `children` replaces `source` for an image that loads itself
 * (a private photo with its own token).
 *
 * Close sits outside the growing view: on Android, presses inside a Reanimated entering animation
 * in a Modal were cancelled (see `BottomSheet`).
 */
export function PhotoViewer({
  source,
  children,
  alt,
  open,
  onClose,
  actor = 'store-owner',
}: {
  source?: ImageSourcePropType;
  children?: ReactNode;
  alt: string;
  open: boolean;
  onClose: () => void;
  actor?: AuthActor;
}) {
  const reduced = useReduceMotion();
  return (
    <Modal
      visible={open}
      transparent
      animationType={reduced ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View
        className="flex-1 items-center justify-center gap-6 p-6"
        style={{ backgroundColor: theme.color.overlay.scrim }}
      >
        <Animated.View
          className="w-full flex-1 overflow-hidden rounded-panel"
          entering={
            reduced
              ? undefined
              : ZoomIn.duration(theme.motion.sheet).easing(
                  Easing.bezier(x1, y1, x2, y2),
                )
          }
        >
          {children ??
            (source && (
              <Image
                source={source}
                accessibilityLabel={alt}
                className="h-full w-full"
                resizeMode="contain"
              />
            ))}
        </Animated.View>
        <AppButton label="Close" actor={actor} onPress={onClose} />
      </View>
    </Modal>
  );
}
