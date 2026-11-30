import type { PropsWithChildren } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/theme/tokens';

/**
 * The one sheet every decision and picker rises from. The whole sheet — scrim and panel — fades
 * in, so the page behind it never jumps. The scrim and Android Back both close it, and there is no
 * drag gesture at all, so swiping is never the only way out.
 *
 * The panel does not slide up. Its buttons sat inside a Reanimated `SlideInDown` entering
 * animation, and on Android every press inside it was cancelled — the press area was still
 * measured a screen-height below where the button is drawn — while the plain scrim beside it
 * worked. The Modal is configured like `AlertToast`'s, whose buttons work: a plain fade and no
 * `statusBarTranslucent`.
 *
 * The scrim carries no role, as in AlertToast: it wraps the panel, and a labelled button there would
 * compete with the explicit actions inside it.
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  testID,
}: PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  testID?: string;
}>) {
  const reduced = useReduceMotion();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View
        className="flex-1 justify-end"
        style={{ backgroundColor: theme.color.overlay.scrim }}
      >
        <Pressable
          accessible={false}
          testID="sheet-scrim"
          className="flex-1"
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          testID={testID}
          className="max-h-full w-full max-w-content gap-4 self-center rounded-t-sheet bg-canvas px-4 pt-6"
          style={{ paddingBottom: insets.bottom + theme.space[6] }}
        >
          {children}
        </View>
      </View>
    </Modal>
  );
}
