import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { Question } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { useDecisionStore, type Decision } from '@/stores/decision-store';

/**
 * The app-wide answer to "are you sure?", replacing the platform alert for every choice that
 * changes a booking or throws work away. DESIGN_SYSTEM.md's sheet rules: a clear title, the record
 * it acts on, the consequence, and two explicit actions — confirm above, keep below and visually
 * apart. Closing it any other way (scrim, Android Back) is the keep choice.
 */
export function DecisionSheet() {
  const decision = useDecisionStore((state) => state.decision);
  const close = useDecisionStore((state) => state.close);
  // The last decision stays drawn while the sheet fades out, so its text never blanks mid-close.
  const [shown, setShown] = useState<Decision | null>(decision);
  if (decision && decision !== shown) setShown(decision);
  useEffect(() => {
    if (decision)
      AccessibilityInfo.announceForAccessibility(copy(decision.title));
  }, [decision]);
  const danger = shown?.tone !== 'neutral';
  const Icon = shown?.icon ?? Question;
  return (
    <BottomSheet visible={!!decision} onClose={close} testID="decision-sheet">
      {shown ? (
        <>
          <View className="flex-row items-start gap-3">
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className={`h-12 w-12 shrink-0 items-center justify-center rounded-pill ${danger ? 'bg-danger-surface' : 'bg-booking-mint'}`}
            >
              <Icon
                size={theme.icon.standard}
                color={
                  danger
                    ? theme.color.status.danger.foreground
                    : theme.color.action.shopper
                }
              />
            </View>
            <View className="min-w-0 flex-1 gap-1">
              <Text
                accessibilityRole="header"
                className="font-jakarta-bold text-section-title text-ink-primary"
              >
                {shown.title}
              </Text>
              {shown.record ? (
                <Text
                  translate={false}
                  className="text-ink-secondary type-caption"
                >
                  {shown.record}
                </Text>
              ) : null}
            </View>
          </View>
          <Text className="text-ink-primary type-body-shopper">
            {shown.message}
          </Text>
          <View className="gap-3 pt-2">
            <AppButton
              label={shown.confirmLabel}
              variant={danger ? 'destructive' : 'primary'}
              onPress={() => {
                // Closed first, so a second press has nothing left to confirm.
                close();
                shown.onConfirm();
              }}
            />
            <AppButton
              label={shown.cancelLabel}
              variant="secondary"
              onPress={close}
            />
          </View>
        </>
      ) : null}
    </BottomSheet>
  );
}
