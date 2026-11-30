import { Text } from '@/components/ui/app-text';
import {
  CheckCircle,
  Info,
  WarningCircle,
  XCircle,
} from 'phosphor-react-native';
import { View } from 'react-native';
import type { AuthStatus } from '@/features/auth/auth-types';
import { theme } from '@/theme/tokens';
/** `success` confirms a local change the person might not otherwise see happen. */
export function InlineNotice({
  tone,
  message,
  detail,
}: {
  tone: AuthStatus['tone'];
  message: string;
  /** A second, quieter line: what to do next. */
  detail?: string;
}) {
  const Icon =
    tone === 'danger'
      ? XCircle
      : tone === 'warning'
        ? WarningCircle
        : tone === 'success'
          ? CheckCircle
          : Info;
  const foreground =
    tone === 'danger'
      ? theme.color.status.danger.foreground
      : tone === 'success'
        ? theme.color.status.success.foreground
        : theme.color.text.primary;
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className={[
        'flex-row items-start gap-2 rounded-card p-3',
        tone === 'danger'
          ? 'bg-danger-surface'
          : tone === 'warning'
            ? 'bg-warning-surface'
            : tone === 'success'
              ? 'bg-success-surface'
              : 'bg-surface',
      ].join(' ')}
    >
      <Icon color={foreground} size={theme.icon.medium} />
      <View className="flex-1 gap-1">
        <Text
          className={[
            'type-caption',
            tone === 'danger' ? 'text-danger-foreground' : 'text-ink-primary',
          ].join(' ')}
        >
          {message}
        </Text>
        {detail ? (
          <Text className="text-ink-secondary type-caption">{detail}</Text>
        ) : null}
      </View>
    </View>
  );
}
