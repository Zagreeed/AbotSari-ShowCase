import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowClockwise, type IconProps } from 'phosphor-react-native';
import type { ComponentType, PropsWithChildren, ReactNode } from 'react';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { TabAwning } from '@/components/ui/tab-kit';
import { DecorIcon } from '@/features/booking/booking-ui';
import { useUnreadCount } from '@/features/notifications/notifications-api';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';

/**
 * Pieces every owner screen shares: the wordmark, a lead card, the error panel and the loading
 * placeholder. A leaf module, so Home and the application pages can both use them without
 * importing each other.
 */

const LEAD_TONES = {
  owner: { surface: 'bg-tint-owner', icon: theme.color.text.ownerAccent },
  warning: {
    surface: 'bg-warning-surface',
    icon: theme.booking.color.scheduled,
  },
  danger: {
    surface: 'bg-danger-surface',
    icon: theme.color.status.danger.foreground,
  },
  success: {
    surface: 'bg-success-surface',
    icon: theme.color.status.success.foreground,
  },
} as const;

export function LeadShell({
  tone,
  icon,
  title,
  inline = false,
  children,
}: PropsWithChildren<{
  tone: keyof typeof LEAD_TONES;
  icon: ComponentType<IconProps>;
  title: string;
  /** Title and text share one column beside the icon: the mock's quiet "all caught up" lead. */
  inline?: boolean;
}>) {
  const { surface, icon: color } = LEAD_TONES[tone];
  if (inline)
    return (
      <View
        className={`flex-row items-start gap-3 rounded-panel p-4 ${surface}`}
      >
        <DecorIcon icon={icon} size={theme.icon.standard} color={color} />
        <View className="min-w-0 flex-1 gap-1">
          <Text
            accessibilityRole="header"
            translate={false}
            className="font-jakarta-bold text-section-title text-ink-primary"
          >
            {title}
          </Text>
          {children}
        </View>
      </View>
    );
  return (
    <View className={`gap-3 rounded-panel p-4 ${surface}`}>
      <View className="flex-row items-start gap-2">
        <DecorIcon icon={icon} size={theme.icon.standard} color={color} />
        <Text
          accessibilityRole="header"
          translate={false}
          className="min-w-0 flex-1 font-jakarta-bold text-section-title text-ink-primary"
        >
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

export function Problem({
  title,
  body,
  retry,
  retryLabel = 'Reload your store',
  children,
}: PropsWithChildren<{
  title: string;
  body: string;
  retry?: () => void;
  retryLabel?: string;
}>) {
  return (
    <View className="gap-3 rounded-panel bg-surface p-4">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-section-title text-ink-primary"
      >
        {title}
      </Text>
      <Text translate={false} className="text-ink-primary type-body-owner">
        {body}
      </Text>
      {retry && (
        <AppButton
          label={retryLabel}
          actor="store-owner"
          icon={ArrowClockwise}
          onPress={retry}
        />
      )}
      {children}
    </View>
  );
}

/** The owner tab pages' rust awning, with the bell and its unread count (the server's). */
export function OwnerAwning({
  title,
  sub,
  offline,
  children,
}: {
  title: string;
  sub?: string;
  offline?: ReactNode;
  children?: ReactNode;
}) {
  const unread = useUnreadCount().data ?? 0;
  return (
    <TabAwning
      actor="store-owner"
      title={title}
      sub={sub}
      bell={{
        count: unread,
        onPress: () => router.push('/store-owner/alerts'),
      }}
      offline={offline}
    >
      {children}
    </TabAwning>
  );
}

/** The AbotSari mark and wordmark that head every owner Home: "abot" heavy, "sari" light, as drawn. */
export function Brand() {
  return (
    <View className="flex-row items-center gap-2">
      <Image
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        source={require('../../../assets/abotsari-mark.png')}
        resizeMode="contain"
        className="h-10 w-10"
      />
      <Text
        accessibilityLabel="AbotSari"
        translate={false}
        className="font-jakarta-extrabold text-section-title text-ink-primary"
      >
        abot
        <Text translate={false} className="font-jakarta-medium">
          sari
        </Text>
      </Text>
    </View>
  );
}

/** Stable placeholder geometry while the store first loads. No shimmer, so nothing to reduce. */
export function Skeleton() {
  return (
    <View
      accessible
      accessibilityLabel={copy('Loading your store')}
      accessibilityState={{ busy: true }}
      className="gap-3"
    >
      <View className="h-8 w-2/3 rounded-control bg-booking-muted" />
      <View className="min-h-prominent rounded-panel bg-booking-muted" />
      <View className="h-16 rounded-panel bg-booking-muted" />
      <View className="flex-row gap-3">
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            className="h-16 flex-1 rounded-panel bg-booking-muted"
          />
        ))}
      </View>
    </View>
  );
}
