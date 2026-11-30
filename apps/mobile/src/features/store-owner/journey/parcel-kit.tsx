import { router } from 'expo-router';
import {
  Camera,
  CaretRight,
  Coins,
  HandArrowUp,
  Hash,
  Lock,
  Receipt,
  Truck,
  WarningCircle,
  type IconProps,
} from 'phosphor-react-native';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Image, Pressable, View, type ImageSourcePropType } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { PhotoViewer } from '@/components/ui/photo-viewer';
import { Text } from '@/components/ui/app-text';
import {
  BottleCap,
  Hidden,
  HungCard,
  ParcelBox,
  Stamp,
} from '@/features/booking/booking-line';
import {
  dateRangeLabel,
  peso,
  sizeNames,
  type BookingType,
} from '@/features/booking/draft';
import { parcelCategory } from '@/features/booking/parcel-category';
import { copy } from '@/i18n/copy';
import { Bunting } from '@/features/welcome/duo-awning';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';
import { useLargeText } from '../booking-flow/flow-ui';
import {
  codFact,
  firstNameOf,
  fundedBy,
  ShopperNote,
} from '../parcels/parcel-ui';
import { owesCourier, parcelPath, receivePath } from '../parcels/parcels';
import type { OwnerBooking, OwnerParcel } from '../scan/scan-api';
import {
  clock,
  Pill,
  shopperName,
  statusPill,
  type PillKind,
} from '../scan/scan-ui';
import { bookingMeta, Pushpin } from './journey-kit';

/**
 * The parcel side of the owner journey (owner-journey.html sections 7–11): a parcel as its own box
 * with the courier's waybill, the pinned photo, the claim ticket the shopper showed, and the
 * hand-over disc. Each piece draws the server values it is given and decides nothing.
 */

const color = theme.color;
const hold = theme.booking.color.scheduled;
const settle = () =>
  Easing.bezier(
    ...(theme.motion.collapse.bezier as [number, number, number, number]),
  );

// --- Pins, the barcode, small facts ---

const BARS = 46;

/** A courier barcode drawn from the tracking number's characters: decorative, never scannable. */
export function Barcode({ code }: { code: string }) {
  const chars = [...code].map((c) => c.charCodeAt(0));
  return (
    <Hidden
      className="h-8 flex-row overflow-hidden"
      style={{ maxWidth: '62%' }}
    >
      {Array.from({ length: BARS }, (_, k) => (
        <View
          key={k}
          className={k % 2 ? '' : 'bg-ink-primary'}
          style={{
            width:
              (1 + ((chars[k % chars.length]! * (k + 3)) % 3)) *
              theme.border.hairline *
              1.5,
          }}
        />
      ))}
    </Hidden>
  );
}

/** Three facts side by side on white cards; stacked at Large text. */
export function FactsRow({
  cells,
}: {
  cells: { label: string; value: string; ok?: boolean }[];
}) {
  const large = useLargeText();
  return (
    <View className={large ? 'gap-2' : 'flex-row gap-2'}>
      {cells.map((c) => (
        <View
          key={c.label}
          accessible
          accessibilityLabel={`${c.label}: ${c.value}`}
          className="min-w-0 flex-1 items-center justify-center gap-1 rounded-card border border-border bg-surface p-2"
        >
          <Text className="text-center text-ink-secondary type-metadata">
            {c.label}
          </Text>
          <Text
            translate={false}
            className={`text-center font-jakarta-extrabold text-body-owner ${c.ok ? 'text-success-foreground' : 'text-ink-primary'}`}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {c.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

// --- The parcel as its own box: a kraft face when held, a dashed space while coming ---

type Cell = { label: string; value: string };

function Waybill({
  booking: b,
  parcel: p,
  held,
}: {
  booking: OwnerBooking;
  parcel: OwnerParcel;
  held: boolean;
}) {
  const large = useLargeText();
  const cod = !!p.is_cod && !!p.cod_amount && Number(p.cod_amount) > 0;
  // Older parcels have no category: the cell is left out rather than drawn empty.
  const top: Cell[] = [
    { label: 'Size', value: sizeNames[p.size_category] ?? 'Not given' },
  ];
  if (p.content_category)
    top.push({
      label: 'Category',
      value: parcelCategory(p.content_category).label,
    });
  const rows: Cell[][] = large ? top.map((c) => [c]) : [top];
  rows.push([{ label: 'COD', value: codFact(p) }]);
  if (b.booking_type === 'pre_scheduled' && p.expected_from)
    rows.push([
      {
        label: 'Courier window',
        value: dateRangeLabel(p.expected_from, p.expected_until),
      },
    ]);
  return (
    <View
      className="overflow-hidden rounded-card bg-surface"
      style={{
        boxShadow: held ? theme.shadow.pinnedNote : undefined,
        borderWidth: held ? 0 : theme.border.hairline,
        borderColor: color.border.hairline,
        transform: [{ rotate: '-0.4deg' }],
      }}
    >
      <View className="flex-row items-center gap-2 bg-ink-primary px-3 py-2">
        <Truck size={theme.icon.medium} color={color.text.onAction} />
        <Text
          translate={false}
          className="min-w-0 flex-1 font-jakarta-extrabold text-card-title text-ink-action"
        >
          {p.courier_name || 'Courier not given'}
        </Text>
        <Text className="font-jakarta-bold text-ink-action type-metadata">
          {held ? 'Received' : 'Expected'}
        </Text>
      </View>
      <View className="gap-1 px-3 pb-2 pt-3">
        {p.tracking_number ? (
          <>
            <Barcode code={p.tracking_number} />
            <Text
              translate={false}
              selectable
              className="font-jakarta-extrabold text-verification-code text-ink-primary"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {p.tracking_number}
            </Text>
          </>
        ) : (
          <View className="min-h-10 flex-row items-center gap-2">
            <Hash size={theme.icon.small} color={color.text.secondary} />
            <Text className="font-jakarta-semibold text-ink-secondary type-caption">
              No tracking number
            </Text>
          </View>
        )}
        {cod ? (
          <Hidden className="absolute right-3 top-3">
            <View
              className="items-center rounded-control border-focus border-booking-scheduled bg-warning-surface px-2 py-1"
              style={{ transform: [{ rotate: '8deg' }] }}
            >
              <Text className="font-jakarta-extrabold text-booking-scheduled type-metadata">
                COD
              </Text>
              <Text
                translate={false}
                className="font-jakarta-extrabold text-booking-scheduled type-metadata"
              >
                {peso(p.cod_amount ?? '0')}
              </Text>
            </View>
          </Hidden>
        ) : null}
      </View>
      {rows.map((row) => (
        <View
          key={row.map((c) => c.label).join()}
          className="flex-row border-t-focus border-ink-primary"
        >
          {row.map((c, i) => (
            <View
              key={c.label}
              className={`min-w-0 flex-1 px-3 py-2 ${i > 0 ? 'border-l-focus border-ink-primary' : ''}`}
            >
              <Text className="text-ink-secondary type-metadata">
                {c.label}
              </Text>
              <Text
                translate={false}
                className="font-jakarta-bold text-caption text-ink-primary"
              >
                {c.value}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * One parcel of a booking. At the store it is a kraft box sealed with rust tape and stamped
 * Received; still coming, it is a dashed space. Either way the courier's waybill is stuck on and the
 * shopper's note is taped below it. `foot` adds the parcel's own next step.
 */
export function ParcelContainer({
  booking: b,
  parcel: p,
  foot = false,
}: {
  booking: OwnerBooking;
  parcel: OwnerParcel;
  foot?: boolean;
}) {
  const name = firstNameOf(b);
  const total = b.parcels?.length ?? 1;
  const held = p.status === 'received';
  const pending = p.status === 'pending';
  const step = !foot
    ? null
    : pending
      ? {
          label: copy('Receive parcel {{n}}', { n: p.position }),
          icon: Camera,
          go: () => router.push(receivePath(b.id, p.id)),
        }
      : held
        ? {
            label: copy('View parcel {{n}} receipt', { n: p.position }),
            icon: Receipt,
            go: () => router.push(parcelPath(b.id, p.id)),
          }
        : null;
  return (
    <View
      accessibilityLabel={copy('Parcel {{n}} of {{total}}', {
        n: p.position,
        total,
      })}
      className={`gap-3 rounded-panel px-4 pt-4 ${step ? '' : 'pb-4'} ${held ? 'border-focus border-decor-kraft-edge bg-decor-kraft-top' : 'border-focus border-dashed border-border-add-edge bg-canvas'}`}
    >
      {held ? (
        <Hidden
          className="absolute top-0 h-8 w-12 rounded-b-control bg-action-owner"
          style={{ left: '40%' }}
        />
      ) : null}
      <View className="min-h-8 flex-row flex-wrap items-center justify-between gap-2">
        <Text
          className={`font-jakarta-extrabold uppercase tracking-wider type-metadata ${held ? 'text-decor-onCoin' : 'text-ink-secondary'}`}
        >
          {copy('Parcel {{n}} of {{total}}', { n: p.position, total })}
        </Text>
        <Pill kind={statusPill(p)} />
      </View>
      <Waybill booking={b} parcel={p} held={held} />
      <ShopperNote
        well
        label="Parcel note"
        booking={b}
        text={p.description}
        appliesTo={copy('Parcel {{n}}, {{courier}} {{tracking}}', {
          n: p.position,
          courier: p.courier_name || '',
          tracking: p.tracking_number || '',
        }).trim()}
        emptyText={copy('No parcel note from {{name}}', { name })}
      />
      {owesCourier(p) ? (
        <View className="flex-row gap-2 rounded-card bg-warning-surface px-3 py-2">
          <Coins size={theme.icon.medium} color={hold} />
          <View className="min-w-0 flex-1">
            <Text
              translate={false}
              className="font-jakarta-semibold text-ink-primary type-caption"
            >
              {copy('Have {{amount}} ready for the courier', {
                amount: peso(p.cod_amount ?? '0'),
              })}
            </Text>
            <Text
              translate={false}
              className="text-ink-secondary type-metadata"
            >
              {copy('Funded by {{who}}.', { who: fundedBy(p, name) })}
            </Text>
          </View>
        </View>
      ) : null}
      {pending && p.latest_issue ? (
        <View className="flex-row items-center gap-2">
          <WarningCircle size={theme.icon.small} color={hold} />
          <Text
            translate={false}
            className="min-w-0 flex-1 font-jakarta-semibold text-caption text-booking-scheduled"
          >
            {copy('Delivery issue reported {{time}}', {
              time: clock(p.latest_issue.created_at),
            })}
          </Text>
        </View>
      ) : null}
      {held && p.received_at ? (
        <View
          accessible
          accessibilityLabel={copy('At your store since {{time}}', {
            time: clock(p.received_at),
          })}
          className="items-end"
        >
          <Hidden>
            <Stamp
              small
              tone="act"
              label={copy('Received {{time}}', { time: clock(p.received_at) })}
            />
          </Hidden>
        </View>
      ) : null}
      {step ? (
        <Pressable
          accessibilityRole="button"
          onPress={step.go}
          className={`-mx-4 min-h-prominent flex-row items-center gap-3 rounded-b-panel border-t-focus border-dashed px-4 active:bg-pressed-row ${pending ? 'border-border-add-edge bg-tint-owner' : 'border-decor-kraft-edge'}`}
        >
          <step.icon
            size={theme.icon.medium}
            color={pending ? color.text.ownerAccent : color.text.primary}
          />
          <Text
            className={`min-w-0 flex-1 font-jakarta-extrabold text-body-owner ${pending ? 'text-ink-owner' : 'text-ink-primary'}`}
          >
            {step.label}
          </Text>
          <CaretRight
            size={theme.icon.medium}
            color={pending ? color.text.ownerAccent : color.text.primary}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

// --- The pinned photo: the receipt, or the empty frame waiting for one ---

export function Polaroid({
  source,
  caption,
  empty,
  dim = false,
  locked = false,
  wide = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
}: {
  source?: ImageSourcePropType;
  caption?: string;
  /** The empty dashed frame: a glyph, a bold line and what to photograph. */
  empty?: { title: string; sub?: string; icon?: ComponentType<IconProps> };
  /** The current photo while a new one is being taken. */
  dim?: boolean;
  /** Not yet: the step before it comes first. */
  locked?: boolean;
  wide?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const Icon = locked ? Lock : (empty?.icon ?? Camera);
  const shot = empty ? (
    <View
      className="items-center justify-center gap-1 rounded-control border-focus border-dashed border-border-add-edge bg-canvas px-4"
      style={{ height: theme.layout.mapHeaderCompact }}
    >
      <Icon
        size={theme.icon.large}
        color={locked ? color.text.secondary : color.text.ownerAccent}
      />
      <Text
        className={`text-center font-jakarta-bold type-caption ${locked ? 'text-ink-primary' : 'text-ink-owner'}`}
      >
        {empty.title}
      </Text>
      {empty.sub ? (
        <Text className="text-center text-ink-secondary type-metadata">
          {empty.sub}
        </Text>
      ) : null}
    </View>
  ) : (
    <View
      className="overflow-hidden rounded-control bg-photo-well"
      style={{ height: theme.layout.mapHeaderCompact }}
    >
      {source ? (
        <Image
          source={source}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          // The photo carries its own name unless the whole frame is a button.
          accessibilityLabel={onPress ? undefined : accessibilityLabel}
          style={{
            width: '100%',
            height: theme.layout.mapHeaderCompact,
            opacity: dim ? 0.35 : 1,
          }}
        />
      ) : null}
      {dim ? (
        <View className="absolute inset-x-0 bottom-0 flex-row items-center gap-2 bg-warning-surface px-3 py-2">
          <Camera size={theme.icon.small} color={hold} />
          <Text className="font-jakarta-bold text-ink-primary type-metadata">
            Replacing this photo
          </Text>
        </View>
      ) : null}
    </View>
  );
  const frame = (
    <View
      className={`gap-3 rounded-control bg-surface p-3 pb-4 ${locked ? 'opacity-60' : ''}`}
      style={{
        width: wide ? '100%' : theme.layout.stallWidth,
        boxShadow: theme.shadow.pinnedNote,
        transform: [{ rotate: wide ? '-1deg' : '1.5deg' }],
      }}
    >
      <Pushpin tone="rust" />
      {shot}
      {caption ? (
        <Text
          translate={false}
          className="text-center font-jakarta-semibold text-ink-primary type-caption"
        >
          {caption}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View className={`mt-3 self-center ${wide ? 'w-full px-4' : ''}`}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onPress}
          className="active:opacity-80"
        >
          {frame}
        </Pressable>
      ) : (
        <View
          accessible={!source && !!accessibilityLabel}
          accessibilityLabel={source ? undefined : accessibilityLabel}
        >
          {frame}
        </View>
      )}
    </View>
  );
}

// --- The claim ticket the shopper showed, punched by the scan ---

export function TicketRow({
  parcel: p,
  total,
  current = false,
  pill,
}: {
  parcel: OwnerParcel;
  total: number;
  current?: boolean;
  pill: PillKind;
}) {
  return (
    <View
      className={`flex-row items-center gap-3 border-t border-border py-3 ${current ? '-mx-4 bg-canvas px-4' : ''}`}
    >
      <Hidden>
        <ParcelBox
          n={p.position}
          state={pill === 'claimed' ? 'filled' : 'held'}
        />
      </Hidden>
      <View className="min-w-0 flex-1 gap-1">
        <Text translate={false} className="text-ink-secondary type-caption">
          {copy('Parcel {{n}} of {{total}} · {{courier}}', {
            n: p.position,
            total,
            courier: p.courier_name || 'Courier not given',
          })}
        </Text>
        <Text
          translate={false}
          selectable
          className={`font-jakarta-extrabold text-ink-primary ${current ? 'text-display' : 'text-auth-title'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {p.tracking_number || 'No tracking number'}
        </Text>
        <Pill kind={pill} />
      </View>
    </View>
  );
}

/** The shopper's pickup ticket on its string: who, the rows it covers, a stamp, an optional foot. */
export function ClaimTicket({
  booking: b,
  stamp,
  foot,
  children,
}: {
  booking: OwnerBooking;
  stamp?: { label: string; tone: 'hold' | 'ok' };
  foot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View
      accessibilityLabel={copy('Pickup for {{name}}', { name: shopperName(b) })}
    >
      <HungCard className="items-stretch">
        <View className="flex-row items-center gap-3 pb-2 pr-20">
          <Hidden>
            <BottleCap type={b.booking_type as BookingType} label={false} />
          </Hidden>
          <View className="min-w-0 flex-1">
            <Text
              translate={false}
              className="font-jakarta-extrabold text-ink-primary type-auth-title"
            >
              {shopperName(b)}
            </Text>
            <Text translate={false} className="text-ink-secondary type-caption">
              {bookingMeta(b)}
            </Text>
          </View>
        </View>
        {stamp ? (
          <Hidden className="absolute right-4 top-6">
            <Stamp label={stamp.label} tone={stamp.tone} />
          </Hidden>
        ) : null}
        {children}
        {foot ? (
          <View className="-mx-4 border-t-focus border-dashed border-border px-4 pt-3">
            {foot}
          </View>
        ) : null}
      </HungCard>
    </View>
  );
}

/** The receipt photo pinned large, so the parcel can be matched at the counter; a tap opens it whole. */
export function ReceiptShot({
  source,
  caption,
  alt,
}: {
  source: ImageSourcePropType;
  caption: string;
  alt: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Polaroid
        wide
        source={source}
        caption={caption}
        accessibilityLabel={copy('{{alt}}. Open it full screen.', { alt })}
        onPress={() => setOpen(true)}
      />
      <PhotoViewer
        source={source}
        alt={alt}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/** "Receipt photo saved 28 Sep · 9:14 AM" with the photo's thumb, under a ticket. */
export function ThumbRow({
  source,
  text,
}: {
  source?: ImageSourcePropType;
  text: string;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-11 w-11 overflow-hidden rounded-control bg-photo-well">
        {source ? (
          <Image
            source={source}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
            style={{ width: '100%', height: '100%' }}
          />
        ) : null}
      </View>
      <Text
        translate={false}
        className="min-w-0 flex-1 text-ink-secondary type-caption"
      >
        {text}
      </Text>
    </View>
  );
}

// --- The handover: a green disc, the box settling onto it, and n of N claimed ---

const RING = theme.layout.successRingSize;
const DISC = theme.space[16] + theme.space[8];

export function SegmentRing({ done, total }: { done: number; total: number }) {
  const stroke = theme.space[1] + 2;
  const r = RING / 2 - stroke / 2;
  const c = 2 * Math.PI * r;
  const seg = c / total;
  const gap = theme.space[3] + 2;
  return (
    <Svg
      width={RING}
      height={RING}
      style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
    >
      {Array.from({ length: total }, (_, i) => (
        <Circle
          key={i}
          cx={RING / 2}
          cy={RING / 2}
          r={r}
          fill="none"
          stroke={
            i < done
              ? color.status.success.foreground
              : color.border.progressIdle
          }
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${seg - gap} ${c - seg + gap}`}
          strokeDashoffset={-i * seg - gap / 2}
        />
      ))}
    </Svg>
  );
}

export function HandOver({
  done = 1,
  total = 1,
}: {
  done?: number;
  total?: number;
}) {
  const reduced = useReduceMotion();
  const t = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    t.value = withDelay(
      theme.motion.state,
      withTiming(1, {
        duration: theme.motion.navigation * 3,
        easing: settle(),
      }),
    );
  }, [reduced, t]);
  const box = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [
      { translateY: (1 - t.value) * -theme.space[6] },
      { rotate: `${(1 - t.value) * -8}deg` },
    ],
  }));
  return (
    <Hidden className="items-center">
      <View
        className="items-center justify-center rounded-pill bg-success-surface"
        style={{ width: RING, height: RING }}
      >
        {total > 1 ? <SegmentRing done={done} total={total} /> : null}
        <View
          className="items-center justify-center rounded-pill bg-success-foreground pt-3"
          style={{ width: DISC, height: DISC }}
        >
          <HandArrowUp
            size={theme.space[12]}
            color={color.text.onAction}
            weight="fill"
          />
        </View>
        <Animated.View
          style={[{ position: 'absolute', top: theme.space[1] }, box]}
        >
          <ParcelBox n="" state="held" />
        </Animated.View>
      </View>
    </Hidden>
  );
}

/**
 * The one celebration on the owner's side: banderitas over the hand-over disc. The full run (with
 * teal) when the booking is done, a short run for one parcel of several.
 */
export function FestiveHero({
  full,
  done,
  total,
  title,
  body,
}: {
  full: boolean;
  done: number;
  total: number;
  title: string;
  body: string;
}) {
  return (
    <View
      className="items-center gap-2"
      style={{
        paddingTop: full
          ? theme.layout.logoMarkLarge - theme.space[4]
          : theme.space[16],
      }}
    >
      {full ? (
        <View className="absolute inset-x-0 top-0">
          <Bunting />
        </View>
      ) : (
        <Bunting compact />
      )}
      <HandOver done={done} total={total} />
      <Text
        accessibilityRole="header"
        className="text-center text-ink-primary type-display"
      >
        {title}
      </Text>
      <Text
        translate={false}
        className="text-center text-ink-secondary type-body-owner"
      >
        {body}
      </Text>
    </View>
  );
}

// --- A slip pinned to the wall: one parcel's mini row, for a page about that parcel ---

export function PinnedParcel({
  booking: b,
  parcel: p,
}: {
  booking: OwnerBooking;
  parcel: OwnerParcel;
}) {
  return (
    <View
      className="mt-3 flex-row items-center gap-3 rounded-card bg-surface px-4 pb-4 pt-6"
      style={{
        boxShadow: theme.shadow.pinnedNote,
        transform: [{ rotate: '-0.5deg' }],
      }}
    >
      <Pushpin tone="red" />
      <Hidden>
        <ParcelBox n={p.position} state="blank" />
      </Hidden>
      <View className="min-w-0 flex-1">
        <Text
          translate={false}
          className="font-jakarta-extrabold text-card-title text-ink-primary"
        >
          {copy('Parcel {{n}} · {{courier}}', {
            n: p.position,
            courier: p.courier_name || 'Courier not given',
          })}
        </Text>
        <Text translate={false} className="text-ink-secondary type-caption">
          {copy('{{tracking}} · {{name}}', {
            tracking: p.tracking_number || 'No tracking number',
            name: shopperName(b),
          })}
        </Text>
      </View>
      <Pill kind={statusPill(p)} />
    </View>
  );
}
