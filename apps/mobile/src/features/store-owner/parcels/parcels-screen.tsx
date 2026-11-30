import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  ArrowClockwise,
  CaretRight,
  Check,
  ClockCounterClockwise,
  HandCoins,
  Money,
  Package,
  Truck,
  type IconProps,
} from 'phosphor-react-native';
import { useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import {
  AmountTag,
  EmptyClipboard,
  GroupHead,
  SweptPlank,
  TabEmpty,
  TabFade,
  TagTabs,
  TicketTear,
} from '@/components/ui/tab-kit';
import { Valance } from '@/components/ui/valance';
import { signInset } from '@/features/auth/components/auth-sign';
import { useSession } from '@/features/auth/session-provider';
import type { BookingApiError } from '@/features/booking/booking-api';
import {
  BottleCap,
  Hidden,
  isBookingType,
  ParcelBox,
  TYPE_COLOR,
  TYPE_LABEL,
} from '@/features/booking/booking-line';
import {
  DecorIcon,
  useLiveScreen,
  useOnline,
} from '@/features/booking/booking-ui';
import {
  addDays,
  manilaToday,
  methodName,
  peso,
  philippineTime,
  type BookingType,
} from '@/features/booking/draft';
import { OfflineNotice, OfflineStrip } from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { OwnerAwning, Problem } from '../owner-chrome';
import { ListSkeleton, WalletChip } from '../owner-bookings-screen';
import type { Wallet as WalletKind } from '../owner-bookings';
import { useOwnerNavClearance } from '../owner-nav';
import type { OwnerBooking } from '../scan/scan-api';
import { clock, shopperName } from '../scan/scan-ui';
import {
  useActiveBookings,
  useDashboard,
  useParcelHistory,
} from './parcels-api';
import {
  footFor,
  groupActive,
  historyDays,
  parcelsPath,
  timeOfDay,
  WIDEST_PARCEL_TAB,
  type HistoryDay,
  type Transaction,
} from './parcels';

type Tab = 'active' | 'history';
const TABS: { key: Tab; label: string; icon: ComponentType<IconProps> }[] = [
  { key: 'active', label: 'In progress', icon: Package },
  { key: 'history', label: 'History', icon: ClockCounterClockwise },
];

const goHome = () => router.dismissTo('/store-owner/home');

/** The Store Owner's Parcels tab. A shopper who lands here is sent to their own Home. */
export function ParcelsScreen() {
  const session = useSession();
  if (session.actor && session.actor !== 'store-owner')
    return <Redirect href="/shopper/home" />;
  return <Parcels />;
}

function Parcels() {
  const live = useLiveScreen();
  const online = useOnline();
  // "View handover history" after a release opens straight onto History.
  const opened = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(
    opened === 'history' ? 'history' : 'active',
  );
  const active = useActiveBookings(live && tab === 'active');
  const history = useParcelHistory(tab === 'history');
  const dashboard = useDashboard(live && tab === 'active');
  const clearance = useOwnerNavClearance();
  const q = tab === 'active' ? active : history;
  const updated = philippineTime(new Date(q.dataUpdatedAt).toISOString());
  // A refetch can move a row across a page boundary, so a record is drawn once whichever page has it.
  const bookings = [
    ...new Map(
      (active.data?.pages ?? []).flatMap((p) => p.data).map((b) => [b.id, b]),
    ).values(),
  ];
  const done = [
    ...new Map(
      (history.data?.pages ?? []).flatMap((p) => p.data).map((t) => [t.id, t]),
    ).values(),
  ];
  const empty = tab === 'active' ? bookings.length === 0 : done.length === 0;
  const subject = tab === 'active' ? 'parcels' : 'history';

  return (
    <AppScreen
      testID="parcels-store-owner"
      inset={signInset('store-owner')}
      onRefresh={() =>
        tab === 'active'
          ? Promise.all([active.refetch(), dashboard.refetch()])
          : history.refetch()
      }
    >
      <OwnerAwning
        title={copy(tab === 'active' ? 'Parcels' : 'Parcel history')}
        sub={copy(
          tab === 'history'
            ? 'Every arrival. Every handover.'
            : 'Ready for the next delivery.',
        )}
        offline={
          q.data && !online ? (
            <OfflineStrip
              updatedAt={q.dataUpdatedAt}
              consequence={copy(
                tab === 'active'
                  ? 'Receiving and releasing need a connection.'
                  : 'New handovers need a connection.',
              )}
            />
          ) : undefined
        }
      />
      <View className="gap-4 py-2">
        <TagTabs
          actor="store-owner"
          tabs={TABS}
          accessibilityLabel="Parcels view"
          tab={tab}
          onChange={setTab}
          widest={WIDEST_PARCEL_TAB}
        />
        {tab === 'active' && q.data && (
          <Yard
            held={dashboard.data?.held_parcels}
            arriving={dashboard.data?.pending_parcels}
          />
        )}
        {q.data && online && q.isRefetchError && (
          <View className="gap-2">
            <InlineNotice
              tone="warning"
              message={copy(
                "Couldn't refresh {{subject}}. Showing what loaded at {{time}}.",
                { subject, time: updated },
              )}
            />
            <AppButton
              label="Retry"
              actor="store-owner"
              variant="sand"
              icon={ArrowClockwise}
              onPress={() => void q.refetch()}
            />
          </View>
        )}
        <TabFade tab={tab}>
          {!q.data ? (
            q.error ? (
              <Problem
                title={
                  tab === 'active'
                    ? "Parcels didn't load"
                    : "History didn't load"
                }
                body={
                  (q.error as BookingApiError).status === 0
                    ? copy('Check your connection, then try again.')
                    : q.error.message
                }
                retryLabel="Try again"
                retry={() => void q.refetch()}
              >
                <AppButton
                  label="Go to Home"
                  actor="store-owner"
                  variant="sand"
                  onPress={goHome}
                />
              </Problem>
            ) : !online ? (
              <OfflineNotice consequence="Reconnect to load your parcels." />
            ) : (
              <ListSkeleton
                label={tab === 'active' ? 'Loading parcels' : 'Loading history'}
              />
            )
          ) : tab === 'active' ? (
            empty ? (
              <EmptyParcels />
            ) : (
              <Active bookings={bookings} online={online} />
            )
          ) : empty ? (
            <EmptyHistory />
          ) : (
            <History rows={done} more={!!q.hasNextPage} online={online} />
          )}
        </TabFade>
        {q.data && q.isFetchNextPageError && (
          <InlineNotice
            tone="warning"
            message={copy("More didn't load. Press Show more to try again.")}
          />
        )}
        {q.hasNextPage ? (
          <AppButton
            label={tab === 'active' ? 'Show more bookings' : 'Show older'}
            actor="store-owner"
            variant="sand"
            loading={q.isFetchingNextPage}
            disabled={!online}
            onPress={() => void q.fetchNextPage()}
          />
        ) : (
          tab === 'history' &&
          q.data &&
          !empty && (
            <Text className="py-2 text-center text-ink-secondary type-caption">
              No older handovers
            </Text>
          )
        )}
        <View style={{ height: clearance }} />
      </View>
    </AppScreen>
  );
}

/**
 * The yard: the shelf (at your store) beside the road (still arriving), straight from the dashboard,
 * counted the way the tickets are. A count that did not load reads "–".
 */
function Yard({ held, arriving }: { held?: number; arriving?: number }) {
  const shown = (n?: number) => (n === undefined ? '–' : String(n));
  const zone = (
    n: number | undefined,
    label: string,
    art: ReactNode,
    box: string,
  ) => (
    <View
      accessible
      accessibilityLabel={copy('{{count}} {{label}}', {
        count: shown(n),
        label: copy(label),
      })}
      className={`flex-1 gap-1 rounded-panel p-3 ${box}`}
    >
      <View className="flex-row flex-wrap items-baseline gap-x-2">
        <Text
          translate={false}
          className="text-ink-primary type-tally-count"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {shown(n)}
        </Text>
        <Text className="font-jakarta-semibold text-ink-primary type-caption">
          {label}
        </Text>
      </View>
      <Hidden className="min-h-10 flex-row items-end">{art}</Hidden>
    </View>
  );
  return (
    <View className="flex-row gap-3">
      {zone(
        held,
        'at your store',
        <View
          className="flex-1 flex-row items-end border-b-4"
          style={{ borderColor: theme.color.decor.kraft.edge }}
        >
          {Array.from({ length: Math.min(held ?? 0, 4) }, (_, i) => (
            <ParcelBox key={i} n="" state="held" size={theme.space[8]} />
          ))}
          {(held ?? 0) > 4 ? (
            <Text className="mb-1 ml-1 font-jakarta-extrabold text-ink-secondary type-metadata">
              {`+${(held ?? 0) - 4}`}
            </Text>
          ) : null}
        </View>,
        'bg-capacity-reservedSurface border-4 border-decor-corkboard-frame',
      )}
      {zone(
        arriving,
        'still arriving',
        <View className="flex-1 flex-row items-end justify-between">
          <View className="flex-row">
            {Array.from({ length: Math.min(arriving ?? 0, 2) }, (_, i) => (
              <ParcelBox key={i} n="" state="blank" size={theme.space[8]} />
            ))}
          </View>
          <Truck size={theme.icon.medium} color={theme.color.text.secondary} />
        </View>,
        'border-2 border-dashed border-border-add-edge bg-surface',
      )}
    </View>
  );
}

function Active({
  bookings,
  online,
}: {
  bookings: OwnerBooking[];
  online: boolean;
}) {
  const { ready, arriving } = groupActive(bookings);
  return (
    <View className="gap-3">
      {ready.length > 0 && (
        <>
          <GroupHead
            title={copy('Ready for pickup')}
            count={ready.length}
            icon={Package}
          />
          {ready.map((b) => (
            <StubTicket key={b.id} booking={b} online={online} />
          ))}
        </>
      )}
      {arriving.length > 0 && (
        <>
          <GroupHead
            title={copy('Awaiting arrival')}
            count={arriving.length}
            icon={Truck}
            tone="await"
          />
          {arriving.map((b) => (
            <StubTicket key={b.id} booking={b} online={online} />
          ))}
        </>
      )}
    </View>
  );
}

const STUB: Record<BookingType, string> = {
  walk_in: 'bg-booking-mint',
  pre_scheduled: 'bg-booking-scheduledTint',
  on_demand: 'bg-booking-urgentTint',
};

/**
 * One booking as a claim ticket: a stub tinted by its type, its parcels standing on a plank with the
 * courier under each, and the one fact that matters next on the perforated foot. The whole ticket
 * opens the booking's parcels.
 */
function StubTicket({
  booking: b,
  online,
}: {
  booking: OwnerBooking;
  online: boolean;
}) {
  const large = useWindowDimensions().fontScale >= theme.layout.largeFontScale;
  const parcels = [...(b.parcels ?? [])].sort(
    (x, y) => x.position - y.position,
  );
  const held = parcels.filter(
    (p) => p.status === 'received' || p.status === 'claimed',
  ).length;
  const type = b.booking_type as BookingType;
  const status =
    held === parcels.length
      ? parcels.length === 1
        ? copy('At your store')
        : copy('All {{count}} at your store', { count: parcels.length })
      : copy('{{held}} of {{count}} at your store', {
          held,
          count: parcels.length,
        });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy(
        '{{name}}, {{type}} booking {{id}}, {{status}}',
        {
          name: shopperName(b),
          type: TYPE_LABEL[type] ?? '',
          id: b.id,
          status,
        },
      )}
      accessibilityHint={copy('Opens this booking’s parcels')}
      onPress={() => router.push(parcelsPath(b.id))}
      className="overflow-hidden rounded-panel bg-surface active:bg-pressed-row"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      <View className={large ? '' : 'flex-row'}>
        {/* The stub stretches with the row on its own; a percentage height here sized the ticket
            off its own content and blew it up on device. */}
        <Hidden
          className={`items-center justify-center gap-1 py-3 ${STUB[type] ?? 'bg-sand-well'} ${large ? 'flex-row gap-3 border-b-2 border-dashed border-border-add-edge' : 'w-24 border-r-2 border-dashed border-border-add-edge'}`}
        >
          {isBookingType(type) ? <BottleCap type={type} label={false} /> : null}
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-card-title"
          >
            {copy('#{{id}}', { id: b.id })}
          </Text>
          <Text
            className="text-center font-jakarta-bold type-metadata"
            style={{ color: TYPE_COLOR[type] }}
          >
            {TYPE_LABEL[type]}
          </Text>
        </Hidden>
        <View className="min-w-0 flex-1 gap-2 p-3">
          <View className="flex-row items-start gap-2">
            <View className="min-w-0 flex-1">
              <Text
                translate={false}
                className="font-jakarta-extrabold text-section-title text-ink-primary"
              >
                {shopperName(b)}
              </Text>
              <Text
                translate={false}
                className={`font-jakarta-semibold type-caption ${held === parcels.length ? 'text-ink-owner' : 'text-ink-secondary'}`}
              >
                {status}
              </Text>
            </View>
            {online && (
              <DecorIcon
                icon={CaretRight}
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
            )}
          </View>
          <Hidden>
            <View
              className="flex-row flex-wrap items-end gap-x-2 border-b-4"
              style={{ borderColor: theme.color.decor.kraft.edge }}
            >
              {parcels.map((p) => (
                <ParcelBox
                  key={p.id}
                  n={p.position}
                  state={
                    p.status === 'received' || p.status === 'claimed'
                      ? 'held'
                      : 'blank'
                  }
                  size={theme.space[10]}
                />
              ))}
            </View>
            {/* Each courier under its box; a long name widens its column instead of breaking. */}
            <View className="flex-row flex-wrap gap-x-2 pt-1">
              {parcels.map((p) => (
                <View key={p.id} className="min-w-10 items-center">
                  <Text
                    translate={false}
                    className="font-jakarta-bold text-ink-secondary type-metadata"
                  >
                    {p.courier_name ?? ''}
                  </Text>
                </View>
              ))}
            </View>
          </Hidden>
        </View>
      </View>
      <Foot foot={footFor(b)} />
    </Pressable>
  );
}

function Foot({ foot }: { foot: ReturnType<typeof footFor> }) {
  if (foot.kind === 'none') return null;
  // The warning wash marks cash leaving the drawer, and a repayment past its due date.
  const out = foot.kind === 'pay' || (foot.kind === 'collect' && foot.overdue);
  const money = foot.kind === 'pay' || foot.kind === 'collect';
  const text =
    foot.kind === 'pay'
      ? copy('You pay the courier for parcel {{n}}', { n: foot.position })
      : foot.kind === 'collect'
        ? foot.overdue
          ? copy('Parcel {{n}}’s COD repayment is overdue', {
              n: foot.position,
            })
          : copy('Collect at pickup for parcel {{n}}', { n: foot.position })
        : foot.kind === 'toArrive'
          ? foot.courier
            ? copy('Parcel {{n}} still to arrive, {{courier}}', {
                n: foot.position,
                courier: foot.courier,
              })
            : copy('Parcel {{n}} still to arrive', { n: foot.position })
          : foot.kind === 'received'
            ? copy('Received {{time}}', { time: clock(foot.at) })
            : foot.names;
  return (
    <View className={out ? 'bg-warning-surface' : ''}>
      <TicketTear />
      <View className="min-h-target flex-row items-center gap-3 px-4 pb-3">
        <DecorIcon
          icon={
            foot.kind === 'pay'
              ? HandCoins
              : foot.kind === 'collect'
                ? Money
                : Truck
          }
          color={
            out
              ? theme.booking.color.scheduled
              : money
                ? theme.color.text.ownerAccent
                : theme.color.text.secondary
          }
        />
        <Text
          translate={false}
          className={`min-w-0 flex-1 type-caption ${out ? 'font-jakarta-semibold text-booking-scheduled' : money ? 'font-jakarta-semibold text-ink-primary' : 'text-ink-secondary'}`}
        >
          {text}
        </Text>
        {money && (
          <Text
            translate={false}
            className="font-jakarta-extrabold text-body-owner text-ink-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(foot.amount)}
          </Text>
        )}
      </View>
    </View>
  );
}

function History({
  rows,
  more,
  online,
}: {
  rows: Transaction[];
  more: boolean;
  online: boolean;
}) {
  const today = manilaToday();
  return (
    <View className="gap-3">
      {historyDays(rows, more).map((d) => (
        <View key={d.day} className="gap-2">
          <DayHead day={d} today={today} />
          <View>
            <View
              className="rounded-t-panel bg-surface"
              style={{ boxShadow: theme.shadow.pinnedNote }}
            >
              {d.rows.map((t, i) => (
                <HistoryRow
                  key={t.id}
                  row={t}
                  first={i === 0}
                  online={online}
                />
              ))}
            </View>
            <Valance className="bg-surface" size={theme.space[4]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const month = (date: string) =>
  new Intl.DateTimeFormat('en-PH', { month: 'short', timeZone: 'UTC' })
    .format(new Date(`${date}T12:00:00Z`))
    .toUpperCase();
const weekdayLine = (date: string) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));

/** A day under its calendar chip: which day, how many handovers, and the day's earned total. */
function DayHead({ day: d, today }: { day: HistoryDay; today: string }) {
  const title = !d.date
    ? d.day
    : d.date === today
      ? copy('Today')
      : d.date === addDays(today, -1)
        ? copy('Yesterday')
        : d.day;
  const count =
    d.rows.length === 1
      ? copy('1 handover')
      : copy('{{count}} handovers', { count: d.rows.length });
  return (
    <View className="min-h-target flex-row items-center gap-3">
      {d.date ? (
        <Hidden>
          <View className="w-12 overflow-hidden rounded-control border border-border bg-surface">
            <View className="items-center bg-action-owner">
              <Text className="font-jakarta-extrabold text-ink-action type-metadata">
                {month(d.date)}
              </Text>
            </View>
            <Text className="text-center font-jakarta-extrabold text-ink-primary type-card-title">
              {d.date.slice(8).replace(/^0/, '')}
            </Text>
          </View>
        </Hidden>
      ) : null}
      <View className="min-w-0 flex-1">
        <Text
          accessibilityRole="header"
          translate={false}
          className="font-jakarta-extrabold text-ink-primary type-card-title"
        >
          {title}
        </Text>
        <Text translate={false} className="text-ink-secondary type-caption">
          {d.date ? `${weekdayLine(d.date)} · ${count}` : count}
        </Text>
      </View>
      {d.total ? (
        <View className="items-end">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-success-foreground type-card-title"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(d.total)}
          </Text>
          <Text className="text-ink-secondary type-metadata">earned</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A completed handover on the day's resibo. Green only for what is really done: the claims. */
function HistoryRow({
  row: t,
  first,
  online,
}: {
  row: Transaction;
  first: boolean;
  online: boolean;
}) {
  const name = t.shopper
    ? `${t.shopper.first_name} ${t.shopper.last_initial}`
    : copy('Shopper');
  const type = t.booking_type as BookingType;
  const total = t.parcel_summary?.total ?? t.parcels?.length ?? 0;
  const claimed =
    t.parcel_summary?.claimed ??
    (t.parcels ?? []).filter((p) => p.status === 'claimed').length;
  const at = t.completed_at ?? t.terminal_at;
  const claimLine =
    claimed === total
      ? total === 1
        ? copy('Claimed')
        : copy('All {{count}} claimed', { count: total })
      : copy('{{claimed}} of {{count}} claimed', { claimed, count: total });
  const earned = t.earned ? peso(t.earned.total) : null;
  const method = t.payment?.method;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        name,
        copy('booking {{id}}', { id: t.id }),
        at ? copy('handed over {{time}}', { time: timeOfDay(at) }) : null,
        claimLine,
        earned
          ? copy('earned {{amount}}', { amount: earned })
          : copy('Not counted yet'),
        method ? methodName(method) : null,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={copy('Opens the booking record')}
      onPress={() => router.push(parcelsPath(t.id))}
      className={`gap-2 p-4 active:bg-pressed-row ${first ? '' : 'border-t-2 border-dashed border-border-add-edge'}`}
    >
      <View className="flex-row items-start gap-3">
        {isBookingType(type) ? (
          <Hidden>
            <BottleCap type={type} label={false} />
          </Hidden>
        ) : null}
        <View className="min-w-0 flex-1">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-card-title"
          >
            {name}
          </Text>
          <Text translate={false} className="text-ink-secondary type-caption">
            {at
              ? copy('#{{id}} · Handed over {{time}}', {
                  id: t.id,
                  time: timeOfDay(at),
                })
              : copy('#{{id}}', { id: t.id })}
          </Text>
        </View>
        {earned ? (
          <AmountTag
            amount={`+${earned}`}
            label={copy('earned')}
            tone="earned"
          />
        ) : (
          <Text className="text-ink-secondary type-metadata">
            Not counted yet
          </Text>
        )}
      </View>
      <View className="flex-row flex-wrap items-center justify-between gap-2 pl-14">
        <View className="flex-row items-center gap-2">
          <Hidden className="flex-row">
            {Array.from({ length: Math.min(claimed, 4) }, (_, i) => (
              <View key={i}>
                <ParcelBox n="" state="held" size={theme.space[8]} />
                <View className="absolute -right-1 -top-1 h-4 w-4 items-center justify-center rounded-pill border border-surface bg-success-foreground">
                  <Check
                    size={theme.icon.small - 6}
                    color={theme.color.text.onAction}
                    weight="bold"
                  />
                </View>
              </View>
            ))}
          </Hidden>
          <Text className="font-jakarta-bold text-success-foreground type-metadata">
            {claimLine}
          </Text>
        </View>
        {method ? <WalletChip wallet={method as WalletKind} /> : null}
      </View>
    </Pressable>
  );
}

function EmptyParcels() {
  return (
    <TabEmpty
      art={<SweptPlank />}
      title={copy('No parcels here yet')}
      body={copy(
        'Active bookings appear here once their required payment is confirmed.',
      )}
    >
      <AppButton
        label="Review bookings"
        actor="store-owner"
        variant="sand"
        onPress={() => router.replace('/store-owner/bookings')}
      />
    </TabEmpty>
  );
}

function EmptyHistory() {
  return (
    <TabEmpty
      art={<EmptyClipboard />}
      title={copy('No completed handovers yet')}
      body={copy(
        'A booking appears here once every parcel in it has been claimed.',
      )}
    />
  );
}
