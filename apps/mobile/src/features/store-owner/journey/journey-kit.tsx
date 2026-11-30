import {
  ArrowCounterClockwise,
  CaretDown,
  Check,
  Clock,
  Coins,
  Hourglass,
  Note,
  Storefront,
  Truck,
  WarningCircle,
  X,
  type IconProps,
} from 'phosphor-react-native';
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { Text } from '@/components/ui/app-text';
import { Valance } from '@/components/ui/valance';
import {
  BackDisc,
  BottleCap,
  Clothesline,
  Hidden,
  Hung,
  ParcelBox,
  Stamp,
  TapedSlip,
  TYPE_LABEL,
} from '@/features/booking/booking-line';
import {
  CelebrationBoundary,
  lazyLottie,
  useMotionReady,
} from '@/features/booking/booking-celebration';
import { WalletMark } from '@/features/booking/booking-ui';
import { DeadlineClock } from '@/features/booking/countdown-pill';
import {
  dateRangeLabel,
  methodName,
  peso,
  philippineTime,
  remainingTime,
  sizeNames,
  type BookingType,
} from '@/features/booking/draft';
import { parcelCategory } from '@/features/booking/parcel-category';
import { OfflineStrip, useNow } from '@/features/booking/payment-ui';
import { isWallet } from '@/features/booking/wallets';
import { copy } from '@/i18n/copy';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';
import type { OwnerBooking, OwnerParcel } from '../scan/scan-api';
import { parcelsOf, shopperName, tracking } from '../scan/scan-ui';
import { ownerStage } from './owner-stage';

/**
 * The owner booking journey ("Likod ng Tindahan", design/store-owner-canvas/redesign/owner-journey.html):
 * the shopper's line of kraft boxes seen from behind the counter, under the owner's rust awning. Every
 * piece here draws server values it is handed; none of them decides a state.
 */

const color = theme.color;
const hold = theme.booking.color.scheduled;

/** Whose turn it is: the owner's (rust), someone else's (amber), paused, ended (clay), or done (green, after handover only). */
export type Tone = 'act' | 'wait' | 'neutral' | 'ended' | 'ok';

// --- The awning sign: the shopper's name, the booking's cap ---

const typeOf = (b: OwnerBooking) => b.booking_type as BookingType;

/** `#1042 · On-Demand · 1 parcel`: the type word is always written, the cap only repeats it. */
export function bookingMeta(b: OwnerBooking) {
  const count = b.parcels?.length ?? b.parcel_summary?.total ?? 0;
  const type = TYPE_LABEL[typeOf(b)] ?? '';
  return count === 1
    ? copy('#{{id}} · {{type}} · 1 parcel', { id: b.id, type })
    : copy('#{{id}} · {{type}} · {{count}} parcels', {
        id: b.id,
        type,
        count,
      });
}

/** The rust sign over the line. With no booking yet it draws its skeleton. */
export function OwnerSign({
  booking: b,
  title,
  sub,
  onBack,
}: {
  booking?: OwnerBooking;
  /** With no booking (a scan result), the sign carries these words instead of its skeleton. */
  title?: string;
  sub?: string;
  onBack: () => void;
}) {
  return (
    <View accessibilityState={b || title ? undefined : { busy: true }}>
      <View className="flex-row items-center gap-3 bg-action-owner px-4 pb-3 pt-1">
        <BackDisc onPress={onBack} label="Back" />
        {b ? (
          <View className="min-w-0 flex-1">
            <Text
              accessibilityRole="header"
              translate={false}
              className="font-jakarta-extrabold text-ink-action type-auth-title"
            >
              {shopperName(b)}
            </Text>
            <Text
              translate={false}
              className="font-jakarta-semibold text-ink-action type-caption"
            >
              {bookingMeta(b)}
            </Text>
          </View>
        ) : title ? (
          <View className="min-w-0 flex-1">
            <Text
              accessibilityRole="header"
              className="font-jakarta-extrabold text-ink-action type-auth-title"
            >
              {title}
            </Text>
            {sub ? (
              <Text className="font-jakarta-semibold text-ink-action type-caption">
                {sub}
              </Text>
            ) : null}
          </View>
        ) : (
          <View className="min-w-0 flex-1 gap-2">
            <View className="h-5 w-3/4 rounded-control bg-tint-owner" />
            <View className="h-3 w-2/5 rounded-control bg-tint-owner" />
          </View>
        )}
        {b && TYPE_LABEL[typeOf(b)] ? (
          <View className="h-prominent w-prominent items-center justify-center rounded-pill border-focus border-accent-peach bg-canvas">
            <BottleCap type={typeOf(b)} label={false} />
          </View>
        ) : null}
      </View>
      <Valance className="bg-action-owner" size={theme.space[6]} />
    </View>
  );
}

// --- The line: the owner's five stages, a fixed strip under the sign (no hanging tag) ---

const NOW: Record<
  Exclude<Tone, 'neutral'>,
  { box: string; icon: ComponentType<IconProps>; ink: string }
> = {
  act: { box: 'bg-action-owner', icon: Storefront, ink: color.text.onAction },
  wait: {
    box: 'border-focus border-booking-scheduled bg-warning-surface',
    icon: Hourglass,
    ink: hold,
  },
  ended: {
    box: 'border-focus border-danger-foreground bg-danger-surface',
    icon: X,
    ink: color.status.danger.ink,
  },
  ok: {
    box: 'bg-success-foreground',
    icon: Check,
    ink: color.text.onAction,
  },
};

function StageTagBox({
  box,
  icon: Icon,
  ink,
}: {
  box: string;
  icon: ComponentType<IconProps> | null;
  ink: string;
}) {
  return (
    <View
      className={`h-10 w-10 items-center justify-center rounded-control pt-2 ${box}`}
    >
      <View className="absolute top-1 h-1 w-1 self-center rounded-pill bg-canvas" />
      {Icon ? (
        <Icon size={theme.icon.small - 2} color={ink} weight="bold" />
      ) : null}
    </View>
  );
}

export function OwnerStageLine({
  booking,
  tone,
}: {
  booking: OwnerBooking;
  tone: Tone;
}) {
  const { stages, current, ended, done } = ownerStage(booking);
  return (
    <StageStrip
      stages={stages}
      current={current}
      ended={ended}
      done={done}
      tone={tone}
      label={copy('Booking stage: {{stage}}', {
        stage: stages[current] ?? '',
      })}
    />
  );
}

/**
 * The stage line itself, for any named stages: kraft ticks behind, the current tag in the tone,
 * canvas tags ahead. `current` -1 draws every stage still ahead (nothing started yet).
 */
export function StageStrip({
  stages,
  current,
  tone,
  label,
  ended = false,
  done = false,
}: {
  stages: readonly string[];
  current: number;
  tone: Tone;
  label: string;
  ended?: boolean;
  done?: boolean;
}) {
  const n = stages.length;
  const now = NOW[tone === 'neutral' ? 'wait' : tone];
  return (
    <Clothesline height={theme.layout.stageCollapse.to} label={label}>
      {stages.map((name, i) => {
        if (ended && i > current) return null;
        const t = 0.1 + (0.8 * i) / (n - 1);
        const past = i < current || (done && i === current);
        const tag =
          i === current && !done ? (
            <StageTagBox {...now} />
          ) : past ? (
            done ? (
              <StageTagBox
                box="border border-success-foreground bg-success-surface"
                icon={Check}
                ink={color.status.success.foreground}
              />
            ) : (
              <StageTagBox
                box="border border-decor-kraft-edge bg-decor-kraft-top"
                icon={Check}
                ink={hold}
              />
            )
          ) : (
            <StageTagBox
              box="border border-border-add-edge bg-canvas"
              icon={null}
              ink={color.text.secondary}
            />
          );
        return (
          <Hung key={name} t={t}>
            <Hidden>
              <View className="items-center">
                {tag}
                <Text
                  numberOfLines={1}
                  className={`mt-1 type-metadata ${i === current ? 'font-jakarta-extrabold text-ink-primary' : past ? 'font-jakarta-semibold text-ink-primary' : 'font-jakarta-semibold text-ink-secondary'}`}
                >
                  {name}
                </Text>
              </View>
            </Hidden>
          </Hung>
        );
      })}
    </Clothesline>
  );
}

/** The pinned top of every journey page: the sign, then the line. */
export function JourneyTop({
  booking,
  tone,
  title,
  sub,
  offline,
  onBack,
}: {
  booking?: OwnerBooking;
  tone: Tone;
  title?: string;
  sub?: string;
  /** Offline: a strip under the awning saying how old the page is and what waits for a connection. */
  offline?: { updatedAt?: number; consequence: string };
  onBack: () => void;
}) {
  return (
    <View className="bg-canvas" style={{ zIndex: 1 }}>
      <OwnerSign booking={booking} title={title} sub={sub} onBack={onBack} />
      {offline ? (
        <View className="px-4 pt-2">
          <OfflineStrip
            updatedAt={offline.updatedAt}
            consequence={offline.consequence}
          />
        </View>
      ) : null}
      {booking ? (
        <View className="px-4">
          <OwnerStageLine booking={booking} tone={tone} />
        </View>
      ) : null}
    </View>
  );
}

// --- The turn band: whose turn, and the one thing this stage asks for ---

const BAND: Record<
  Tone,
  { box: string; ink: string; inkClass: string; icon: ComponentType<IconProps> }
> = {
  act: {
    box: 'border-action-owner bg-tint-owner',
    ink: color.text.ownerAccent,
    inkClass: 'text-ink-owner',
    icon: Storefront,
  },
  wait: {
    box: 'border-decor-kraft-top bg-warning-surface',
    ink: hold,
    inkClass: 'text-booking-scheduled',
    icon: Hourglass,
  },
  neutral: {
    box: 'border-border-sand-edge bg-panel-owner',
    ink: color.text.secondary,
    inkClass: 'text-ink-secondary',
    icon: Clock,
  },
  ended: {
    box: 'border-danger-foreground bg-danger-surface',
    ink: color.status.danger.ink,
    inkClass: 'text-danger-ink',
    icon: X,
  },
  ok: {
    box: 'border-success-foreground bg-success-surface',
    ink: color.status.success.foreground,
    inkClass: 'text-success-foreground',
    icon: Check,
  },
};

const WHOSE: Record<Tone, string> = {
  act: 'Your turn',
  wait: 'Their turn',
  neutral: 'Paused',
  ended: 'Ended',
  ok: 'Done',
};

/** A server deadline the band counts down to. The arc is drawn only when the window has a published start. */
export type TurnClock = {
  deadline: string;
  start?: string | null;
  /** The bold line while it runs: `time` is "8:42". */
  live: (time: string) => string;
  /** Offline the clock would count a window the server may have closed: it says the time instead. */
  offline: (time: string) => string;
  closed: string;
  /** TalkBack hears it at 5, 2 and 1 minutes left, never every second. */
  announce?: (minutes: number) => string;
};

export type Turn = {
  tone: Tone;
  /** Who it is waiting on, when not "Your turn"/"Their turn": "Courier's turn", "Shopper's turn". */
  whose?: string;
  title: string;
  line?: string;
  clock?: TurnClock;
};

const ANNOUNCE_AT = [300, 120, 60];

export function TurnBand({ turn, online }: { turn: Turn; online: boolean }) {
  const band = BAND[turn.tone];
  const clock = turn.clock;
  const now = useNow(online && !!clock);
  const left = clock ? Date.parse(clock.deadline) - now : 0;
  const said = useRef(new Set<number>());
  useEffect(() => {
    if (!clock?.announce || !online || left <= 0) return;
    const mark = ANNOUNCE_AT.find(
      (s) => left / 1000 <= s && !said.current.has(s),
    );
    if (mark === undefined) return;
    ANNOUNCE_AT.filter((s) => s >= mark).forEach((s) => said.current.add(s));
    AccessibilityInfo.announceForAccessibility(
      clock.announce(Math.ceil(left / 60000)),
    );
  }, [clock, left, online]);
  const title = !clock
    ? turn.title
    : !online
      ? clock.offline(philippineTime(clock.deadline))
      : left > 0
        ? clock.live(remainingTime(left))
        : clock.closed;
  const span =
    clock?.start && Date.parse(clock.deadline) > Date.parse(clock.start)
      ? Date.parse(clock.deadline) - Date.parse(clock.start)
      : 0;
  const line = [turn.whose ?? WHOSE[turn.tone], turn.line]
    .filter(Boolean)
    .join(' · ');
  const Icon = band.icon;
  return (
    <View
      accessible
      accessibilityRole={clock ? 'timer' : 'summary'}
      accessibilityLabel={`${title}. ${line}`}
      testID="turn-band"
      className={`flex-row items-center gap-3 rounded-panel border py-2 pl-2 pr-4 ${band.box}`}
    >
      {clock && online && left > 0 ? (
        <DeadlineClock
          icon={Clock}
          ringColor={hold}
          fraction={span ? Math.max(0, Math.min(1, left / span)) : undefined}
        />
      ) : (
        <Hidden>
          <View className="h-10 w-10 items-center justify-center rounded-pill bg-surface">
            <Icon size={theme.icon.medium} color={band.ink} />
          </View>
        </Hidden>
      )}
      <View className="min-w-0 flex-1">
        <Text
          translate={false}
          className="font-jakarta-extrabold text-card-title text-ink-primary"
          style={clock ? { fontVariant: ['tabular-nums'] } : undefined}
        >
          {title}
        </Text>
        <Text
          translate={false}
          className={`font-jakarta-semibold type-caption ${band.inkClass}`}
        >
          {line}
        </Text>
      </View>
    </View>
  );
}

// --- Money on paper: resibo groups, fee lines, holds, the wallet ---

/** A label, a dotted leader, and the amount. At Large text the amount drops under its label. */
export function FeeLine({
  label,
  sub,
  value,
  big = false,
  mute = false,
}: {
  label: string;
  sub?: string;
  value: string;
  big?: boolean;
  mute?: boolean;
}) {
  const ink = mute ? 'text-ink-secondary' : 'text-ink-primary';
  return (
    <View className="flex-row flex-wrap items-end gap-x-2">
      <View className="min-w-0 shrink">
        <Text
          className={`font-jakarta-semibold ${big ? 'text-body-owner' : 'type-caption'} ${ink}`}
        >
          {label}
        </Text>
        {!!sub && (
          <Text className="text-ink-secondary type-metadata">{sub}</Text>
        )}
      </View>
      <Hidden className="mb-2 min-w-2 flex-1">
        <Svg width="100%" height={2}>
          <Line
            x1={0}
            y1={1}
            x2="100%"
            y2={1}
            stroke={color.border.addEdge}
            strokeWidth={2}
            strokeDasharray="2 4"
          />
        </Svg>
      </Hidden>
      <Text
        translate={false}
        className={`ml-auto font-jakarta-extrabold ${big ? 'text-screen-title' : 'text-section-title'} ${ink}`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
    </View>
  );
}

/** One money direction on the resibo. Money leaving the drawer sits on the warning wash, alone. */
export function ResiboGroup({
  label,
  icon: Icon,
  out = false,
  first = false,
  children,
}: {
  label: string;
  icon: ComponentType<IconProps>;
  out?: boolean;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      className={`gap-3 py-3 ${out ? '-mx-4 bg-warning-surface px-4' : first ? '' : 'border-t border-border'}`}
    >
      <View className="flex-row items-center gap-2">
        <Icon
          size={theme.icon.small}
          color={out ? hold : color.text.primary}
          weight="bold"
        />
        <Text
          accessibilityRole="header"
          className={`font-jakarta-extrabold type-caption ${out ? 'text-booking-scheduled' : 'text-ink-primary'}`}
        >
          {label}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** The resibo's total, under a dashed rule. */
export function ResiboTotal({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View className="border-t-2 border-dashed border-border-add-edge pt-2">
      <FeeLine label={label} value={value} big />
    </View>
  );
}

/** A stamp pressed on the corner of a resibo, a tag or a slip. Decorative: the words beside it carry the state. */
export function CornerStamp({
  label,
  tone,
}: {
  label: string;
  tone: 'ink' | 'act' | 'hold' | 'bad' | 'ok';
}) {
  return (
    <Hidden className="absolute right-4 top-12">
      <Stamp label={label} tone={tone} />
    </Hidden>
  );
}

/** What accepting holds: parcel spaces as boxes, parcel credits as coins, released ones on sand. */
export function HoldChip({
  kind,
  label,
}: {
  kind: 'space' | 'credit' | 'released';
  label: string;
}) {
  return (
    <View
      className={`min-h-8 flex-row items-center gap-2 rounded-pill py-1 pl-1 pr-3 ${kind === 'released' ? 'bg-sand-well' : 'bg-tint-owner'}`}
    >
      <Hidden>
        {kind === 'space' ? (
          <ParcelBox n="" size={theme.icon.standard} />
        ) : kind === 'credit' ? (
          <View className="h-6 w-6 items-center justify-center rounded-pill border-focus border-decor-kraft-edge bg-accent-peach">
            <Text className="font-jakarta-extrabold text-decor-onCoin type-metadata">
              1
            </Text>
          </View>
        ) : (
          <View className="h-6 w-6 items-center justify-center">
            <ArrowCounterClockwise
              size={theme.icon.small}
              color={color.text.primary}
            />
          </View>
        )}
      </Hidden>
      <Text
        translate={false}
        className={`font-jakarta-bold type-caption ${kind === 'released' ? 'text-ink-primary' : 'text-ink-on-owner-tint'}`}
      >
        {label}
      </Text>
    </View>
  );
}

export const holdChips = (count: number, reserved = false) => (
  <View className="flex-row flex-wrap gap-2">
    <HoldChip
      kind="space"
      label={
        reserved
          ? count === 1
            ? '1 space reserved'
            : copy('{{count}} spaces reserved', { count })
          : count === 1
            ? '1 parcel space'
            : copy('{{count}} parcel spaces', { count })
      }
    />
    <HoldChip
      kind="credit"
      label={
        reserved
          ? count === 1
            ? '1 credit reserved'
            : copy('{{count}} credits reserved', { count })
          : count === 1
            ? '1 parcel credit'
            : copy('{{count}} parcel credits', { count })
      }
    />
  </View>
);

/** The wallet as the provider's own tile beside its name; cash is a coin. */
export function WalletTile({ method }: { method: string | null | undefined }) {
  return (
    <View className="flex-row items-center gap-2 self-start rounded-pill border border-border-sand-edge bg-surface py-1 pl-1 pr-3">
      {isWallet(method) ? (
        <WalletMark provider={method} />
      ) : (
        <Hidden>
          <View className="h-6 w-6 items-center justify-center rounded-control bg-decor-kraft-top">
            <Text className="font-jakarta-extrabold text-decor-onCoin type-metadata">
              ₱
            </Text>
          </View>
        </Hidden>
      )}
      <Text className="font-jakarta-bold text-ink-primary type-caption">
        {methodName(method)}
      </Text>
    </View>
  );
}

/** The money the shopper owes, on a tag hung by its own string. */
export function OwedTag({
  label,
  amount,
  method,
  sub,
  cash = false,
  stamp,
  compact = false,
  onPress,
  accessibilityHint,
  testID,
}: {
  label: string;
  amount: string;
  method?: string | null;
  sub?: ReactNode;
  cash?: boolean;
  stamp?: { label: string; tone: 'ink' | 'act' | 'hold' };
  compact?: boolean;
  onPress?: () => void;
  accessibilityHint?: string;
  testID?: string;
}) {
  const body = (
    <View
      className={`items-center gap-2 rounded-panel border-focus bg-surface px-4 pb-4 pt-8 ${cash ? 'border-decor-kraft-top' : 'border-accent-peach'}`}
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      <Hidden className="absolute inset-x-0 top-3 items-center">
        <View className="h-3 w-3 rounded-pill border-focus border-accent-peach bg-canvas" />
      </Hidden>
      <Text className="text-center font-jakarta-bold text-ink-secondary type-caption">
        {label}
      </Text>
      <Text
        translate={false}
        className={`text-center font-jakarta-extrabold text-ink-primary ${compact ? 'text-display' : 'text-credit-count'}`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {amount}
      </Text>
      {method !== undefined ? <WalletTile method={method} /> : null}
      {typeof sub === 'string' ? (
        <Text
          translate={false}
          className="text-center text-ink-secondary type-caption"
        >
          {sub}
        </Text>
      ) : (
        sub
      )}
      {stamp ? (
        <Hidden className="absolute -right-1 top-8">
          <Stamp label={stamp.label} tone={stamp.tone} small still />
        </Hidden>
      ) : null}
    </View>
  );
  return (
    <View testID={testID} className="items-center">
      <Hidden>
        <View
          className="h-6 bg-decor-string"
          style={{ width: theme.border.focus }}
        />
      </Hidden>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${amount}`}
          accessibilityHint={accessibilityHint}
          onPress={onPress}
          className="-mt-2 w-full active:opacity-80"
        >
          {body}
        </Pressable>
      ) : (
        <View className="-mt-2 w-full">{body}</View>
      )}
    </View>
  );
}

// --- Parcels in a request: kraft boxes in a crate, each opening to its details ---

function codLine(p: OwnerParcel, name: string) {
  if (!p.is_cod || !p.cod_amount) return 'None, prepaid';
  const amount = peso(p.cod_amount);
  if (p.deferred_cod)
    return copy('{{amount}}, you advance it in cash', { amount });
  switch (p.cod_funding_mode) {
    case 'digital':
      return copy('{{amount}}, {{name}} funds it by {{method}}', {
        amount,
        name,
        method: methodName(p.digital_payment_provider),
      });
    case 'cash':
      return copy('{{amount}}, {{name}} pays it in cash at your counter', {
        amount,
        name,
      });
    case 'mixed':
      return copy('{{amount}}: {{digital}} by {{method}}, {{cash}} in cash', {
        amount,
        digital: peso(p.digital_cod_amount ?? '0'),
        method: methodName(p.digital_payment_provider),
        cash: peso(p.cash_cod_amount ?? '0'),
      });
    default:
      return amount;
  }
}

function CrateRow({
  parcel: p,
  booking: b,
  first,
  open: startOpen,
}: {
  parcel: OwnerParcel;
  booking: OwnerBooking;
  first: boolean;
  open: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const category = parcelCategory(p.content_category);
  const size = sizeNames[p.size_category] ?? 'Size not given';
  const name = b.shopper?.first_name ?? 'The shopper';
  const cod = !!p.is_cod && !!p.cod_amount && Number(p.cod_amount) > 0;
  const facts: [string, string][] = [
    ['Tracking', tracking(p)],
    ["What's inside", p.description || category.label],
    ['COD', codLine(p, name)],
  ];
  if (b.booking_type === 'pre_scheduled')
    facts.push(['Arrives', dateRangeLabel(p.expected_from, p.expected_until)]);
  return (
    <View className={first ? '' : 'border-t border-border'}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={copy(
          'Parcel {{n}}, {{courier}}, {{size}}, {{category}}',
          {
            n: p.position,
            courier: p.courier_name || 'Courier not given',
            size,
            category: category.label,
          },
        )}
        onPress={() => setOpen((o) => !o)}
        className="min-h-prominent flex-row items-center gap-3 px-4 py-2 active:bg-pressed-row"
      >
        <Hidden>
          <ParcelBox n={p.position} />
        </Hidden>
        <View className="min-w-0 flex-1">
          <Text
            translate={false}
            className="font-jakarta-bold text-card-title text-ink-primary"
          >
            {p.courier_name || 'Courier not given'}
          </Text>
          <Text className="text-ink-secondary type-caption">
            {copy('{{size}} · {{category}}', {
              size,
              category: category.label,
            })}
          </Text>
        </View>
        {cod ? (
          <View className="flex-row items-center gap-1 rounded-pill bg-warning-surface px-2 py-1">
            <Coins size={theme.icon.small - 2} color={hold} weight="bold" />
            <Text className="font-jakarta-bold text-booking-scheduled type-metadata">
              COD
            </Text>
          </View>
        ) : null}
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <CaretDown size={theme.icon.medium} color={color.text.secondary} />
        </View>
      </Pressable>
      {open && (
        <View className="mx-4 mb-3 rounded-card bg-canvas px-3">
          {facts.map(([label, value], i) => (
            <View
              key={label}
              className={`flex-row justify-between gap-3 py-2 ${i > 0 ? 'border-t border-border' : ''}`}
            >
              <Text className="text-ink-secondary type-caption">{label}</Text>
              <Text
                translate={false}
                selectable
                className="min-w-0 shrink text-right font-jakarta-bold text-caption text-ink-primary"
              >
                {value}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** The request's parcels, one kraft box per row. Custody pills never appear before acceptance. */
export function Crate({
  booking: b,
  openFirst = false,
}: {
  booking: OwnerBooking;
  openFirst?: boolean;
}) {
  const list = parcelsOf(b);
  if (!list.length) return null;
  return (
    <View
      accessibilityLabel="Parcels in this request"
      className="overflow-hidden rounded-panel border border-border bg-surface"
    >
      {list.length > 1 && (
        <Text className="px-4 pt-3 text-ink-secondary type-caption">
          Tap a box for its details.
        </Text>
      )}
      {list.map((p, i) => (
        <CrateRow
          key={p.id}
          parcel={p}
          booking={b}
          first={i === 0}
          open={openFirst && i === 0}
        />
      ))}
    </View>
  );
}

// --- Ended pages: the boxes have dropped off the line, and a slip says what happened ---

const TIPS = [-74, 12, 96];

export function FallenBoxes({ count }: { count: number }) {
  return (
    <Hidden>
      <View className="-mb-2 h-16">
        {Array.from({ length: Math.min(count, 3) }, (_, i) => (
          <View
            key={i}
            className="absolute bottom-1"
            style={{
              left: `${18 + i * 22}%`,
              transform: [{ rotate: `${TIPS[i % 3]}deg` }],
              opacity: 0.85,
            }}
          >
            <ParcelBox n={i + 1} state="blank" />
          </View>
        ))}
        <View className="absolute -inset-x-4 bottom-0 h-2 rounded-control bg-border-sand-edge" />
      </View>
    </Hidden>
  );
}

/** Words that matter, taped to the wall: what the server did, or what the owner said. */
export function OutcomeSlip({
  head,
  from,
  said,
  quote = false,
  stamp,
}: {
  head?: string;
  from?: string;
  said: string;
  /** The owner's own words: quoted and larger. A system line is plain body. */
  quote?: boolean;
  stamp?: { label: string; tone: 'ink' | 'hold' | 'bad' | 'ok' };
}) {
  return (
    <TapedSlip>
      {head ? (
        <Text
          accessibilityRole="header"
          className="font-jakarta-extrabold text-section-title text-ink-primary"
        >
          {head}
        </Text>
      ) : null}
      {from ? (
        <View className="flex-row items-center gap-2">
          <Note size={theme.icon.small} color={color.text.ownerAccent} />
          <Text className="font-jakarta-semibold text-ink-secondary type-caption">
            {from}
          </Text>
        </View>
      ) : null}
      <Text
        translate={false}
        className={
          quote
            ? 'font-jakarta-semibold text-section-title text-ink-primary'
            : 'text-ink-primary type-body-owner'
        }
      >
        {quote ? `“${said}”` : said}
      </Text>
      {stamp ? (
        <View className="items-end">
          <Stamp label={stamp.label} tone={stamp.tone} still />
        </View>
      ) : null}
    </TapedSlip>
  );
}

// --- The owner's checks and the cash drawer ---

/** A clipboard of the owner's own checks. Ink ticks only; the edge turns ink once every one is ticked. */
export function Clipboard({
  head,
  all,
  children,
}: {
  head: string;
  all: boolean;
  children: ReactNode;
}) {
  return (
    <View
      accessibilityRole="none"
      accessibilityLabel={head}
      className={`mt-3 rounded-panel bg-surface pt-3 ${all ? 'border-focus border-ink-primary' : 'border border-border'}`}
    >
      <Hidden className="absolute inset-x-0 -top-3 items-center">
        <View className="h-6 w-16 items-center rounded-control bg-border-field pt-1">
          <View className="h-2 w-6 rounded-control bg-canvas" />
        </View>
      </Hidden>
      <View className="flex-row items-center gap-2 px-4 pb-2 pt-2">
        <WarningCircle size={theme.icon.medium} color={hold} />
        <Text className="font-jakarta-bold text-booking-scheduled type-caption">
          {head}
        </Text>
      </View>
      <View className="border-t border-border">{children}</View>
    </View>
  );
}

/** The cash drawer: where the owner states the amount they counted. */
export function Kaha({
  title,
  sub,
  children,
}: {
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-3 rounded-panel border border-border-sand-edge bg-panel-owner p-4">
      <View className="flex-row items-center gap-3">
        <Hidden>
          <View className="h-12 w-12 items-center justify-center rounded-pill bg-tint-owner">
            <Coins size={theme.icon.standard} color={color.text.ownerAccent} />
          </View>
        </Hidden>
        <View className="min-w-0 flex-1">
          <Text
            accessibilityRole="header"
            className="font-jakarta-extrabold text-card-title text-ink-primary"
          >
            {title}
          </Text>
          <Text className="text-ink-secondary type-caption">{sub}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

/** An ink tick beside a fact that is already true: a confirmed part, never green. */
export function InkLine({ text }: { text: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <Hidden>
        <View className="h-6 w-6 items-center justify-center rounded-control bg-ink-primary">
          <Check
            size={theme.icon.small}
            color={color.text.onAction}
            weight="bold"
          />
        </View>
      </Hidden>
      <Text
        translate={false}
        className="min-w-0 flex-1 font-jakarta-semibold text-ink-primary type-caption"
      >
        {text}
      </Text>
    </View>
  );
}

// --- Waiting on someone: the app's own loops, in a halo ---

const HERO = theme.layout.successRingSize;

/** A wait that is still happening (hourglass) or a window running (clock). Static under reduced motion. */
export function WaitingHero({
  kind,
  title,
  sub,
  timer,
}: {
  kind: 'hourglass' | 'clock';
  title: string;
  sub?: string;
  timer?: string;
}) {
  const reduced = useReduceMotion();
  const ready = useMotionReady();
  const [BookingLottie] = useState(lazyLottie);
  const Icon = kind === 'clock' ? Clock : Hourglass;
  // The Lottie loops are drawn in white for a dark disc (as the shopper's are), so the disc is dark.
  const still = <Icon size={theme.icon.large} color={color.text.onAction} />;
  return (
    <View className="items-center gap-2">
      <Hidden>
        <View
          className="items-center justify-center rounded-pill bg-warning-surface"
          style={{ width: HERO, height: HERO }}
        >
          <View
            className="items-center justify-center overflow-hidden rounded-pill bg-booking-scheduled"
            style={{
              width: theme.layout.noticeMarkSize + theme.space[4],
              height: theme.layout.noticeMarkSize + theme.space[4],
            }}
          >
            {reduced || !ready ? (
              still
            ) : (
              <CelebrationBoundary fallback={still}>
                <Suspense fallback={still}>
                  <BookingLottie
                    kind={kind}
                    size={theme.layout.noticeMarkSize}
                  />
                </Suspense>
              </CelebrationBoundary>
            )}
          </View>
        </View>
      </Hidden>
      {timer ? (
        <Text
          accessibilityRole="timer"
          translate={false}
          className="font-jakarta-extrabold text-tally-count text-ink-primary"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {timer}
        </Text>
      ) : null}
      <Text
        accessibilityRole="header"
        className="text-center text-ink-primary type-screen-title"
      >
        {title}
      </Text>
      {sub ? (
        <Text className="text-center text-ink-secondary type-body-owner">
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

/** A round pushpin pressing a note or photo to the wall. Decorative. */
export function Pushpin({
  tone = 'amber',
}: {
  tone?: 'amber' | 'rust' | 'red';
}) {
  const fill =
    tone === 'rust'
      ? 'border-action-ownerPressed bg-action-owner'
      : tone === 'red'
        ? 'border-danger-ink bg-danger-fill'
        : 'border-booking-scheduled bg-accent-amber';
  return (
    <Hidden className="absolute -top-3 z-10 self-center">
      <View className={`h-6 w-6 rounded-pill border-focus ${fill}`} />
    </Hidden>
  );
}

// --- The shelf behind the counter: where held boxes sit, and places waiting for the rest ---

/** A box dropping onto the plank once, the moment it was received. Still under reduced motion. */
function Drop({ children }: { children: ReactNode }) {
  const reduced = useReduceMotion();
  const t = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    t.value = withDelay(
      theme.motion.navigation,
      withTiming(1, {
        duration: theme.motion.navigation * 2,
        easing: Easing.out(Easing.back(2)),
      }),
    );
  }, [reduced, t]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 2),
    transform: [{ translateY: (1 - t.value) * -theme.space[12] }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const SLOT = theme.space[16] - theme.space[1];
/** "11:30": a claim time on a shelf tag, the day and AM/PM left to the page around it. */
const tagTime = (iso: string) =>
  new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
  })
    .formatToParts(new Date(iso))
    .filter((p) => p.type !== 'dayPeriod')
    .map((p) => p.value)
    .join('')
    .trim();

/**
 * The shelf behind the counter: held boxes on the plank, dashed places (with a truck) for boxes
 * still coming, and a green "Claimed" tag where a box has been handed over. `drop` is the parcel
 * just received: its box falls onto the plank once.
 */
export function ShelfStrip({
  booking: b,
  drop,
}: {
  booking: OwnerBooking;
  drop?: number;
}) {
  const list = parcelsOf(b);
  if (!list.length) return null;
  const here = list.filter((p) => p.status === 'received').length;
  const gone = list.filter((p) => p.status === 'claimed').length;
  const total = list.length;
  const count =
    gone === 0
      ? copy('{{here}} of {{total}} at your store', { here, total })
      : here > 0
        ? copy('{{here}} of {{total}} still here', { here, total })
        : copy('{{gone}} of {{total}} claimed', { gone, total });
  return (
    <View
      accessible
      accessibilityLabel={copy('Your shelf: {{count}}', { count })}
      className="gap-3 rounded-panel border-frame border-decor-corkboard-frame bg-decor-corkboard-surface px-4 pb-3 pt-4"
    >
      <View className="flex-row flex-wrap items-baseline justify-between gap-2">
        <Text className="font-jakarta-extrabold text-section-title text-ink-primary">
          Your shelf
        </Text>
        <Text
          translate={false}
          className="font-jakarta-semibold text-decor-onCoin type-caption"
        >
          {count}
        </Text>
      </View>
      <Hidden>
        <View className="flex-row flex-wrap items-end justify-center gap-4 px-2 pt-2">
          {list.map((p) => {
            const held = p.status === 'received';
            const box = (
              <ParcelBox
                n={p.position}
                state={held ? 'held' : 'blank'}
                size={SLOT}
              />
            );
            return (
              <View key={p.id} className="w-16 items-center">
                {p.status === 'claimed' ? (
                  <View
                    className="items-center justify-end pb-2"
                    style={{ width: SLOT, height: SLOT }}
                  >
                    <View className="items-center rounded-control bg-success-foreground px-2 py-1">
                      <Check
                        size={theme.icon.small - 4}
                        color={color.text.onAction}
                        weight="bold"
                      />
                      <Text
                        translate={false}
                        className="font-jakarta-extrabold text-ink-action type-metadata"
                      >
                        {p.claimed_at ? tagTime(p.claimed_at) : 'Claimed'}
                      </Text>
                    </View>
                  </View>
                ) : held && p.id === drop ? (
                  <Drop>{box}</Drop>
                ) : (
                  box
                )}
                {p.status === 'pending' ? (
                  <View className="absolute -right-1 top-0 h-6 w-6 items-center justify-center rounded-pill bg-surface">
                    <Truck
                      size={theme.icon.small}
                      color={color.text.secondary}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        <View className="h-2 rounded-control bg-decor-kraft-edge" />
        <View className="flex-row flex-wrap justify-center gap-4 px-2 pt-1">
          {list.map((p) => (
            <Text
              key={p.id}
              numberOfLines={1}
              className="w-16 text-center font-jakarta-bold text-decor-onCoin type-metadata"
            >
              {(p.courier_name || '').split(' ')[0] || '–'}
            </Text>
          ))}
        </View>
      </Hidden>
    </View>
  );
}
// --- Confirmed in ink, still due in rust: never green ---

export function SplitBar({
  confirmed,
  due,
  rows,
}: {
  confirmed: number;
  due: number;
  rows: { label: string; value: string; swatch: 'ink' | 'due' | 'total' }[];
}) {
  const SW = {
    ink: 'bg-ink-primary',
    due: 'bg-ink-owner',
    total: 'border border-border-add-edge bg-sand-well',
  } as const;
  return (
    <View className="gap-3">
      <Hidden>
        <View className="h-3 flex-row gap-1 overflow-hidden rounded-pill bg-sand-well">
          {confirmed > 0 ? (
            <View className="bg-ink-primary" style={{ flex: confirmed }} />
          ) : null}
          {due > 0 ? (
            <View className="bg-ink-owner" style={{ flex: due }} />
          ) : null}
        </View>
      </Hidden>
      {rows.map((r) => (
        <View key={r.label} className="flex-row items-center gap-2">
          <Hidden>
            <View className={`h-3 w-3 rounded-control ${SW[r.swatch]}`} />
          </Hidden>
          <Text className="min-w-0 flex-1 text-ink-primary type-caption">
            {r.label}
          </Text>
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-caption"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
