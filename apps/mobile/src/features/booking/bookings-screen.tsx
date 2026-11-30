import {
  useCallback,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  Pressable,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router, useFocusEffect } from 'expo-router';
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import {
  ArrowsDownUp,
  CalendarBlank,
  CaretDown,
  CaretRight,
  Check,
  CheckCircle,
  ClockCounterClockwise,
  Faders,
  HourglassMedium,
  Money,
  Package,
  Prohibit,
  QrCode,
  Storefront,
  Tray,
  Wallet,
  WarningCircle,
  XCircle,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import {
  BareLine,
  EmptyClipboard,
  TabAwning,
  TabEmpty,
  TabFade,
  TagTabs,
  type Count,
} from '@/components/ui/tab-kit';
import { Valance } from '@/components/ui/valance';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { warn } from '@/stores/alert-store';
import { decide } from '@/stores/decision-store';
import { signInset, Swing } from '@/features/auth/components/auth-sign';
import { useSession } from '@/features/auth/session-provider';
import { useShopperNavFrame } from '@/features/discovery/shopper-tab-bar';
import { StorePhoto } from '@/features/discovery/store-photo';
import {
  bookingApi,
  type Booking,
  type BookingApiError,
  type BookingListFilters,
} from './booking-api';
import { Hidden, isBookingType, Stamp, TYPE_LABEL } from './booking-line';
import {
  backOrReplace,
  Choice,
  DecorIcon,
  Notice,
  Recovery,
  type ChipTone,
  useLiveScreen,
  useOnline,
} from './booking-ui';
import {
  activationDue,
  addDays,
  cents,
  counterDue,
  dateRangeLabel,
  decimal,
  manilaToday,
  methodName,
  peso,
  philippineTime,
  remainingTime,
} from './draft';
import { OfflineStrip, useNow } from './payment-ui';
import { mutateOnce } from './recovery';

type Tab = 'current' | 'history';
type Page = Awaited<ReturnType<typeof bookingApi.list>>;

/**
 * The list's own reading of BookingStatus: short enough for a chip beside a store name, always an
 * icon plus a word so the tone never carries the meaning alone. "Ready for pickup" is an active
 * booking the store is holding a parcel for — a server count, not a guess.
 */
const listStatus: Record<
  string,
  { label: string; tone: ChipTone; icon: ComponentType<IconProps> }
> = {
  pending: { label: 'Pending', tone: 'warning', icon: HourglassMedium },
  payment_required: { label: 'Payment due', tone: 'warning', icon: Wallet },
  active: { label: 'Active', tone: 'success', icon: CheckCircle },
  completed: { label: 'Completed', tone: 'success', icon: CheckCircle },
  cancelled: { label: 'Cancelled', tone: 'danger', icon: XCircle },
  declined: { label: 'Declined', tone: 'danger', icon: Prohibit },
  expired: { label: 'Expired', tone: 'danger', icon: Prohibit },
};
const unknownStatus = {
  label: 'Status unavailable',
  tone: 'neutral' as ChipTone,
  icon: WarningCircle,
};
const readyStatus = {
  label: 'Ready for pickup',
  tone: 'success' as ChipTone,
  icon: Package,
};
function chipFor(b: Booking) {
  if (b.status === 'active' && (b.parcel_summary?.received ?? 0) > 0)
    return readyStatus;
  return listStatus[b.status] ?? unknownStatus;
}

// PaymentStatus, in the shopper's words. An unrecognised value never reads as settled.
const paymentStatusNames: Record<string, string> = {
  pending: 'Not paid',
  submitted: 'Under review',
  cash_due: 'Cash due',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
};

// `pill` is what the filter button shows: short enough that all three buttons share one row at
// 360pt. The sheet and the accessible name keep the full wording.
const statusFilters = [
  { id: '', label: 'All statuses', pill: 'All statuses' },
  { id: 'completed', label: 'Completed', pill: 'Completed' },
  { id: 'cancelled', label: 'Cancelled', pill: 'Cancelled' },
  { id: 'declined', label: 'Declined', pill: 'Declined' },
  { id: 'expired', label: 'Expired', pill: 'Expired' },
] as const;
const dateFilters = [
  { id: 0, label: 'Any time', pill: 'Date' },
  { id: 7, label: 'Last 7 days', pill: '7 days' },
  { id: 30, label: 'Last 30 days', pill: '30 days' },
  { id: 90, label: 'Last 90 days', pill: '90 days' },
] as const;
const sortFilters = [
  { id: 'newest', label: 'Newest first', pill: 'Newest' },
  { id: 'oldest', label: 'Oldest first', pill: 'Oldest' },
] as const;
type HistoryFilters = {
  status: (typeof statusFilters)[number]['id'];
  days: (typeof dateFilters)[number]['id'];
  sort: (typeof sortFilters)[number]['id'];
};
const noFilters: HistoryFilters = { status: '', days: 0, sort: 'newest' };

function useBookingList(
  account: number,
  filters: BookingListFilters,
  enabled: boolean,
  poll: boolean,
) {
  return useInfiniteQuery({
    queryKey: ['bookings', account, filters],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => bookingApi.list(pageParam, filters),
    getNextPageParam: (page) =>
      page.meta.current_page < page.meta.last_page
        ? page.meta.current_page + 1
        : undefined,
    enabled,
    refetchInterval: poll && enabled ? 5000 : false,
  });
}

const openBooking = (id: number, view?: 'qr' | 'claim' | 'waiting') =>
  router.push({
    pathname: '/shopper/bookings/[id]',
    params: view ? { id, view } : { id },
  });

/**
 * SH-26. Every booking still moving sits under Active, where the card itself carries the next
 * move — the QR, the claim, the payment, or cancelling a request no store has answered. Opening a
 * card lands on the booking's own screen, which redraws whatever state the server says it is in,
 * so a shopper who walked away from a wait or a payment always has a way back.
 */
export function BookingsScreen() {
  const account = useSession().user?.id ?? 0;
  const live = useLiveScreen();
  const online = useOnline();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('current');
  const [filters, setFilters] = useState<HistoryFilters>(noFilters);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const frame = useShopperNavFrame();
  const current = useBookingList(account, { scope: 'current' }, live, true);
  const history = useBookingList(
    account,
    {
      scope: 'history',
      sort: filters.sort,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.days ? { from: addDays(manilaToday(), -filters.days) } : {}),
    },
    live && tab === 'history',
    false,
  );
  const list = tab === 'current' ? current : history;
  const bookings = list.data?.pages.flatMap((p) => p.data) ?? [];
  const total = (data?: InfiniteData<Page>) => data?.pages[0]?.meta.total;
  const filtered =
    filters.status !== '' || filters.days !== 0 || filters.sort !== 'newest';

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        backOrReplace('/shopper/home');
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const cancel = (b: Booking) =>
    decide({
      title: 'Cancel this request?',
      message: copy(
        'Your request to {{store}} will end. No payment has been taken for it.',
        { store: b.store?.name ?? 'the store' },
      ),
      record: copy('Booking #{{id}} · {{store}}', {
        id: b.id,
        store: b.store?.name ?? copy('Assigned store'),
      }),
      icon: XCircle,
      confirmLabel: 'Cancel request',
      cancelLabel: 'Keep request',
      onConfirm: () => {
        setCancelling(b.id);
        // Never retried from here: an interrupted cancel parks its operation, and <Recovery>
        // above the list checks the server's answer before anything else can be sent.
        void mutateOnce(
          account,
          'booking.cancel',
          (key) =>
            bookingApi.cancel(
              b.id,
              'Shopper cancelled from the bookings list.',
              key,
            ),
          b.id,
        )
          .catch((e: Error) => warn(e.message))
          .finally(() => {
            setCancelling(null);
            void client.invalidateQueries({
              queryKey: ['bookings', account],
            });
          });
      },
    });

  const countOf = (q: typeof current): Count =>
    q.data ? (total(q.data) ?? 0) : q.error ? 'unknown' : 'loading';

  return (
    <AppScreen inset={signInset('shopper')}>
      <TabAwning
        actor="shopper"
        title="Bookings"
        sub={
          tab === 'current'
            ? 'Your parcels, store by store.'
            : 'Every pickup, kept.'
        }
        offline={
          online ? null : (
            <OfflineStrip
              updatedAt={list.data ? list.dataUpdatedAt : undefined}
              consequence="Reconnect to see whether a store has moved any of these on. Cancelling is paused until then."
            />
          )
        }
      />
      <View className="gap-5 pb-4 pt-3">
        <Recovery account={account} onResolved={(id) => openBooking(id)} />
        <TagTabs
          actor="shopper"
          accessibilityLabel="Bookings"
          tab={tab}
          onChange={setTab}
          tabs={[
            { key: 'current', label: 'Active', icon: Tray },
            { key: 'history', label: 'History', icon: ClockCounterClockwise },
          ]}
          counts={{ current: countOf(current) }}
        />
        <TabFade tab={tab}>
          <View className="gap-5">
            {tab === 'history' && (
              <HistoryFilterBar
                filters={filters}
                onChange={setFilters}
                count={total(history.data)}
              />
            )}
            {list.error && list.data && (
              <View className="gap-3">
                <Notice>{list.error.message}</Notice>
                <AppButton
                  label="Reload bookings"
                  variant="secondary"
                  icon={ClockCounterClockwise}
                  loading={list.isRefetching}
                  onPress={() => void list.refetch()}
                />
              </View>
            )}
            {list.error && !list.data && (
              <View className="gap-3 rounded-panel bg-surface p-4">
                <Text
                  accessibilityRole="header"
                  className="font-jakarta-bold text-section-title text-ink-primary"
                >
                  {"Bookings didn't load"}
                </Text>
                <Text className="text-ink-primary type-caption">
                  {(list.error as BookingApiError).status === 0
                    ? copy('Check your connection, then try again.')
                    : list.error.message}
                </Text>
                <AppButton
                  label="Reload bookings"
                  icon={ClockCounterClockwise}
                  loading={list.isRefetching}
                  onPress={() => void list.refetch()}
                />
                <AppButton
                  label="Go to Home"
                  variant="secondary"
                  onPress={() => router.dismissTo('/shopper/home')}
                />
              </View>
            )}
            {/* Offline with nothing cached, a skeleton would promise a load that is not coming. */}
            {list.isPending && !list.error && online && <ListSkeleton />}
            {tab === 'current'
              ? bookings.map((b) => (
                  <LineCard
                    key={b.id}
                    booking={b}
                    cancelling={cancelling === b.id}
                    canCancel={online && cancelling === null}
                    onCancel={() => cancel(b)}
                  />
                ))
              : bookings.map((b) => <Receipt key={b.id} booking={b} />)}
            {list.data && bookings.length === 0 && (
              <EmptyState
                tab={tab}
                filtered={filtered}
                onClear={() => setFilters(noFilters)}
              />
            )}
            {list.hasNextPage && (
              <AppButton
                label="Load more bookings"
                variant="secondary"
                loading={list.isFetchingNextPage}
                onPress={() => void list.fetchNextPage()}
              />
            )}
          </View>
        </TabFade>
        {/* The floating nav sits over the end of the list; this keeps the last card clear of it. */}
        <View style={{ height: frame.height + frame.bottom }} />
      </View>
    </AppScreen>
  );
}

// Android pads text above and below its glyphs; inside a tight pill that padding is what pushed
// the labels visibly off centre.
const CENTRED_TEXT = {
  includeFontPadding: false,
  textAlignVertical: 'center',
} as const;

function HistoryFilterBar({
  filters,
  onChange,
  count,
}: {
  filters: HistoryFilters;
  onChange: (filters: HistoryFilters) => void;
  count?: number;
}) {
  const [sheet, setSheet] = useState<'status' | 'date' | 'sort' | null>(null);
  const set = (patch: Partial<HistoryFilters>) => {
    onChange({ ...filters, ...patch });
    setSheet(null);
  };
  const status = statusFilters.find((f) => f.id === filters.status)!;
  const date = dateFilters.find((f) => f.id === filters.days)!;
  const sort = sortFilters.find((f) => f.id === filters.sort)!;
  return (
    <View className="gap-3">
      {/* One row at 360pt and up: 308pt at the widest choices against 328pt. A small phone or
          large text wraps it rather than squeezing a label. */}
      <View className="flex-row flex-wrap gap-2">
        <FilterPill
          icon={Faders}
          label={status.pill}
          spoken={status.label}
          name="Status filter"
          caret
          active={filters.status !== noFilters.status}
          onPress={() => setSheet('status')}
        />
        <FilterPill
          icon={CalendarBlank}
          label={date.pill}
          spoken={date.label}
          name="Date filter"
          active={filters.days !== noFilters.days}
          onPress={() => setSheet('date')}
        />
        <FilterPill
          icon={ArrowsDownUp}
          label={sort.pill}
          spoken={sort.label}
          name="Sort order"
          active={filters.sort !== noFilters.sort}
          onPress={() => setSheet('sort')}
        />
      </View>
      <View className="flex-row items-baseline justify-between gap-3">
        <Text
          accessibilityRole="header"
          className="min-w-0 shrink font-jakarta-semibold text-label text-ink-primary"
        >
          Past bookings
        </Text>
        {count !== undefined && (
          <Text className="shrink-0 text-ink-secondary type-caption">
            {count === 1
              ? copy('1 record')
              : copy('{{count}} records', { count })}
          </Text>
        )}
      </View>
      <OptionSheet
        title="Show bookings"
        visible={sheet === 'status'}
        options={statusFilters}
        value={filters.status}
        onPick={(value) => set({ status: value })}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        title="Booked within"
        visible={sheet === 'date'}
        options={dateFilters}
        value={filters.days}
        onPick={(value) => set({ days: value })}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        title="Sort bookings"
        visible={sheet === 'sort'}
        options={sortFilters}
        value={filters.sort}
        onPick={(value) => set({ sort: value })}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

/**
 * A compact filter button: a 34pt pill inside a 48pt target. A filter that is doing something turns
 * teal, and its text already names the value, so the change never rests on colour alone.
 */
function FilterPill({
  icon,
  label,
  spoken,
  name,
  caret = false,
  active,
  onPress,
}: {
  icon: ComponentType<IconProps>;
  /** The short value the pill shows. */
  label: string;
  /** The full value, for the accessible name. */
  spoken: string;
  /** What the pill filters, since its visible text is only the current choice. */
  name: string;
  caret?: boolean;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('{{name}}: {{label}}', {
        name: copy(name),
        label: copy(spoken),
      })}
      onPress={onPress}
      className="min-h-target justify-center active:opacity-70"
    >
      <View
        className={`flex-row items-center gap-1 rounded-pill border px-2 py-2 ${active ? 'border-action-shopper bg-selected-surface' : 'border-booking-storeBorder bg-surface'}`}
      >
        <DecorIcon
          icon={icon}
          size={theme.icon.small}
          color={theme.color.action.shopper}
        />
        <Text
          style={CENTRED_TEXT}
          className={`font-jakarta-semibold text-metadata ${active ? 'text-action-shopper' : 'text-ink-primary'}`}
        >
          {label}
        </Text>
        {caret ? (
          <DecorIcon
            icon={CaretDown}
            size={theme.icon.small}
            color={theme.color.text.secondary}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

function OptionSheet<T extends string | number>({
  title,
  visible,
  options,
  value,
  onPick,
  onClose,
}: {
  title: string;
  visible: boolean;
  options: readonly { id: T; label: string }[];
  value: T;
  onPick: (value: T) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-section-title text-ink-primary"
      >
        {title}
      </Text>
      <View accessibilityRole="radiogroup" className="gap-2">
        {options.map((option) => (
          <Choice
            key={String(option.id)}
            label={option.label}
            selected={option.id === value}
            presentation="booking"
            onPress={() => onPick(option.id)}
          />
        ))}
      </View>
      <AppButton label="Close" variant="secondary" onPress={onClose} />
    </BottomSheet>
  );
}

const typeLabelOf = (b: Booking) =>
  isBookingType(b.booking_type)
    ? TYPE_LABEL[b.booking_type]
    : 'Booking type unavailable';

/** The store's round medallion: its photo, or the storefront glyph. Dimmed for a closed record. */
function StoreMedal({
  store,
  dim = false,
}: {
  store: Booking['store'];
  dim?: boolean;
}) {
  return (
    <Hidden>
      <View
        className="h-11 w-11 items-center justify-center overflow-hidden rounded-pill border-2 border-surface bg-photo-well"
        style={{ boxShadow: theme.shadow.hangingTag, opacity: dim ? 0.62 : 1 }}
      >
        {store ? (
          <StorePhoto
            storeId={store.id}
            name={store.name}
            style={{ width: '100%', height: '100%' }}
            fallback={
              <Storefront
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
            }
          />
        ) : (
          <Storefront
            size={theme.icon.medium}
            color={theme.color.text.secondary}
          />
        )}
      </View>
    </Hidden>
  );
}

/** The service fee, as a peach sticker slapped on the line card. */
function FeeSticker({ fee }: { fee: string }) {
  return (
    <View
      className="shrink-0 items-center rounded-card bg-accent-peach px-2 py-1"
      style={{
        boxShadow: theme.shadow.hangingTag,
        transform: [{ rotate: '4deg' }],
      }}
    >
      <Text
        translate={false}
        className="font-jakarta-extrabold text-ink-primary type-label"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {peso(fee)}
      </Text>
      <Text className="font-jakarta-bold text-decor-onCoin type-metadata">
        service fee
      </Text>
    </View>
  );
}

type TagKind = 'claimed' | 'received' | 'expired' | 'pending';
const TAG: Record<TagKind, { word: string; box: string; ink: string }> = {
  received: {
    word: 'At store',
    box: 'border-frame border-success-surface bg-action-shopper',
    ink: 'text-ink-action',
  },
  claimed: {
    word: 'Claimed',
    box: 'border-2 border-action-shopper bg-success-surface',
    ink: 'text-action-shopper',
  },
  expired: {
    word: 'Expired',
    box: 'border-2 border-ink-secondary bg-surface',
    ink: 'text-ink-secondary',
  },
  pending: {
    word: 'Not yet',
    box: 'border-2 border-dashed border-border-add-edge bg-canvas',
    ink: 'text-ink-secondary',
  },
};

/**
 * One tag per parcel from the server's counts, at most four: past that, three and a "+n". The
 * order is presentation only; it never claims which parcel is which.
 */
function lineTags(s: Booking['parcel_summary'] | undefined) {
  if (!s) return [];
  const kinds: TagKind[] = (
    [
      ['claimed', s.claimed],
      ['received', s.received],
      ['expired', s.expired],
      ['pending', s.pending],
    ] as const
  ).flatMap(([kind, n]) => Array<TagKind>(Math.max(0, n ?? 0)).fill(kind));
  return kinds.length > 4
    ? [...kinds.slice(0, 3), kinds.length - 3]
    : (kinds as (TagKind | number)[]);
}

function LuggageTag({ kind, n }: { kind: TagKind | number; n: number }) {
  const more = typeof kind === 'number';
  const tag = more ? TAG.pending : TAG[kind];
  return (
    <View className="items-center">
      <View
        className={`min-h-12 w-10 items-center justify-center rounded-control pb-1 pt-3 ${tag.box}`}
      >
        <View className="absolute top-1 h-1 w-1 rounded-pill bg-canvas" />
        {kind === 'claimed' ? (
          <Check
            size={theme.icon.small}
            color={theme.color.action.shopper}
            weight="bold"
          />
        ) : (
          <Text
            translate={false}
            className={`font-jakarta-extrabold type-metadata ${tag.ink}`}
          >
            {more ? `+${kind}` : String(n)}
          </Text>
        )}
      </View>
      <Text
        className={`mt-1 font-jakarta-bold type-metadata ${kind === 'received' ? 'text-action-shopper' : 'text-ink-secondary'}`}
      >
        {more ? 'more' : tag.word}
      </Text>
    </View>
  );
}

const STATUS_TAG: Partial<
  Record<ChipTone, { box: string; ink: string; icon: string }>
> = {
  success: {
    box: 'bg-action-shopper',
    ink: 'text-ink-action',
    icon: theme.color.text.onAction,
  },
  warning: {
    box: 'border-2 border-booking-scheduled bg-warning-surface',
    ink: 'text-booking-scheduled',
    icon: theme.booking.color.scheduled,
  },
};
const NEUTRAL_TAG = {
  box: 'border-2 border-border-field bg-panel-shopper',
  ink: 'text-ink-primary',
  icon: theme.color.text.primary,
};

/** The booking's status as a tag on its own short string: icon plus word, never tone alone. */
function StatusTag({
  chip,
  string = true,
}: {
  chip: ReturnType<typeof chipFor>;
  /** Its own short string up to the line; off when it stands under the line instead. */
  string?: boolean;
}) {
  const look = STATUS_TAG[chip.tone] ?? NEUTRAL_TAG;
  return (
    <View className="items-center">
      {string ? <View className="h-3 w-px bg-decor-string" /> : null}
      <View
        className={`flex-row items-center gap-1 rounded-card px-3 pb-2 pt-3 ${look.box}`}
      >
        <View className="absolute inset-x-0 top-1 items-center">
          <View className="h-1 w-1 rounded-pill bg-canvas" />
        </View>
        <chip.icon size={theme.icon.small} color={look.icon} weight="bold" />
        <Text className={`font-jakarta-extrabold type-caption ${look.ink}`}>
          {chip.label}
        </Text>
      </View>
    </View>
  );
}

/** The line's sag: a quadratic across the card, 4pt at each edge and 11pt in the middle. */
const sag = (t: number) => 4 + 28 * t * (1 - t);
/** One tag's column: wide enough for its word under it. */
const SLOT = theme.space[16] + theme.space[4];
const kraft = theme.color.decor.kraft;

/**
 * The sampayan: the shopper's parcels as tags pegged on a line strung edge to edge across the card,
 * and the status tag hanging from its end on a short string, as on the board. Decorative as a
 * whole: the card's own label and the parcel line say the same in words. Beside the tags only while
 * two tags leave the status room; otherwise the status hangs under the line.
 */
function ParcelLine({ booking: b }: { booking: Booking }) {
  const { fontScale } = useWindowDimensions();
  const tags = lineTags(b.parcel_summary);
  const n = tags.length;
  // Tags from the left, the status from the right end: two tags leave it room at 360pt, one at
  // very large text. Past that the status hangs under the line, with no string of its own.
  const beside = n <= (fontScale >= theme.layout.largeFontScale ? 1 : 2);
  const at = (i: number) =>
    beside ? 0.1 + i * 0.19 : 0.1 + (0.8 * i) / (n - 1);
  const chip = chipFor(b);
  // Deepest peg (11) less its overlap, the peg, the 48pt tag, mt-1 and its word, then breathing room.
  const height =
    theme.space[16] +
    theme.space[3] +
    theme.type.metadata.lineHeight * fontScale;
  return (
    <Hidden>
      <View className="pt-2">
        <View style={{ height }}>
          <Svg
            width="100%"
            height={theme.space[6]}
            viewBox="0 0 100 24"
            preserveAspectRatio="none"
            style={{ position: 'absolute', left: 0, top: 0 }}
          >
            <Path
              d="M0 4 Q50 18 100 4"
              fill="none"
              stroke={theme.color.decor.string}
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          </Svg>
          {tags.map((kind, i) => (
            <View
              key={i}
              className="absolute items-center"
              style={{
                left: `${at(i) * 100}%`,
                top: sag(at(i)) - theme.space[1],
                width: SLOT,
                marginLeft: -SLOT / 2,
              }}
            >
              <View
                className="z-10 -mb-2 rounded-control border"
                style={{
                  width: theme.space[2],
                  height: theme.space[4],
                  backgroundColor: kraft.top,
                  borderColor: kraft.edge,
                }}
              />
              <LuggageTag kind={kind} n={i + 1} />
            </View>
          ))}
          {beside ? (
            <View className="absolute right-3" style={{ top: sag(0.9) }}>
              <Swing>
                <StatusTag chip={chip} />
              </Swing>
            </View>
          ) : null}
        </View>
        {beside ? null : (
          <View className="-mt-2 items-end px-3">
            <StatusTag chip={chip} string={false} />
          </View>
        )}
      </View>
    </Hidden>
  );
}

/**
 * One booking still moving, as the shopper's line at that store: who and what it cost, a tag per
 * parcel, where it stands, the one sentence about now, and the move that sentence calls for.
 */
function LineCard({
  booking: b,
  cancelling,
  canCancel,
  onCancel,
}: {
  booking: Booking;
  cancelling: boolean;
  canCancel: boolean;
  onCancel: () => void;
}) {
  const typeLabel = typeLabelOf(b);
  const chip = chipFor(b);
  const store = b.store?.name ?? 'Assigned store';
  const created = philippineTime(b.created_at);
  const held = b.parcel_summary?.received ?? 0;
  const payment = `${methodName(b.service_fee_payment_method)} · ${paymentStatusNames[b.payment_status] ?? 'Status unavailable'}`;
  // A request still waiting on the store reopens on its waiting page, not the plain record.
  const openIt = () =>
    openBooking(b.id, b.status === 'pending' ? 'waiting' : undefined);
  return (
    <View className="overflow-hidden rounded-panel border border-booking-storeBorder bg-surface">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy(
          '{{store}}, {{type}} booking {{id}}, {{status}}. Booked {{date}}.',
          {
            store,
            type: typeLabel,
            id: b.id,
            status: chip.label,
            date: created,
          },
        )}
        accessibilityHint="Opens this booking."
        onPress={openIt}
        className="flex-row items-start gap-3 px-4 pt-4 active:opacity-80"
      >
        <StoreMedal store={b.store} />
        <View className="min-w-0 flex-1 gap-1">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-body-shopper text-ink-primary"
          >
            {store}
          </Text>
          <Text translate={false} className="text-ink-secondary type-metadata">
            {`#${b.id} · ${copy(typeLabel)} · ${created}`}
          </Text>
        </View>
        <FeeSticker fee={b.service_fee} />
      </Pressable>
      <ParcelLine booking={b} />
      <View className="gap-3 px-4 pb-4 pt-2">
        <NowLine booking={b} />
        <View className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <View className="flex-row items-center gap-1">
            <DecorIcon
              icon={Package}
              size={theme.icon.small}
              color={theme.color.text.secondary}
            />
            <Text className="text-ink-secondary type-caption">
              {parcelLine(b)}
            </Text>
          </View>
          <View className="flex-row items-center gap-1">
            <DecorIcon
              icon={Wallet}
              size={theme.icon.small}
              color={theme.color.text.secondary}
            />
            <Text translate={false} className="text-ink-secondary type-caption">
              {payment}
            </Text>
          </View>
        </View>
      </View>
      <QuickActions
        booking={b}
        held={held}
        cancelling={cancelling}
        canCancel={canCancel}
        onCancel={onCancel}
        fallback={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('View details of booking {{id}}', {
              id: b.id,
            })}
            onPress={openIt}
            className="min-h-target flex-row items-center justify-end gap-1 border-t border-border px-4 active:opacity-70"
          >
            <Text className="font-jakarta-semibold text-action-shopper type-label">
              View details
            </Text>
            <DecorIcon
              icon={CaretRight}
              size={theme.icon.small}
              color={theme.color.action.shopper}
            />
          </Pressable>
        }
      />
    </View>
  );
}

const STAMP_TONE: Record<string, 'ok' | 'bad'> = {
  completed: 'ok',
  cancelled: 'bad',
  declined: 'bad',
  expired: 'bad',
};

/**
 * A past booking as a stamped receipt. Only Completed is green; the store's decision or
 * cancellation reason is quoted as the store wrote it.
 */
function Receipt({ booking: b }: { booking: Booking }) {
  const store = b.store?.name ?? 'Assigned store';
  const status = listStatus[b.status] ?? unknownStatus;
  const when = philippineTime(b.created_at);
  const reason = b.decision_reason || b.cancellation_reason;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy(
          '{{store}}, booking {{id}}, {{status}}. {{date}}.',
          {
            store,
            id: b.id,
            status: copy(status.label),
            date: when,
          },
        )}
        accessibilityHint="Opens this booking."
        onPress={() => openBooking(b.id)}
        className="flex-row items-center gap-3 rounded-t-card bg-surface px-4 pb-4 pt-4 active:opacity-80"
        style={{ boxShadow: theme.shadow.hangingTag }}
      >
        <StoreMedal store={b.store} dim={b.status !== 'completed'} />
        <View className="min-w-0 flex-1 gap-1">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-body-shopper text-ink-primary"
          >
            {store}
          </Text>
          <Text translate={false} className="text-ink-secondary type-caption">
            {`#${b.id} · ${when} · ${parcelLine(b)}`}
          </Text>
          {reason ? (
            <Text translate={false} className="text-danger-ink type-caption">
              {`“${reason}”`}
            </Text>
          ) : null}
          <Stamp
            label={status.label}
            tone={STAMP_TONE[b.status] ?? 'off'}
            small
            still
          />
        </View>
        <View className="shrink-0 items-end">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-body-shopper text-ink-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(b.service_fee)}
          </Text>
          <Text className="text-ink-secondary type-metadata">service fee</Text>
        </View>
      </Pressable>
      <Valance className="bg-surface" size={theme.space[3]} />
    </View>
  );
}

function parcelLine(b: Booking) {
  const s = b.parcel_summary;
  if (!s) return copy('Parcels unavailable');
  if (b.status === 'completed')
    return copy('{{claimed}} of {{total}} claimed', {
      claimed: s.claimed,
      total: s.total,
    });
  if (b.status === 'active')
    return copy('{{received}} of {{total}} received', {
      received: s.received + s.claimed,
      total: s.total,
    });
  return s.total === 1
    ? copy('1 parcel')
    : copy('{{count}} parcels', { count: s.total });
}

/**
 * The one sentence about what is happening right now. Every clause is a server field; the
 * response countdown only formats the server's deadline and, once it passes, says the booking is
 * waiting on a decision rather than declaring it expired — only the server can say that.
 */
function NowLine({ booking: b }: { booking: Booking }) {
  const deadline =
    b.status === 'pending' && b.booking_type === 'on_demand'
      ? b.response_deadline_at
      : null;
  const now = useNow(!!deadline);
  let icon: ComponentType<IconProps> = HourglassMedium;
  let text: string | null = null;
  if (b.status === 'pending') {
    if (b.booking_type === 'walk_in')
      text = 'Show your booking QR at the store to be accepted.';
    else if (b.booking_type === 'on_demand') {
      const left = deadline ? Date.parse(deadline) - now : 0;
      text =
        left > 0
          ? copy('Waiting for the store. It answers within {{left}}.', {
              left: remainingTime(left),
            })
          : 'Waiting for the store’s decision.';
    } else {
      icon = CalendarBlank;
      const first = b.parcels?.[0];
      text = copy('The store is reviewing your schedule: {{range}}.', {
        range: dateRangeLabel(first?.expected_from, first?.expected_until),
      });
    }
  } else if (b.status === 'payment_required') {
    icon = Wallet;
    const { due } = activationDue(b);
    const owed = decimal(
      due.reduce((sum, o) => sum + cents(o.outstanding_amount), 0),
    );
    const dueAt = b.payment_correction_due_at ?? b.payment_due_at;
    text = b.payment_review_state?.is_paused
      ? 'The store is checking your payment.'
      : due.length
        ? copy('{{amount}} due by {{time}}.', {
            amount: peso(owed),
            time: philippineTime(dueAt),
          })
        : 'The store accepted. Open the booking to see what to pay.';
  } else if (b.status === 'active') {
    icon = Package;
    const held = b.parcel_summary?.received ?? 0;
    const cash = counterDue(b).total;
    if (cash > 0) icon = Money;
    text = cash
      ? copy('Bring {{amount}} in cash to claim at the store.', {
          amount: peso(decimal(cash)),
        })
      : held
        ? held === 1
          ? 'The store is holding a parcel for you.'
          : copy('The store is holding {{count}} parcels for you.', {
              count: held,
            })
        : 'The store is expecting your parcels.';
  } else if (b.decision_reason || b.cancellation_reason) {
    icon = WarningCircle;
    text = b.decision_reason || b.cancellation_reason || null;
  }
  if (!text) return null;
  return (
    <View
      className="flex-row items-start gap-2 rounded-card bg-booking-muted p-3"
      accessibilityLiveRegion={deadline ? 'none' : 'polite'}
    >
      <DecorIcon
        icon={icon}
        size={theme.icon.small}
        color={theme.color.action.shopper}
      />
      <Text
        translate={!b.decision_reason && !b.cancellation_reason}
        className="min-w-0 flex-1 text-ink-primary type-caption"
      >
        {text}
      </Text>
    </View>
  );
}

/**
 * The move an Active card offers without opening the booking first. Only moves the server already
 * allows: the booking QR while a walk-in is pending, the claim QR once a parcel is held, payment
 * while payment is required, and cancelling a request no store has answered. Cancelling after
 * acceptance can involve a refund, so it stays on the booking's own screen where that is spelled
 * out.
 */
function QuickActions({
  booking: b,
  held,
  cancelling,
  canCancel,
  onCancel,
  fallback = null,
}: {
  booking: Booking;
  held: number;
  cancelling: boolean;
  canCancel: boolean;
  onCancel: () => void;
  /** Drawn instead when the server allows no move from the list. */
  fallback?: ReactNode;
}) {
  const cancellable =
    b.status === 'pending' &&
    b.allowed_actions.some((action) => action === 'cancel');
  const primary =
    b.status === 'pending' && b.booking_type === 'walk_in' ? (
      <AppButton
        label="Show booking QR"
        icon={QrCode}
        onPress={() => openBooking(b.id, 'qr')}
      />
    ) : b.status === 'payment_required' ? (
      <AppButton
        label={
          b.payment_review_state?.is_paused
            ? 'View payment status'
            : activationDue(b).cashOnly
              ? 'View cash payment'
              : 'Continue to payment'
        }
        icon={Wallet}
        onPress={() => openBooking(b.id)}
      />
    ) : b.status === 'active' && held > 0 ? (
      <AppButton
        label={
          held === 1
            ? 'Show claim QR'
            : copy('Claim {{count}} parcels', { count: held })
        }
        icon={QrCode}
        accessibilityHint="Opens the claim QR for the store owner to scan."
        onPress={() => openBooking(b.id, 'claim')}
      />
    ) : null;
  if (!primary && !cancellable) return fallback;
  return (
    <View className="gap-2 px-4 pb-4">
      {primary}
      {cancellable && (
        <AppButton
          label="Cancel request"
          variant="secondary"
          tone="danger"
          icon={XCircle}
          loading={cancelling}
          disabled={!canCancel && !cancelling}
          onPress={onCancel}
        />
      )}
    </View>
  );
}

function EmptyState({
  tab,
  filtered,
  onClear,
}: {
  tab: Tab;
  filtered: boolean;
  onClear: () => void;
}) {
  if (tab === 'current')
    return (
      <TabEmpty
        art={<BareLine />}
        title="No bookings in progress"
        body={copy('Find a store near you to hold your next parcel.')}
      >
        <AppButton
          label="Find a store"
          icon={Storefront}
          onPress={() => router.dismissTo('/shopper/home')}
        />
      </TabEmpty>
    );
  return (
    <TabEmpty
      art={<EmptyClipboard />}
      title={
        filtered ? 'No bookings match these filters' : 'No past bookings yet'
      }
      body={
        filtered
          ? copy('Try a wider date range or another status.')
          : copy('Completed, cancelled and expired bookings will appear here.')
      }
    >
      {filtered ? (
        <AppButton
          label="Clear filters"
          variant="secondary"
          onPress={onClear}
        />
      ) : null}
    </TabEmpty>
  );
}

/** Stable placeholder geometry while the first page loads. No shimmer, so nothing to reduce. */
function ListSkeleton() {
  return (
    <View
      accessible
      accessibilityLabel="Loading your bookings"
      accessibilityState={{ busy: true }}
      className="gap-4"
    >
      {[0, 1].map((i) => (
        <View
          key={i}
          className="gap-3 rounded-panel border border-booking-storeBorder bg-surface p-4"
        >
          <View className="flex-row gap-3">
            <View className="h-12 w-12 rounded-control bg-booking-muted" />
            <View className="flex-1 gap-2">
              <View className="h-4 w-2/3 rounded-control bg-booking-muted" />
              <View className="h-3 w-1/3 rounded-control bg-booking-muted" />
            </View>
          </View>
          <View className="h-12 rounded-card bg-booking-muted" />
        </View>
      ))}
    </View>
  );
}
