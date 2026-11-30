import { Suspense, useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { WarningCircle, X } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { theme } from '@/theme/tokens';
import { useAlertStore } from '@/stores/alert-store';
import {
  CelebrationBoundary,
  lazyLottie,
  useMotionReady,
} from '@/features/booking/booking-celebration';

const MARK = theme.layout.noticeMarkSize;

/**
 * The app-wide answer to "you have to fix something before this can be sent". It announces; it
 * never replaces the inline error on the field itself, which is what the person reads while
 * correcting it. Nothing here reports a server result: a validation problem is local, so this is
 * the one notice that may dismiss itself.
 *
 * A `sticky` notice does not. When the message names something still unanswered, a notice that
 * leaves after 2.4 seconds is a notice that can be missed — and the control it is about is
 * usually the one it is covering. The scrim, the X and Android back all still close it, so
 * waiting for the person is never the same as trapping them.
 */
export function AlertToast() {
  const message = useAlertStore((state) => state.message);
  const raisedAt = useAlertStore((state) => state.raisedAt);
  const dismiss = useAlertStore((state) => state.dismiss);
  const sticky = useAlertStore((state) => state.sticky);
  const action = useAlertStore((state) => state.action);
  const reduced = useReducedMotion();
  const ready = useMotionReady();
  const [Lottie] = useState(lazyLottie);
  useEffect(() => {
    if (!message || sticky) return;
    const timer = setTimeout(dismiss, theme.motion.toast);
    return () => clearTimeout(timer);
  }, [message, raisedAt, sticky, dismiss]);
  const mark = (
    <WarningCircle
      size={MARK}
      color={theme.color.status.warning.foreground}
      weight="regular"
    />
  );
  return (
    <Modal
      visible={!!message}
      transparent
      animationType="fade"
      onRequestClose={dismiss}
    >
      {/* Tapping anywhere closes it early; the timer is a floor on how long it stays, not a
          sentence to sit through. It carries no role of its own: it wraps the card, so a
          labelled button here would announce the whole notice as its own name and compete
          with the two controls inside it. The X and Android back are the announced ways out. */}
      <Pressable
        accessible={false}
        testID="alert-scrim"
        onPress={dismiss}
        className="flex-1 items-center justify-center p-6"
        style={{ backgroundColor: theme.color.overlay.scrim }}
      >
        <View
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          accessibilityViewIsModal
          className="w-full max-w-reading items-center gap-4 rounded-panel bg-warning-surface p-6"
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            className="items-center justify-center"
            style={{ width: MARK, height: MARK }}
          >
            {reduced ? (
              mark
            ) : ready ? (
              <CelebrationBoundary fallback={mark}>
                <Suspense fallback={null}>
                  <Lottie
                    kind="warning"
                    size={MARK}
                    testID="alert-warning-animation"
                  />
                </Suspense>
              </CelebrationBoundary>
            ) : null}
          </View>
          <Text
            translate={false}
            className="text-center text-ink-primary type-body-shopper"
          >
            {message}
          </Text>
          {action && (
            // Answering the notice and closing it are one press: the control it names is
            // usually behind this card.
            <AppButton
              label={action.label}
              onPress={() => {
                dismiss();
                action.onPress();
              }}
            />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            testID="alert-close"
            onPress={dismiss}
            className="min-h-target min-w-target items-center justify-center rounded-pill"
          >
            <X size={theme.icon.standard} color={theme.color.text.primary} />
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}
