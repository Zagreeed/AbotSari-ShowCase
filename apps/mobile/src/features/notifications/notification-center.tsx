import { router } from 'expo-router';
import {
  ArrowClockwise,
  ArrowRight,
  Bell,
  Checks,
  ClipboardText,
  QrCode,
  Storefront,
  Wallet,
  type IconProps,
} from 'phosphor-react-native';
import { useState, type ComponentType } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { MailSlot, TabAwning, TabEmpty } from '@/components/ui/tab-kit';
import { Valance } from '@/components/ui/valance';
import type { AuthActor } from '@/features/auth/auth-types';
import { signInset } from '@/features/auth/components/auth-sign';
import type { BookingApiError } from '@/features/booking/booking-api';
import { Hidden, ParcelBox } from '@/features/booking/booking-line';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { philippineTime } from '@/features/booking/draft';
import { OfflineNotice, OfflineStrip } from '@/features/booking/payment-ui';
import { useShopperNavFrame } from '@/features/discovery/shopper-tab-bar';
import { Pushpin } from '@/features/store-owner/journey/journey-kit';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { dayGroup, notificationHref } from './notification-href';
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useUnreadCount,
  type AppNotification,
} from './notifications-api';
import { usePushPermission } from './use-push';

type Family = {
  word: string;
  /** The glyph tile: an icon on a fill, or the kraft parcel box. */
  icon: ComponentType<IconProps> | 'box';
  tile: 'accent' | 'warn' | 'fill' | 'sand';
};

/** The event family by type prefix. An unknown family gets the neutral bell, never a success mark. */
const FAMILY: [string, Family][] = [
  ['booking.', { word: 'Booking', icon: ClipboardText, tile: 'accent' }],
  ['payment.', { word: 'Payment', icon: Wallet, tile: 'warn' }],
  ['deferred_cod.', { word: 'Payment', icon: Wallet, tile: 'warn' }],
  ['courier_settlement.', { word: 'Payment', icon: Wallet, tile: 'warn' }],
  ['parcel.', { word: 'Parcel', icon: 'box', tile: 'sand' }],
  ['claim_qr.', { word: 'Claim QR', icon: QrCode, tile: 'fill' }],
  ['store', { word: 'Store', icon: Storefront, tile: 'sand' }],
  ['credit_purchase.', { word: 'Store', icon: Storefront, tile: 'sand' }],
];
const UNKNOWN: Family = { word: 'Update', icon: Bell, tile: 'sand' };
const familyOf = (type: string) =>
  FAMILY.find(([prefix]) => type.startsWith(prefix))?.[1] ?? UNKNOWN;

const homeOf = (actor: AuthActor) =>
  actor === 'store-owner' ? '/store-owner/home' : '/shopper/home';

/**
 * SH-28 / SO-33. One inbox for both actors: the server's notifications, newest first, as notes
 * slipped under the door ("Harap ng Tindahan", redesign/tab-pages.html). A note is a pointer, not
 * a record: tapping it opens the screen that re-reads the booking, so nothing here is treated as
 * proof that anything happened.
 */
export function NotificationCenter({ actor }: { actor: AuthActor }) {
  const owner = actor === 'store-owner';
  const online = useOnline();
  const [unread, setUnread] = useState(false);
  const list = useNotifications(unread);
  const count = useUnreadCount();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const permission = usePushPermission();
  const frame = useShopperNavFrame();
  const rows = [
    ...new Map(
      (list.data?.pages ?? []).flatMap((p) => p.data).map((n) => [n.id, n]),
    ).values(),
  ];
  // Consecutive runs of the same Manila day; the server's order is newest first.
  const groups: { day: string; rows: AppNotification[] }[] = [];
  for (const n of rows) {
    const day = dayGroup(n.created_at);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.rows.push(n);
    else groups.push({ day, rows: [n] });
  }
  const open = (n: AppNotification) => {
    if (!n.read_at) markRead.mutate(n.id);
    router.push(notificationHref(actor, n.type, n.booking_id));
  };
  const unreadCount = count.data ?? 0;

  return (
    <AppScreen
      testID={`alerts-${actor}`}
      inset={signInset(actor)}
      onRefresh={() => Promise.all([list.refetch(), count.refetch()])}
    >
      <TabAwning
        actor={actor}
        title={owner ? 'Notifications' : 'Alerts'}
        sub={owner ? undefined : 'Updates from your stores.'}
        back={
          owner
            ? () =>
                router.canGoBack()
                  ? router.back()
                  : router.replace(homeOf(actor))
            : undefined
        }
        offline={
          list.data && !online ? (
            <OfflineStrip
              updatedAt={list.dataUpdatedAt}
              consequence="New updates arrive when you reconnect."
            />
          ) : null
        }
      >
        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <Filter
            actor={actor}
            unread={unread}
            count={unreadCount}
            onChange={setUnread}
          />
          {online && unreadCount > 0 && (
            <AppButton
              label="Mark all read"
              actor={actor}
              variant="ghost"
              size="compact"
              icon={Checks}
              loading={markAll.isPending}
              onPress={() => markAll.mutate()}
            />
          )}
        </View>
      </TabAwning>
      <View className="gap-4 pb-4 pt-3">
        {permission === 'denied' && (
          <View className="gap-2">
            <InlineNotice
              tone="warning"
              message={copy(
                'Notifications are off for AbotSari, so booking and parcel updates only show here.',
              )}
            />
            <AppButton
              label="Turn on notifications"
              actor={actor}
              variant="secondary"
              size="compact"
              icon={Bell}
              onPress={() => void Linking.openSettings()}
            />
          </View>
        )}
        {list.data && online && list.isRefetchError && (
          <View className="gap-2">
            <InlineNotice
              tone="warning"
              message={copy(
                "Couldn't refresh notifications. Showing what loaded at {{time}}.",
                {
                  time: philippineTime(
                    new Date(list.dataUpdatedAt).toISOString(),
                  ),
                },
              )}
            />
            <AppButton
              label="Retry"
              actor={actor}
              variant="secondary"
              icon={ArrowClockwise}
              onPress={() => void list.refetch()}
            />
          </View>
        )}
        {!list.data ? (
          list.error ? (
            <View className="gap-3 rounded-panel bg-surface p-4">
              <Text
                accessibilityRole="header"
                className="font-jakarta-bold text-section-title text-ink-primary"
              >
                {"Notifications didn't load"}
              </Text>
              <Text className="text-ink-primary type-caption">
                {(list.error as BookingApiError).status === 0
                  ? copy('Check your connection, then try again.')
                  : list.error.message}
              </Text>
              <AppButton
                label="Try again"
                actor={actor}
                icon={ArrowClockwise}
                onPress={() => void list.refetch()}
              />
              <AppButton
                label="Go to Home"
                actor={actor}
                variant="secondary"
                onPress={() => router.dismissTo(homeOf(actor))}
              />
            </View>
          ) : !online ? (
            <OfflineNotice consequence="Reconnect to load your notifications." />
          ) : (
            <View
              accessible
              accessibilityLabel={copy('Loading notifications')}
              accessibilityState={{ busy: true }}
              className="gap-3"
            >
              {[0, 1, 2].map((i) => (
                <View key={i} className="h-24 rounded-card bg-surface" />
              ))}
            </View>
          )
        ) : rows.length === 0 ? (
          <TabEmpty
            art={<MailSlot bunting={unread} />}
            title={unread ? 'All caught up' : 'No notifications yet'}
            body={
              unread
                ? copy('You have read every notification.')
                : owner
                  ? copy(
                      'Booking requests, payments and parcel updates will show up here.',
                    )
                  : copy(
                      'Updates about your bookings and parcels will show up here.',
                    )
            }
          />
        ) : (
          <View className="gap-4">
            {groups.map((g) => (
              <View key={g.day} className="gap-4">
                <View className="flex-row items-center gap-3">
                  <Text
                    accessibilityRole="header"
                    className="font-jakarta-extrabold text-ink-secondary type-label"
                  >
                    {g.day}
                  </Text>
                  <Hidden className="h-px flex-1 bg-border" />
                </View>
                {g.rows.map((n, i) => (
                  <TearNote
                    key={n.id}
                    notification={n}
                    actor={actor}
                    tilt={i % 2 ? 0.3 : -0.35}
                    onPress={open}
                  />
                ))}
              </View>
            ))}
            {list.hasNextPage && (
              <AppButton
                label="Show older notifications"
                actor={actor}
                variant="secondary"
                loading={list.isFetchingNextPage}
                disabled={!online}
                onPress={() => void list.fetchNextPage()}
              />
            )}
          </View>
        )}
        {/* The shopper's floating nav sits over the end of the page; this keeps the last note clear. */}
        {!owner && <View style={{ height: frame.height + frame.bottom }} />}
      </View>
    </AppScreen>
  );
}

/** The family's glyph tile. Decorative: the family word on the meta line says the same. */
function FamilyTile({
  family,
  actor,
  fresh,
}: {
  family: Family;
  actor: AuthActor;
  fresh: boolean;
}) {
  const owner = actor === 'store-owner';
  const accent = owner ? theme.color.action.owner : theme.color.action.shopper;
  const tile = {
    accent: owner ? 'bg-tint-owner' : 'bg-success-surface',
    warn: 'bg-warning-surface',
    fill: owner ? 'bg-action-owner' : 'bg-action-shopper',
    sand: 'bg-sand-well',
  }[family.tile];
  const ink = {
    accent,
    warn: theme.booking.color.scheduled,
    fill: theme.color.text.onAction,
    sand: theme.color.text.primary,
  }[family.tile];
  return (
    <Hidden>
      <View
        className={`h-12 w-12 items-center justify-center rounded-card ${family.icon === 'box' ? '' : tile} ${fresh ? '' : 'opacity-80'}`}
      >
        {family.icon === 'box' ? (
          <ParcelBox
            n=""
            state="held"
            size={theme.space[10] + theme.space[1]}
          />
        ) : (
          <DecorIcon
            icon={family.icon}
            size={theme.icon.standard}
            color={ink}
          />
        )}
      </View>
    </Hidden>
  );
}

/**
 * One notification as a tear-off slip. Unread is pinned, tilted, on note paper, with NEW and a
 * heavier title: never colour alone. Read lies flat on white. The whole slip is one control.
 */
function TearNote({
  notification: n,
  actor,
  tilt,
  onPress,
}: {
  notification: AppNotification;
  actor: AuthActor;
  tilt: number;
  onPress: (n: AppNotification) => void;
}) {
  const fresh = !n.read_at;
  const owner = actor === 'store-owner';
  const family = familyOf(n.type);
  const time = philippineTime(n.created_at);
  const familyInk =
    family.tile === 'warn'
      ? 'text-booking-scheduled'
      : family.tile === 'sand'
        ? 'text-ink-secondary'
        : owner
          ? 'text-ink-owner'
          : 'text-action-shopper';
  const accentInk = owner ? 'text-ink-owner' : 'text-action-shopper';
  const perf = theme.space[3];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy(
        '{{state}}{{title}}. {{message}} {{time}}.{{opens}}',
        {
          state: fresh ? copy('Unread. ') : '',
          title: n.title,
          message: n.message,
          time,
          opens: n.booking_id
            ? copy(' Opens booking {{id}}.', { id: n.booking_id })
            : '',
        },
      )}
      accessibilityHint={copy('Opens the related screen')}
      onPress={() => onPress(n)}
      className={`rounded-card active:bg-pressed-row ${fresh ? 'bg-decor-notePaper' : 'border border-border bg-surface'}`}
      style={
        fresh
          ? {
              boxShadow: theme.shadow.pinnedNote,
              transform: [{ rotate: `${tilt}deg` }],
            }
          : undefined
      }
    >
      {fresh ? (
        <>
          {/* The perforated top: the valance's scallops, turned up. */}
          <Hidden
            className="absolute inset-x-0"
            style={{ top: -perf / 2, transform: [{ rotate: '180deg' }] }}
          >
            <Valance className="bg-decor-notePaper" size={perf} />
          </Hidden>
          <Pushpin tone={owner ? 'rust' : 'amber'} />
        </>
      ) : null}
      <View className="flex-row gap-3 px-4 pt-4">
        <FamilyTile family={family} actor={actor} fresh={fresh} />
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-center justify-between gap-x-2">
            <Text
              className={`font-jakarta-extrabold uppercase type-metadata ${familyInk}`}
            >
              {family.word}
            </Text>
            <Text
              translate={false}
              className="text-ink-secondary type-metadata"
            >
              {time}
            </Text>
          </View>
          <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
            <Text
              translate={false}
              className={`min-w-0 shrink text-ink-primary type-label ${fresh ? 'font-jakarta-extrabold' : 'font-jakarta-semibold'}`}
            >
              {n.title}
            </Text>
            {fresh && (
              <View
                className={`rounded-pill px-2 ${owner ? 'bg-action-owner' : 'bg-action-shopper'}`}
              >
                <Text className="font-jakarta-extrabold text-ink-action type-metadata">
                  NEW
                </Text>
              </View>
            )}
          </View>
          <Text translate={false} className="text-ink-primary type-caption">
            {n.message}
          </Text>
        </View>
      </View>
      <View
        className={`mt-3 min-h-target flex-row items-center justify-between gap-2 px-4 ${fresh ? 'border-t-2 border-dashed border-border-add-edge' : 'border-t border-border'}`}
      >
        <View className="flex-row items-center gap-1">
          <Text className={`font-jakarta-bold type-label ${accentInk}`}>
            {n.booking_id ? 'Open booking' : 'Open'}
          </Text>
          <DecorIcon
            icon={ArrowRight}
            size={theme.icon.small}
            color={
              owner ? theme.color.text.ownerAccent : theme.color.action.shopper
            }
          />
        </View>
        {n.booking_id ? (
          <Text translate={false} className="text-ink-secondary type-metadata">
            {`#${n.booking_id}`}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** All or Unread, as a pill switch. Unread carries the server's count, in its name too. */
function Filter({
  actor,
  unread,
  count,
  onChange,
}: {
  actor: AuthActor;
  unread: boolean;
  count: number;
  onChange: (unread: boolean) => void;
}) {
  const selectedFill =
    actor === 'store-owner' ? 'bg-action-owner' : 'bg-action-shopper';
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={copy('Show')}
      className="flex-row rounded-pill bg-sand-well p-1"
    >
      {[
        { label: 'All', value: false },
        { label: 'Unread', value: true },
      ].map((option) => {
        const selected = option.value === unread;
        const counted = option.value && count > 0;
        return (
          <Pressable
            key={option.label}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={
              counted
                ? copy('{{label}}, {{count}}', {
                    label: copy(option.label),
                    count,
                  })
                : copy(option.label)
            }
            onPress={() => onChange(option.value)}
            className={`min-h-target flex-row items-center justify-center gap-2 rounded-pill px-4 ${selected ? selectedFill : ''}`}
          >
            <Text
              className={`text-label ${selected ? 'font-jakarta-bold text-ink-action' : 'font-jakarta-medium text-ink-primary'}`}
            >
              {option.label}
            </Text>
            {counted ? (
              <Hidden>
                <View className="h-6 min-w-6 items-center justify-center rounded-pill bg-accent-peach px-1">
                  <Text
                    translate={false}
                    className="font-jakarta-extrabold text-decor-onCoin type-metadata"
                  >
                    {count > 99 ? '99+' : String(count)}
                  </Text>
                </View>
              </Hidden>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
