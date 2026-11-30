import { copy } from '@/i18n/copy';
import { Text } from '@/components/ui/app-text';
import { Check } from 'phosphor-react-native';
import type { Ref } from 'react';
import { Pressable, View } from 'react-native';
import { theme } from '@/theme/tokens';
import type { AuthActor } from '@/features/auth/auth-types';
type Props = {
  label: string;
  disabled?: boolean;
  controlRef?: Ref<View>;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  actor?: AuthActor;
};
export function CheckboxField({
  label,
  disabled = false,
  controlRef,
  checked,
  onChange,
  error,
  actor = 'shopper',
}: Props) {
  return (
    <View className="gap-1">
      <Pressable
        ref={controlRef}
        accessible
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={
          error ? `${copy(label)} ${copy(error)}` : copy(label)
        }
        accessibilityState={{ checked, disabled }}
        onPress={() => onChange(!checked)}
        className={[
          'min-h-target flex-row items-center gap-2 active:opacity-80',
          disabled ? 'opacity-60' : '',
        ].join(' ')}
      >
        <View
          className={[
            'h-6 w-6 shrink-0 items-center justify-center rounded-control border',
            checked
              ? actor === 'store-owner'
                ? 'border-action-owner bg-action-owner'
                : 'border-action-shopper bg-action-shopper'
              : 'border-ink-secondary bg-surface',
          ].join(' ')}
        >
          {checked ? (
            <Check color={theme.color.text.onAction} size={theme.icon.small} />
          ) : null}
        </View>
        <Text className="flex-1 text-ink-secondary type-caption">{label}</Text>
      </Pressable>
      {error ? (
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="text-danger-foreground type-caption"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
