import type { ComponentType, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import {
  ArrowClockwise,
  ArrowRight,
  CaretRight,
  ClipboardText,
  Clock,
  LockSimple,
  Money,
  Package,
  PencilSimple,
  Receipt,
  SignOut,
  Storefront,
  WarningCircle,
  WifiSlash,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { StringLine } from '@/components/ui/storefront';
import { Valance } from '@/components/ui/valance';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { Account } from '../auth-api';
import type { Pickups } from '../profile-api';
import { AuthBackButton, Emblem, Swing, useBleed } from './auth-sign';

const tabular = { fontVariant: ['tabular-nums' as const] };

/** "Ana Santos" → "AS". A name the server did not send falls back to "?". */
export const initialsOf = (name?: string | null) =>
  (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');

/**
 * The shopper's teal sign. The medallion is the Edit button: a pencil badge on its rim, and a peach
 * "Edit profile" beside it. Offline the badge greys and the hint says why.
 */
export function ProfileSign({
  account,
  online,
  onEdit,
}: {
  account: Account | undefined;
  online: boolean;
  onEdit: () => void;
}) {
  const bleed = useBleed();
  const initials = initialsOf(account?.name);
  return (
    <View className={bleed}>
      <View className="gap-3 bg-action-shopper px-4 pb-4 pt-2">
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1 flex-row items-center gap-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy(
                online
                  ? 'Edit your profile'
                  : 'Edit your profile. Needs a connection',
              )}
              accessibilityState={{ disabled: !online }}
              disabled={!online}
              onPress={onEdit}
              testID="medallion-edit"
              className="h-16 w-16 items-center justify-center rounded-pill border-2 border-accent-peach bg-canvas active:opacity-80"
              style={{ boxShadow: theme.shadow.hangingTag }}
            >
              <Text
                translate={false}
                className="font-jakarta-extrabold text-screen-title text-action-shopper"
              >
                {initials || '?'}
              </Text>
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className={`absolute -bottom-2 -right-2 h-8 w-8 items-center justify-center rounded-pill border-2 border-action-shopper ${online ? 'bg-accent-peach' : 'bg-disabled-surface'}`}
              >
                <PencilSimple
                  size={theme.icon.small}
                  color={
                    online
                      ? theme.color.text.primary
                      : theme.color.state.disabled.foreground
                  }
                />
              </View>
            </Pressable>
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="min-w-0 flex-1 font-jakarta-bold text-caption text-accent-peach"
            >
              {online ? 'Edit profile' : 'Edit needs a connection'}
            </Text>
          </View>
          <Emblem size="compact" />
        </View>
        <View className="gap-1">
          <Text
            accessibilityRole="header"
            translate={false}
            className="font-jakarta-extrabold text-display text-canvas"
          >
            {account?.name ?? ''}
          </Text>
          <Text className="font-jakarta-semibold text-caption text-accent-peach">
            Online Shopper
          </Text>
        </View>
      </View>
      <Valance size={theme.space[6]} />
    </View>
  );
}

/** A child page's compact sign: Back, the page title, and one peach line. */
export function CompactSign({
  title,
  sub,
  onBack,
}: {
  title: string;
  sub: string;
  onBack: () => void;
}) {
  const bleed = useBleed();
  return (
    <View className={bleed}>
      <View className="gap-2 bg-action-shopper px-4 pb-4 pt-2">
        <View className="flex-row">
          <AuthBackButton onPress={onBack} />
        </View>
        <Text
          accessibilityRole="header"
          className="font-jakarta-extrabold text-auth-title text-canvas"
        >
          {title}
        </Text>
        <Text className="font-jakarta-semibold text-caption text-accent-peach">
          {sub}
        </Text>
      </View>
      <Valance size={theme.space[6]} />
    </View>
  );
}

/**
 * Under the valance: why the tag says what it says, and the counter name hung like a door sign.
 * The tag carries the shopper's real `display_name`, so it is announced, not decorative.
 */
export function CounterTag({
  displayName,
}: {
  displayName: string | undefined;
}) {
  return (
    <View className="flex-row items-start justify-between gap-3 pr-2">
      <View className="min-w-0 flex-1 flex-row items-start gap-2 pt-3">
        <Storefront
          size={theme.icon.medium}
          color={theme.color.action.shopper}
        />
        <Text className="min-w-0 flex-1 font-jakarta-semibold text-caption text-ink-secondary">
          Stores see your first name and last initial.
        </Text>
      </View>
      {displayName ? (
        <View
          accessible
          accessibilityLabel={copy(
            'At the counter, stores see you as {{name}}',
            {
              name: displayName,
            },
          )}
          className="-mt-6 items-center"
          style={{ maxWidth: '60%' }}
        >
          <StringLine />
          <Swing>
            <View
              className="items-center rounded-card border-2 border-action-shopper bg-canvas px-4 pb-2 pt-4"
              style={{
                boxShadow: theme.shadow.hangingTag,
                minWidth: theme.space[12] * 2,
              }}
            >
              <View className="absolute top-1 h-2 w-2 rounded-pill bg-decor-string" />
              <Text
                translate={false}
                className="text-center font-jakarta-extrabold text-section-title text-action-shopper"
              >
                {displayName}
              </Text>
              <Text className="font-jakarta-semibold text-metadata text-ink-secondary">
                At the counter
              </Text>
            </View>
          </Swing>
        </View>
      ) : null}
    </View>
  );
}

export type ReceiptState =
  | { kind: 'loading' }
  | { kind: 'failed'; onRetry: () => void }
  | { kind: 'offline' }
  | { kind: 'ready'; pickups: Pickups; asOf?: string };

/** Busiest four stores, then "and N more stores". */
const SHOWN = 4;

/**
 * The pickups receipt, printing out of the counter's slot. The total is the server's `meta.total`;
 * the store lines count only the fetched page, so a longer history says "Your last 12". A failed or
 * pending read never draws a 0.
 */
export function PickupReceipt({
  state,
  onSeeBookings,
  onFindStore,
}: {
  state: ReceiptState;
  onSeeBookings: () => void;
  onFindStore: () => void;
}) {
  const head = (right?: string) => (
    <View className="flex-row items-baseline justify-between gap-3">
      <Text
        accessibilityRole="header"
        className="text-ink-primary type-card-title"
      >
        Your pickups
      </Text>
      {right ? (
        <Text
          translate={false}
          className="font-jakarta-semibold text-metadata text-ink-secondary"
        >
          {right}
        </Text>
      ) : null}
    </View>
  );
  let body: ReactNode;
  if (state.kind === 'loading')
    body = (
      <View className="gap-3" accessibilityState={{ busy: true }}>
        {head()}
        <View
          className="gap-2"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {['w-3/5', 'w-1/2', 'w-2/3'].map((w) => (
            <View
              key={w}
              className={`h-4 rounded-control bg-disabled-surface ${w}`}
            />
          ))}
        </View>
        <Rule />
        <View
          accessible
          accessibilityLiveRegion="polite"
          className="flex-row items-center justify-between gap-3"
        >
          <Text className="font-jakarta-bold text-body-shopper text-ink-primary">
            Counting your pickups…
          </Text>
          <View className="h-10 w-16 rounded-control bg-disabled-surface" />
        </View>
      </View>
    );
  else if (state.kind === 'failed' || state.kind === 'offline')
    body = (
      <View className="gap-3">
        {head()}
        <View
          accessibilityRole="alert"
          className="flex-row flex-wrap items-center gap-3"
        >
          {state.kind === 'failed' ? (
            <WarningCircle
              size={theme.icon.standard}
              color={theme.booking.color.scheduled}
            />
          ) : (
            <WifiSlash
              size={theme.icon.standard}
              color={theme.booking.color.scheduled}
            />
          )}
          <View className="min-w-0 flex-1 gap-1">
            <Text className="text-ink-primary type-label">
              {state.kind === 'failed'
                ? 'Couldn’t load your pickups'
                : 'You’re offline'}
            </Text>
            <Text className="text-ink-secondary type-metadata">
              {state.kind === 'failed'
                ? 'They’re still on record.'
                : 'Your pickups load when you reconnect.'}
            </Text>
          </View>
          {state.kind === 'failed' ? (
            <AppButton
              label="Retry"
              accessibilityLabel="Retry loading your pickups"
              variant="sand"
              size="compact"
              icon={ArrowClockwise}
              onPress={state.onRetry}
              testID="pickups-retry"
            />
          ) : null}
        </View>
      </View>
    );
  else if (state.pickups.total === 0)
    body = (
      <View className="gap-3">
        {head()}
        <View className="items-center gap-2 pt-1">
          <Receipt size={theme.icon.large} color={theme.color.action.shopper} />
          <Text className="font-jakarta-extrabold text-section-title text-ink-primary">
            No pickups yet
          </Text>
          <Text className="text-center text-ink-secondary type-caption">
            Each finished booking prints here, with the store that held it.
          </Text>
          <View className="pt-1">
            <AppButton
              label="Find a store"
              size="compact"
              icon={Storefront}
              onPress={onFindStore}
            />
          </View>
        </View>
      </View>
    );
  else {
    const { pickups, asOf } = state;
    const shown = pickups.stores.slice(0, SHOWN);
    const rest = pickups.stores.length - shown.length;
    const partial = pickups.total > pickups.counted;
    body = (
      <View className="gap-3">
        {head(
          asOf
            ? copy('As of {{time}}', { time: asOf })
            : partial
              ? copy('Your last {{count}}', { count: pickups.counted })
              : undefined,
        )}
        <View className="gap-2">
          {shown.map((store) => (
            <View
              key={store.name}
              accessible
              accessibilityLabel={copy(
                store.count === 1
                  ? '{{name}}, 1 pickup'
                  : '{{name}}, {{count}} pickups',
                { name: store.name, count: store.count },
              )}
              className="flex-row items-end gap-2"
            >
              <Text
                translate={false}
                className="min-w-0 shrink font-jakarta-semibold text-body-owner text-ink-primary"
              >
                {store.name}
              </Text>
              <View className="mb-1 h-0 min-w-4 flex-1 border border-dotted border-border-add-edge" />
              <Text
                translate={false}
                className="font-jakarta-extrabold text-body-owner text-ink-primary"
                style={tabular}
              >
                {`×${store.count}`}
              </Text>
            </View>
          ))}
          {rest > 0 ? (
            <Text className="font-jakarta-medium text-body-owner text-ink-secondary">
              {copy(
                rest === 1 ? 'and 1 more store' : 'and {{count}} more stores',
                {
                  count: rest,
                },
              )}
            </Text>
          ) : null}
        </View>
        <Rule />
        <View
          accessible
          accessibilityLabel={copy('Completed pickups: {{count}}', {
            count: pickups.total,
          })}
          className="flex-row items-center justify-between gap-3"
        >
          <Text className="font-jakarta-bold text-body-shopper text-ink-primary">
            Completed
          </Text>
          <Text
            translate={false}
            className="font-jakarta-extrabold text-tally-count text-action-shopper"
            style={tabular}
          >
            {String(pickups.total)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={copy('See bookings')}
          onPress={onSeeBookings}
          className="min-h-target flex-row items-center justify-center gap-2 active:opacity-80"
        >
          <Text className="font-jakarta-bold text-body-owner text-action-shopper underline">
            See bookings
          </Text>
          <ArrowRight
            size={theme.icon.medium}
            color={theme.color.action.shopper}
          />
        </Pressable>
      </View>
    );
  }
  return (
    <View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="h-3 rounded-pill bg-map-teal"
      />
      <View
        className="mx-3 -mt-2 overflow-hidden bg-surface px-4 pb-6 pt-5"
        style={{ boxShadow: theme.shadow.pinnedNote }}
      >
        {body}
        {/* The torn foot: canvas teeth bitten out of the paper's edge. Decorative. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute -bottom-2 left-0 right-0 flex-row gap-1"
        >
          {Array.from({ length: 30 }, (_, i) => (
            <View
              key={i}
              className="h-3 w-3 bg-canvas"
              style={{ transform: [{ rotate: '45deg' }] }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const Rule = () => (
  <View className="h-0 border border-dashed border-border-add-edge" />
);

/** The profile's one way into Account & security: a whole row, a lock disc and a caret. */
export function AccountRow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy(
        'Account & security, log out on every phone, close account',
      )}
      onPress={onPress}
      testID="account-row"
      className="min-h-16 flex-row items-center gap-3 rounded-panel border border-border bg-surface px-4 py-3 active:bg-sand-well"
    >
      <View className="h-12 w-12 items-center justify-center rounded-pill bg-tint-shopper">
        <LockSimple
          size={theme.icon.medium}
          color={theme.color.action.shopper}
        />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-ink-primary type-card-title">
          Account & security
        </Text>
        <Text className="text-ink-secondary type-caption">
          Log out on every phone, close account
        </Text>
      </View>
      <CaretRight size={theme.icon.medium} color={theme.color.text.secondary} />
    </Pressable>
  );
}

const DISC = {
  neutral: ['bg-sand-button border-border-sand-edge', theme.color.text.primary],
  danger: [
    'bg-danger-surface border-danger-foreground',
    theme.color.status.danger.foreground,
  ],
  warning: [
    'bg-warning-surface border-booking-scheduled',
    theme.booking.color.scheduled,
  ],
} as const;

/** A sheet's head: a toned disc with the sheet's icon, and its title. */
export function SheetHead({
  icon: Icon,
  tone,
  title,
}: {
  icon?: ComponentType<IconProps>;
  tone?: keyof typeof DISC;
  title: string;
}) {
  return (
    <View className="flex-row items-center gap-3">
      {Icon && tone ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={`h-12 w-12 items-center justify-center rounded-pill border-2 ${DISC[tone][0]}`}
        >
          <Icon size={theme.icon.standard} color={DISC[tone][1]} />
        </View>
      ) : null}
      <Text
        accessibilityRole="header"
        className="min-w-0 flex-1 font-jakarta-extrabold text-auth-title text-ink-primary"
      >
        {title}
      </Text>
    </View>
  );
}

/** A list of plain facts, each with its icon. */
export function Facts({
  items,
}: {
  items: { icon: ComponentType<IconProps>; text: string }[];
}) {
  return (
    <View className="gap-3">
      {items.map(({ icon: Icon, text }) => (
        <View key={text} className="flex-row items-start gap-3">
          <Icon size={theme.icon.medium} color={theme.color.text.secondary} />
          <Text
            translate={false}
            className="min-w-0 flex-1 font-jakarta-medium text-body-owner text-ink-primary"
          >
            {text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Log out of this phone. The sheet is the confirmation; nothing logs out on the first tap. A failed
 * revocation still signs this phone out (the session says so on sign in) and is never retried.
 */
export function LogoutSheet({
  visible,
  email,
  busy,
  onLogout,
  onClose,
}: {
  visible: boolean;
  email: string | undefined;
  busy: boolean;
  onLogout: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} testID="logout-sheet">
      <SheetHead title="Log out of AbotSari?" />
      <Text translate={false} className="text-ink-secondary type-body-shopper">
        {copy(
          'Your bookings stay as they are. Sign in with {{email}} to come back.',
          {
            email: email ?? '',
          },
        )}
      </Text>
      <View className="gap-2">
        <AppButton
          label="Log out"
          icon={SignOut}
          loading={busy}
          onPress={onLogout}
          testID="logout-confirm"
        />
        <AppButton
          label="Stay signed in"
          variant="sand"
          disabled={busy}
          onPress={onClose}
        />
      </View>
    </BottomSheet>
  );
}

/** What the server returns as a reason, in one plain line. The names themselves never show. */
const REASONS: Record<string, [ComponentType<IconProps>, string]> = {
  non_terminal_bookings: [ClipboardText, 'A booking isn’t finished yet'],
  held_parcels: [Package, 'A store is still holding a parcel for you'],
  unpaid_payments: [Money, 'A booking payment isn’t confirmed yet'],
  deferred_cod: [Clock, 'A Deferred COD payment is still open'],
};

const FALLBACK: [ComponentType<IconProps>, string] = [
  WarningCircle,
  'Something on your account is still open',
];

/** 409 `ACCOUNT_DEACTIVATION_BLOCKED`: what to finish first, one line per reason. */
export function BlockedSheet({
  visible,
  reasons,
  onBookings,
  onClose,
}: {
  visible: boolean;
  reasons: string[];
  onBookings: () => void;
  onClose: () => void;
}) {
  // An unknown reason still gets a safe, neutral line rather than its raw name or nothing, and is
  // reported so the copy table can catch up with DeactivationGuard.
  const unknown = reasons.filter((reason) => !REASONS[reason]);
  if (__DEV__ && unknown.length)
    console.warn(
      `[profile] unmapped deactivation reasons: ${unknown.join(', ')}`,
    );
  const lines = [
    ...new Set(reasons.map((reason) => REASONS[reason] ?? FALLBACK)),
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose} testID="blocked-sheet">
      <SheetHead
        icon={WarningCircle}
        tone="warning"
        title="Finish these before closing"
      />
      <Text className="text-ink-secondary type-body-shopper">
        Your account is still open. It can close once nothing is in progress.
      </Text>
      <View className="rounded-panel border border-border-on-warning bg-surface px-4">
        {lines.map(([Icon, line], i) => (
          <View
            key={line}
            className={`min-h-prominent flex-row items-center gap-3 py-2 ${i ? 'border-t border-border' : ''}`}
          >
            <Icon
              size={theme.icon.medium}
              color={theme.booking.color.scheduled}
            />
            <Text className="min-w-0 flex-1 font-jakarta-semibold text-body-owner text-ink-primary">
              {line}
            </Text>
          </View>
        ))}
      </View>
      <View className="gap-2">
        <AppButton
          label="Go to bookings"
          icon={ClipboardText}
          onPress={onBookings}
        />
        <AppButton label="Not now" variant="sand" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}
