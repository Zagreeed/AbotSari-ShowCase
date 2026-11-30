import type { UseQueryResult } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  ArrowClockwise,
  Clock,
  WarningCircle,
  XCircle,
  type IconProps,
} from 'phosphor-react-native';
import { type ComponentType, type ReactNode, type RefObject } from 'react';
import { type TextInput, useWindowDimensions, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { FormField } from '@/components/ui/form-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import type { BookingApiError } from '@/features/booking/booking-api';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { methodName, peso, philippineTime } from '@/features/booking/draft';
import { OfflineNotice } from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { useRefreshOwner, type OwnerBooking } from '../scan/scan-api';
import { Actions, CentredResult, LoadingCard, ScanPage } from '../scan/scan-ui';
import { JourneyTop, TurnBand, type Turn } from '../journey/journey-kit';
import type { Look } from './use-flow-mutation';

/** Rows keep the mock's label-beside-value arrangement until Large text, as on the Bookings page. */
export const useLargeText = () =>
  useWindowDimensions().fontScale >= theme.layout.largeFontScale;

export const bookingPath = (id: number) =>
  `/store-owner/booking/${id}` as const;
export const paymentPath = (id: number, reference: number) =>
  `/store-owner/booking/${id}/payment/${reference}` as const;
/** The Bookings tab, wherever the flow was opened from. */
export const toBookings = () => router.dismissTo('/store-owner/bookings');
export const firstName = (b: OwnerBooking) =>
  b.shopper?.first_name ?? 'The shopper';

// --- The page and its read conditions ---

/** The owner journey frame: the booking under the sign and line, and whose turn it is. */
export type Journey = { booking: OwnerBooking; turn: Turn };

/**
 * The journey page: the rust sign and the stage line pinned on top, the turn band first in the
 * scroll, then the record, then its actions. The status bar sits on the sign's rust.
 */
export function JourneyPage({
  booking,
  turn,
  title,
  sub,
  offline,
  onBack,
  online,
  onRefresh,
  footer,
  testID = 'flow-page',
  children,
}: {
  booking?: OwnerBooking;
  turn?: Turn;
  /** The sign's words when there is no booking to name (a scan result). */
  title?: string;
  sub?: string;
  /** Offline with a page already loaded: the strip under the awning. */
  offline?: { updatedAt?: number; consequence: string };
  onBack: () => void;
  online: boolean;
  onRefresh?: () => Promise<unknown>;
  footer?: ReactNode;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <AppScreen
      testID={testID}
      headerBleed
      inset={{ className: 'bg-action-owner', statusBar: 'light' }}
      header={
        <JourneyTop
          booking={booking}
          tone={turn?.tone ?? 'act'}
          title={title}
          sub={sub}
          offline={offline}
          onBack={onBack}
        />
      }
      onRefresh={onRefresh}
    >
      <View className="grow gap-5 pb-2">
        {turn ? <TurnBand turn={turn} online={online} /> : null}
        {children}
        {/* The actions end the page rather than pinned: at the bottom when it is short, after the
            record when it scrolls. */}
        {footer ? <View className="mt-auto pt-2">{footer}</View> : null}
      </View>
    </AppScreen>
  );
}

/**
 * Every booking-flow page: back arrow and inline title, one scroll region, its actions pinned at
 * the thumb (in the journey frame they end the page instead). It owns the read conditions — first
 * load, a load that failed, offline with the last copy, and a refresh that failed — so each screen
 * only draws the record. With `journey` it is
 * drawn in the owner journey frame (sign, stage line, turn band) instead of the inline title.
 */
export function FlowPage<T>({
  title,
  onBack,
  query,
  needs,
  footer,
  journey,
  children,
}: {
  title: string;
  onBack: () => void;
  query: UseQueryResult<T, Error>;
  /** What this page cannot do offline, e.g. "Accepting". */
  needs: string;
  footer?: (data: T, online: boolean) => ReactNode;
  journey?: (data: T) => Journey;
  children: (data: T, online: boolean) => ReactNode;
}) {
  const online = useOnline();
  // A pull re-reads every owner query, so a step's side reads (a returned proof) refresh too.
  const refresh = useRefreshOwner();
  const data = query.data;
  if (data === undefined && journey && !query.error)
    return (
      <JourneyPage onBack={onBack} online={online} onRefresh={refresh}>
        {!online ? (
          <OfflineNotice consequence="Reconnect to load this booking." />
        ) : (
          <LoadingCard />
        )}
      </JourneyPage>
    );
  if (data === undefined)
    return (
      <ScanPage
        title={title}
        onBack={onBack}
        testID="flow-page"
        onRefresh={refresh}
        footer={
          query.error ? (
            <Actions
              primary={{
                label: 'Refresh booking',
                onPress: () => void query.refetch(),
              }}
              secondary={{ label: 'Back to bookings', onPress: toBookings }}
            />
          ) : undefined
        }
      >
        {query.error ? (
          <CentredResult
            disc="blocked"
            title="This booking could not load"
            body={(query.error as BookingApiError).message}
          />
        ) : !online ? (
          <OfflineNotice consequence="Reconnect to load this booking." />
        ) : (
          <LoadingCard />
        )}
      </ScanPage>
    );
  if (journey) {
    const j = journey(data);
    return (
      <JourneyPage
        booking={j.booking}
        turn={j.turn}
        offline={
          online
            ? undefined
            : {
                updatedAt: query.dataUpdatedAt,
                consequence: copy('{{what}} needs a connection.', {
                  what: needs,
                }),
              }
        }
        onBack={onBack}
        online={online}
        onRefresh={refresh}
        footer={footer?.(data, online)}
      >
        {online && query.isRefetchError ? (
          <Stale
            updatedAt={query.dataUpdatedAt}
            onRetry={() => void query.refetch()}
          />
        ) : null}
        {children(data, online)}
      </JourneyPage>
    );
  }
  return (
    <ScanPage
      title={title}
      onBack={onBack}
      testID="flow-page"
      onRefresh={refresh}
      footer={footer?.(data, online)}
    >
      {!online ? (
        <OfflineNotice
          updatedAt={query.dataUpdatedAt}
          consequence={copy('{{what}} needs a connection.', { what: needs })}
        />
      ) : query.isRefetchError ? (
        <Stale
          updatedAt={query.dataUpdatedAt}
          onRetry={() => void query.refetch()}
        />
      ) : null}
      {children(data, online)}
    </ScanPage>
  );
}

function Stale({
  updatedAt,
  onRetry,
}: {
  updatedAt: number;
  onRetry: () => void;
}) {
  return (
    <View className="gap-3 rounded-panel bg-warning-surface p-4">
      <View className="flex-row gap-3">
        <DecorIcon icon={WarningCircle} />
        <View className="min-w-0 flex-1 gap-1">
          <Text className="font-jakarta-bold text-body-owner text-ink-primary">
            Couldn’t refresh this booking
          </Text>
          <Text translate={false} className="text-ink-primary type-caption">
            {copy('Showing what loaded at {{time}}.', {
              time: philippineTime(new Date(updatedAt).toISOString()),
            })}
          </Text>
        </View>
      </View>
      <AppButton
        label="Retry"
        actor="store-owner"
        variant="secondary"
        size="compact"
        icon={ArrowClockwise}
        onPress={onRetry}
      />
    </View>
  );
}

/** A decision's condition, above the record it is about. Nothing here retries on its own. */
export function LookBanner({
  look,
  refusedTitle,
  onRefresh,
  unchangedMessage = 'AbotSari has no record of it. Nothing changed, so you can try again.',
}: {
  look: Look;
  refusedTitle: string;
  onRefresh: () => void;
  /** What a re-read that found no change means for this decision. */
  unchangedMessage?: string;
}) {
  if (look.kind === 'ready') return null;
  if (look.kind === 'unchanged')
    return <InlineNotice tone="warning" message={unchangedMessage} />;
  const checking = look.kind === 'checking';
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className={`gap-3 rounded-panel p-4 ${checking ? 'bg-warning-surface' : 'bg-danger-surface'}`}
    >
      <View className="flex-row gap-3">
        <DecorIcon
          icon={checking ? Clock : XCircle}
          color={
            checking
              ? theme.booking.color.scheduled
              : theme.color.status.danger.foreground
          }
        />
        <View className="min-w-0 flex-1 gap-1">
          <Text
            className={`font-jakarta-bold text-body-owner ${checking ? 'text-ink-primary' : 'text-danger-foreground'}`}
          >
            {checking ? 'Checking what happened' : refusedTitle}
          </Text>
          <Text className="text-ink-primary type-caption">
            {checking
              ? look.failed
                ? 'AbotSari couldn’t be reached to check. Refresh this booking before doing anything else.'
                : 'The connection dropped before AbotSari answered. We’re reading the booking’s latest status. Don’t try again until it loads.'
              : look.message}
          </Text>
        </View>
      </View>
      {(!checking || look.failed) && (
        <AppButton
          label="Refresh booking"
          actor="store-owner"
          variant="secondary"
          size="compact"
          icon={ArrowClockwise}
          onPress={onRefresh}
        />
      )}
    </View>
  );
}

// --- Money: a commitment card, ledgers, and an amount field ---

export type MoneyRow = {
  label: string;
  sub?: string;
  value: string;
  strong?: boolean;
};

export type CommitGroup = {
  label: string;
  icon: ComponentType<IconProps>;
  /** Money leaving the drawer sits on the warning wash, never in the same group as money coming in. */
  out?: boolean;
  holds?: string[];
  rows?: MoneyRow[];
  children?: ReactNode;
};

/**
 * Numbered steps: who pays and when, or what happens next. Peach nodes joined by a dashed line;
 * a last step that ends the booking is clay, with a warning glyph.
 */
export function Steps({
  title,
  items,
  last,
}: {
  title: string;
  items: { title: string; body?: string }[];
  last?: { title: string; body?: string };
}) {
  const all = [...items, ...(last ? [{ ...last, bad: true }] : [])];
  return (
    <View className="gap-3">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-section-title text-ink-primary"
      >
        {title}
      </Text>
      <View>
        {all.map((s, i) => {
          const bad = 'bad' in s;
          return (
            <View key={s.title} className="flex-row gap-3 pb-3">
              {i < all.length - 1 ? (
                <View
                  className="absolute bottom-0 left-4 top-8 border-l-2 border-dashed border-border-progress-idle"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
              ) : null}
              <View
                className={`h-8 w-8 items-center justify-center rounded-pill ${bad ? 'bg-danger-foreground' : 'bg-accent-peach'}`}
              >
                {bad ? (
                  <DecorIcon
                    icon={WarningCircle}
                    size={theme.icon.small}
                    color={theme.color.text.onAction}
                  />
                ) : (
                  <Text className="font-jakarta-extrabold text-decor-onCoin type-caption">
                    {String(i + 1)}
                  </Text>
                )}
              </View>
              <View className="min-w-0 flex-1 pt-1">
                <Text
                  className={`font-jakarta-bold text-body-owner ${bad ? 'text-danger-ink' : 'text-ink-primary'}`}
                >
                  {s.title}
                </Text>
                {s.body ? (
                  <Text className="text-ink-secondary type-caption">
                    {s.body}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** A titled notice: warning wash, white info, or danger. The words carry the meaning, not the tint. */
export function Callout({
  tone,
  icon,
  title,
  body,
}: {
  /** `ok` is a custody fact that nothing left the shelf; it never celebrates. */
  tone: 'warning' | 'info' | 'danger' | 'ok';
  icon: ComponentType<IconProps>;
  title: string;
  body?: string;
}) {
  const box = {
    warning: 'bg-warning-surface',
    danger: 'bg-danger-surface',
    info: 'bg-panel-owner',
    ok: 'bg-success-surface',
  }[tone];
  const color = {
    warning: theme.booking.color.scheduled,
    danger: theme.color.status.danger.foreground,
    info: theme.color.text.ownerAccent,
    ok: theme.color.status.success.foreground,
  }[tone];
  return (
    <View className={`flex-row gap-3 rounded-panel p-4 ${box}`}>
      <DecorIcon icon={icon} color={color} />
      <View className="min-w-0 flex-1 gap-1">
        <Text
          className={`font-jakarta-bold text-body-owner ${tone === 'danger' ? 'text-danger-foreground' : 'text-ink-primary'}`}
        >
          {title}
        </Text>
        {!!body && (
          <Text className="text-ink-primary type-caption">{body}</Text>
        )}
      </View>
    </View>
  );
}

// --- Gates and inputs ---

/** Why the primary below is still disabled, said beside it. */
export const GateReason = ({ text }: { text: string | null }) =>
  text ? (
    <Text className="text-center text-ink-secondary type-caption">{text}</Text>
  ) : null;

/** The peso amount the owner actually counted. */
export function CountedField({
  label = 'Cash you received',
  value,
  onChange,
  error,
  helper,
  editable,
  inputRef,
}: {
  label?: string;
  value: string;
  onChange: (text: string) => void;
  error?: string;
  helper: string;
  editable: boolean;
  inputRef?: RefObject<TextInput | null>;
}) {
  return (
    <FormField
      ref={inputRef}
      label={label}
      helper={helper}
      error={error}
      actor="store-owner"
      keyboardType="decimal-pad"
      inputMode="decimal"
      value={value}
      onChangeText={onChange}
      editable={editable}
      leftAccessory={
        <Text className="pl-3 font-jakarta-extrabold text-section-title text-ink-secondary">
          ₱
        </Text>
      }
    />
  );
}

/** "₱25.00 GCash", the method written out beside the amount it applies to. */
export const amountBy = (amount: string, method: string | null | undefined) =>
  copy('{{amount}} by {{method}}', {
    amount: peso(amount),
    method: methodName(method),
  });
