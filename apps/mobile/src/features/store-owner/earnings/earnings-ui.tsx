import type { ComponentType, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import {
  CaretLeft,
  CaretRight,
  Coins,
  Money,
  Package,
  Receipt,
  Star,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { peso } from '@/features/booking/draft';
import { TYPE_COLOR, TYPE_ICON } from '@/features/booking/booking-line';
import { bookingLabels } from '@/features/booking/booking-setup';
import { WalletMark } from '@/features/booking/booking-ui';
import type { BookingType } from '@/features/booking/draft';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { dayMonth, weekdayLetter, type Transaction } from './earnings-api';

const c = theme.color;
const coinFill = c.accent.peach;
const coinEdge = theme.booking.color.scheduled;
const mintFill = theme.map.color.mint;
const mintEdge = theme.map.color.teal;

/** "₱91" for a door sign or a sticker: whole pesos, with centavos only when there are some. */
export const roundPeso = (amount: number) =>
  `₱${Math.round(amount).toLocaleString('en-PH')}`;

/** A section's heading, with an optional link on its right ("See all"). */
export function SectionHead({
  title,
  action,
}: {
  title: string;
  action?: { label: string; onPress: () => void; testID?: string };
}) {
  return (
    <View className="mt-2 min-h-8 flex-row items-center justify-between gap-2">
      <Text
        accessibilityRole="header"
        className="min-w-0 flex-1 font-jakarta-extrabold text-ink-primary type-card-title"
      >
        {title}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="link"
          onPress={action.onPress}
          testID={action.testID}
          className="min-h-target flex-row items-center gap-1 active:opacity-80"
        >
          <Text className="font-jakarta-bold text-ink-owner type-label">
            {action.label}
          </Text>
          <CaretRight size={theme.icon.small} color={c.text.ownerAccent} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Day / Week / Month / Custom: the window the page reads. */
export function PeriodTabs({
  value,
  onChange,
}: {
  value: 'day' | 'week' | 'month' | 'custom';
  onChange: (period: 'day' | 'week' | 'month' | 'custom') => void;
}) {
  const tabs = [
    ['day', copy('Day')],
    ['week', copy('Week')],
    ['month', copy('Month')],
    ['custom', copy('Custom')],
  ] as const;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={copy('Choose period')}
      className="flex-row gap-1 rounded-panel bg-sand-well p-1"
    >
      {tabs.map(([key, label]) => {
        const on = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(key)}
            testID={`period-${key}`}
            className={`min-h-target min-w-0 flex-1 items-center justify-center rounded-control ${on ? 'bg-surface' : 'active:opacity-80'}`}
            style={on ? { boxShadow: theme.shadow.bottomNav } : undefined}
          >
            <Text
              className={`font-jakarta-bold type-label ${on ? 'text-ink-primary' : 'text-ink-secondary'}`}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A coin swatch for the legend: gold for service fees, mint for COD conversion. */
function Swatch({ mint = false }: { mint?: boolean }) {
  return (
    <Svg
      width={theme.space[6] + 2}
      height={theme.space[4] + 2}
      viewBox="0 0 26 18"
    >
      <Ellipse
        cx={13}
        cy={9}
        rx={11}
        ry={6}
        fill={mint ? mintFill : coinFill}
        stroke={mint ? mintEdge : coinEdge}
        strokeWidth={1.5}
      />
    </Svg>
  );
}

/** How many coins a figure stacks to: the larger of now and before fills `FULL` slots. */
const FULL = 24;
const STEP = 6.4;
const BOTTOM = 238;

/**
 * The bamboo alkansya: service-fee coins at the bottom, conversion coins on top, and a dashed
 * notch at the level the previous period reached. Its label spells every figure out.
 */
export function AlkansyaArt({
  service,
  conversion,
  previous,
  label,
  width = theme.space[16] * 2 - theme.space[2],
}: {
  service: number;
  conversion: number;
  previous: number;
  label: string;
  width?: number;
}) {
  const total = service + conversion;
  const top = Math.max(total, previous, 0.01);
  const coins = total > 0 ? Math.max(1, Math.round((total / top) * FULL)) : 0;
  const gold =
    total > 0 ? Math.min(coins, Math.round((service / total) * coins)) : 0;
  const notch = previous > 0 ? BOTTOM - (previous / top) * FULL * STEP : null;
  return (
    <Svg
      width={width}
      height={(width * 268) / 124}
      viewBox="0 0 124 268"
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <Defs>
        <ClipPath id="alkansya-window">
          <Rect x={35} y={58} width={50} height={188} rx={14} />
        </ClipPath>
      </Defs>
      <Ellipse
        cx={60}
        cy={258}
        rx={44}
        ry={6}
        fill={c.overlay.shadow}
        opacity={0.1}
      />
      <Path
        d="M70 30c10-14 26-18 38-14-8 10-22 16-38 14z"
        fill={c.action.shopper}
      />
      <Path d="M66 32c-2-14 6-26 16-30 2 12-4 24-16 30z" fill={mintEdge} />
      <Rect
        x={22}
        y={28}
        width={76}
        height={228}
        rx={20}
        fill={c.decor.kraft.top}
        stroke={c.decor.kraft.edge}
        strokeWidth={2}
      />
      <Rect
        x={22}
        y={28}
        width={16}
        height={228}
        rx={8}
        fill={c.decor.kraft.left}
        opacity={0.85}
      />
      <Rect
        x={20}
        y={104}
        width={80}
        height={9}
        rx={4.5}
        fill={c.decor.kraft.right}
        stroke={c.decor.kraft.edge}
        strokeWidth={1.5}
      />
      <Rect
        x={20}
        y={182}
        width={80}
        height={9}
        rx={4.5}
        fill={c.decor.kraft.right}
        stroke={c.decor.kraft.edge}
        strokeWidth={1.5}
      />
      <Rect
        x={35}
        y={58}
        width={50}
        height={188}
        rx={14}
        fill={c.surface.default}
        stroke={c.decor.kraft.edge}
        strokeWidth={2}
      />
      <G clipPath="url(#alkansya-window)">
        {Array.from({ length: coins }, (_, i) => (
          <Ellipse
            key={i}
            cx={60}
            cy={BOTTOM - i * STEP}
            rx={23}
            ry={5.6}
            fill={i < gold ? coinFill : mintFill}
            stroke={i < gold ? coinEdge : mintEdge}
            strokeWidth={1.5}
          />
        ))}
      </G>
      <Rect
        x={76}
        y={64}
        width={4}
        height={160}
        rx={2}
        fill={c.surface.default}
        opacity={0.8}
      />
      <Rect
        x={18}
        y={20}
        width={84}
        height={16}
        rx={8}
        fill={c.decor.kraft.left}
        stroke={c.decor.kraft.edge}
        strokeWidth={2}
      />
      <Rect
        x={46}
        y={24}
        width={28}
        height={6}
        rx={3}
        fill={c.text.onOwnerTint}
      />
      <Ellipse
        cx={60}
        cy={8}
        rx={3.2}
        ry={8}
        fill={coinFill}
        stroke={coinEdge}
        strokeWidth={1.5}
      />
      {notch !== null ? (
        <>
          <Path
            d={`M24 ${notch}H104`}
            stroke={c.text.primary}
            strokeWidth={2}
            strokeDasharray="4 3"
          />
          <Path d={`M104 ${notch - 6}l10 6-10 6z`} fill={c.text.primary} />
        </>
      ) : null}
    </Svg>
  );
}

/** The alkansya and, beside it, what it holds: the total tag and the two parts with their shares. */
export function Alkansya({
  service,
  conversion,
  total,
  previous,
  previousName,
  label,
  note,
}: {
  service: string;
  conversion: string;
  total: string;
  previous: string | undefined;
  /** "Last week", "Yesterday", "12-15 Sep". */
  previousName: string;
  label: string;
  /** The empty jar's line, in place of the legend's parts. */
  note?: string;
}) {
  const sum = Number(total);
  const share = (part: string) =>
    sum > 0 ? `${Math.round((Number(part) / sum) * 100)}%` : '0%';
  return (
    <View
      testID="alkansya"
      className="flex-row items-end gap-3 rounded-sheet border border-border-sand-edge bg-panel-owner pb-4 pl-1 pr-3 pt-2"
    >
      <AlkansyaArt
        service={Number(service)}
        conversion={Number(conversion)}
        previous={Number(previous ?? 0)}
        label={label}
      />
      <View className="min-w-0 flex-1 gap-3 pb-1">
        <View
          className="self-start rounded-card border border-border-sand-edge bg-surface py-3 pl-5 pr-3"
          style={{
            boxShadow: theme.shadow.hangingTag,
            transform: [{ rotate: '-2deg' }],
          }}
        >
          <View className="absolute left-2 top-1/2 -mt-1 h-2 w-2 rounded-pill border-2 border-accent-peach bg-canvas" />
          <Text className="font-jakarta-bold text-ink-secondary type-metadata">
            {copy('In your alkansya')}
          </Text>
          <Text
            translate={false}
            className={`font-jakarta-extrabold text-auth-title ${sum > 0 ? 'text-ink-primary' : 'text-ink-secondary'}`}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(total)}
          </Text>
        </View>
        {note ? (
          <Text className="text-ink-secondary type-caption">{note}</Text>
        ) : (
          <>
            <LegendRow
              swatch={<Swatch />}
              amount={peso(service)}
              name={copy('Service fees')}
              share={share(service)}
            />
            <LegendRow
              swatch={<Swatch mint />}
              amount={peso(conversion)}
              name={copy('COD conversion')}
              share={share(conversion)}
            />
          </>
        )}
        {previous !== undefined ? (
          <LegendRow
            swatch={
              <View
                className="self-center border-t-2 border-dashed border-ink-primary"
                style={{ width: theme.space[5] + 2 }}
              />
            }
            amount={peso(previous)}
            name={previousName}
          />
        ) : null}
      </View>
    </View>
  );
}

function LegendRow({
  swatch,
  amount,
  name,
  share,
}: {
  swatch: ReactNode;
  amount: string;
  name: string;
  share?: string;
}) {
  return (
    <View className="flex-row items-center gap-2">
      <View style={{ width: theme.space[6] + 2 }} className="items-center">
        {swatch}
      </View>
      <View className="min-w-0 flex-1">
        <Text
          translate={false}
          className="font-jakarta-extrabold text-ink-primary type-tag-word"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {amount}
        </Text>
        <Text translate={false} className="text-ink-secondary type-metadata">
          {name}
        </Text>
      </View>
      {share ? (
        <Text className="rounded-control bg-tint-owner px-2 py-1 font-jakarta-extrabold text-ink-on-owner-tint type-metadata">
          {share}
        </Text>
      ) : null}
    </View>
  );
}

const STICKER = [
  ['bg-accent-peach', 'text-decor-onCoin', c.decor.onCoin, '-3deg'],
  ['bg-booking-mint', 'text-map-teal', mintEdge, '2deg'],
  ['bg-tint-owner', 'text-ink-on-owner-tint', c.text.onOwnerTint, '-1.5deg'],
] as const;

/** Three stickers: bookings, parcels handed over, and the average per parcel. */
export function Stickers({
  items,
}: {
  items: { icon: ComponentType<IconProps>; value: string; label: string }[];
}) {
  return (
    <View className="flex-row gap-2 px-1 py-1">
      {items.map((item, i) => {
        const [bg, ink, color, rotate] = STICKER[i % STICKER.length]!;
        const Icon = item.icon;
        return (
          <View
            key={item.label}
            accessible
            accessibilityLabel={`${item.value} ${item.label}`}
            className={`min-w-0 flex-1 gap-1 rounded-panel px-3 py-3 ${bg}`}
            style={{
              boxShadow: theme.shadow.hangingTag,
              transform: [{ rotate }],
            }}
          >
            <Icon size={theme.icon.medium} color={color} />
            <Text
              translate={false}
              className={`mt-1 font-jakarta-extrabold text-money-tabular ${ink}`}
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {item.value}
            </Text>
            <Text className={`font-jakarta-semibold type-metadata ${ink}`}>
              {item.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
export const STICKER_ICONS = {
  bookings: Receipt,
  parcels: Package,
  average: Coins,
};

/** "Still in your care": three tags pegged on a line, each opening where that work is. */
export function CareLine({
  tags,
}: {
  tags: { value: string; label: string; onPress: () => void; testID: string }[];
}) {
  return (
    <View className="pt-1">
      <View
        className="absolute -left-1 -right-1 top-2 bg-decor-string"
        style={{ height: theme.border.focus }}
      />
      <View className="flex-row gap-3">
        {tags.map((tag, i) => (
          <Pressable
            key={tag.testID}
            accessibilityRole="button"
            accessibilityLabel={`${tag.value} ${tag.label}`}
            onPress={tag.onPress}
            testID={tag.testID}
            className="min-w-0 flex-1 items-center active:opacity-80"
            style={{
              marginTop: i === 1 ? theme.space[2] : 0,
              transformOrigin: 'top',
              transform: [
                { rotate: ['-3deg', '2deg', '-1.5deg'][i] ?? '0deg' },
              ],
            }}
          >
            <View className="z-10 -mb-2 h-4 w-2 rounded-control border border-decor-kraft-edge bg-decor-kraft-top" />
            <View
              className="min-h-prominent w-full gap-1 rounded-b-card rounded-t-control bg-surface px-3 pb-3 pt-4"
              style={{ boxShadow: theme.shadow.hangingTag }}
            >
              <Text
                translate={false}
                className="font-jakarta-extrabold text-money-tabular text-ink-primary"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {tag.value}
              </Text>
              <Text className="text-ink-secondary type-metadata">
                {tag.label}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** A paper receipt: a dashed head, its lines, and a torn foot. */
export function Resibo({
  title,
  sub,
  children,
  testID,
}: {
  title: string;
  sub: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID} className="mb-3">
      <View
        className="rounded-t-control bg-surface px-4 pb-4 pt-4"
        style={{ boxShadow: theme.shadow.pinnedNote }}
      >
        <View className="flex-row items-center gap-3 border-b-2 border-dashed border-border-progress-idle pb-3">
          <View className="h-8 w-8 items-center justify-center rounded-pill bg-tint-owner">
            <Receipt size={theme.icon.small} color={c.text.ownerAccent} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="font-jakarta-extrabold text-ink-primary type-tag-word">
              {title}
            </Text>
            <Text
              translate={false}
              className="text-ink-secondary type-metadata"
            >
              {sub}
            </Text>
          </View>
        </View>
        {children}
      </View>
      <TornEdge />
    </View>
  );
}

function TornEdge() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="flex-row overflow-hidden"
      style={{ height: theme.space[2] }}
    >
      {Array.from({ length: 40 }, (_, i) => (
        <View
          key={i}
          className="bg-surface"
          style={{
            width: theme.space[4],
            height: theme.space[2],
            borderBottomLeftRadius: theme.space[2],
            borderBottomRightRadius: theme.space[2],
          }}
        />
      ))}
    </View>
  );
}

/** "3 small", "1 medium, 2 small": the booking's parcels by size. */
export function sizesOf(parcels: { size_category: string }[] | undefined) {
  const counts = new Map<string, number>();
  for (const p of parcels ?? [])
    counts.set(p.size_category, (counts.get(p.size_category) ?? 0) + 1);
  return [...counts].map(([size, n]) => `${n} ${size}`).join(', ');
}

const TYPE_TINT: Record<BookingType, string> = {
  on_demand: 'bg-booking-urgentTint',
  pre_scheduled: 'bg-booking-scheduledTint',
  walk_in: 'bg-booking-mint',
};

/** The booking type as a small tinted chip, with its word, never colour alone. */
export function TypeChip({ type }: { type: string }) {
  const known = type in TYPE_TINT ? (type as BookingType) : null;
  const Icon = known ? TYPE_ICON[known] : null;
  return (
    <View
      className={`flex-row items-center gap-1 self-start rounded-control px-2 ${known ? TYPE_TINT[known] : 'bg-sand-well'}`}
    >
      {Icon && known ? (
        <Icon size={theme.icon.small - 4} color={TYPE_COLOR[known]} />
      ) : null}
      <Text className="font-jakarta-bold text-ink-primary type-metadata">
        {known ? bookingLabels[known] : 'Booking'}
      </Text>
    </View>
  );
}

/** One completed booking on the resibo: its day, who, type and sizes, and what it earned. */
export function ResiboLine({
  booking,
  onPress,
  last = false,
}: {
  booking: Transaction;
  onPress: () => void;
  last?: boolean;
}) {
  const who = booking.shopper
    ? `${booking.shopper.first_name} ${booking.shopper.last_initial}.`
    : copy('Shopper');
  const earned = booking.earned?.total;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('{{date}}, {{who}} #{{id}}, {{amount}}', {
        date: dayMonth(booking.completed_at),
        who,
        id: booking.id,
        amount: earned ? peso(earned) : copy('not counted yet'),
      })}
      accessibilityHint={copy('Opens its earnings record')}
      onPress={onPress}
      testID={`ledger-line-${booking.id}`}
      className={`min-h-prominent flex-row items-center gap-2 py-2 active:bg-pressed-row ${last ? '' : 'border-b border-dotted border-border-progress-idle'}`}
    >
      <Text
        translate={false}
        className="font-jakarta-bold text-ink-secondary type-metadata"
        style={{ width: theme.space[10] + theme.space[1] }}
      >
        {dayMonth(booking.completed_at)}
      </Text>
      <View className="min-w-0 flex-1 gap-1">
        <Text
          translate={false}
          className="font-jakarta-semibold text-ink-primary type-caption"
        >
          {who}{' '}
          <Text className="font-jakarta text-ink-secondary">#{booking.id}</Text>
        </Text>
        <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <TypeChip type={booking.booking_type} />
          <Text translate={false} className="text-ink-secondary type-metadata">
            {sizesOf(booking.parcels)}
          </Text>
        </View>
      </View>
      {earned ? (
        <Text
          translate={false}
          className="font-jakarta-extrabold text-ink-primary type-tag-word"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {peso(earned)}
        </Text>
      ) : (
        // Completed, but its fee isn't confirmed: `/earnings` doesn't count it, so no amount shows.
        <Text className="text-ink-secondary type-metadata">
          {copy('Not counted yet')}
        </Text>
      )}
    </Pressable>
  );
}

/** The rating medal: the average on a gold disc, and how many reviews it is from. */
export function Medal({
  average,
  count,
  onPress,
}: {
  /** `undefined` while the ratings are unknown (loading or failed): never shown as "no reviews". */
  average: number | null | undefined;
  count: number | undefined;
  onPress: () => void;
}) {
  const known = average !== undefined && count !== undefined;
  const has = known && count > 0 && average !== null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        has
          ? copy('Rating {{average}} from {{count}} reviews', {
              average: average!.toFixed(1),
              count,
            })
          : known
            ? copy('No reviews yet')
            : copy('Reviews')
      }
      onPress={onPress}
      testID="rating-medal"
      className="items-center gap-2 rounded-panel py-1 active:opacity-80"
      style={{ width: theme.space[16] + theme.space[10] }}
    >
      <View
        className="items-center justify-center rounded-pill border-2 border-booking-scheduled bg-accent-peach"
        style={{
          width: theme.space[16] + theme.space[5],
          height: theme.space[16] + theme.space[5],
        }}
      >
        <Star size={theme.icon.small + 2} color={coinEdge} weight="fill" />
        <Text className="font-jakarta-extrabold text-money-tabular text-decor-onCoin">
          {has ? average!.toFixed(1) : '–'}
        </Text>
      </View>
      <Text className="text-center text-ink-secondary type-metadata">
        {has
          ? copy('from {{count}} reviews', { count })
          : known
            ? copy('No reviews yet')
            : copy('See reviews')}
      </Text>
    </Pressable>
  );
}

/** A taped note: paper on the board, two strips of tape, the note's heading. */
export function TapedNote({
  title,
  children,
  testID,
}: {
  title: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      className="mt-2 gap-2 rounded-control border-2 border-dashed border-decor-kraft-edge bg-decor-notePaper px-4 pb-4 pt-5"
      style={{
        boxShadow: theme.shadow.pinnedNote,
        transform: [{ rotate: '-0.6deg' }],
      }}
    >
      {(['left', 'right'] as const).map((side) => (
        <View
          key={side}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute bg-decor-tape"
          style={{
            top: -theme.space[2],
            [side]: side === 'left' ? theme.space[4] : theme.space[6],
            width: theme.space[16],
            height: theme.space[4] + 2,
            transform: [{ rotate: side === 'left' ? '-5deg' : '4deg' }],
          }}
        />
      ))}
      <Text
        accessibilityRole="header"
        className="font-jakarta-extrabold text-ink-primary type-card-title"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/** One coin stack a day: the bars read in words for a screen reader. */
export function DayBars({ days }: { days: { date: string; total: string }[] }) {
  const top = Math.max(...days.map((d) => Number(d.total)), 0.01);
  const tall = theme.space[16];
  // A week has room for a figure and a weekday under each bar; a month only for its two ends.
  const words = days.length <= 7;
  return (
    <View
      accessible
      accessibilityLabel={days
        .map(
          (d) =>
            `${dayMonth(`${d.date}T12:00:00+08:00`)} ${roundPeso(Number(d.total))}`,
        )
        .join(', ')}
      className="flex-row gap-1"
      testID="day-bars"
    >
      {days.map((d) => {
        const value = Number(d.total);
        const height =
          value > 0 ? Math.max(theme.space[1], (value / top) * tall) : 0;
        return (
          <View key={d.date} className="min-w-0 flex-1 items-center gap-1">
            {words ? (
              <Text
                className="text-ink-primary type-metadata"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {value > 0 ? roundPeso(value) : ''}
              </Text>
            ) : null}
            <View
              className="w-full items-center justify-end"
              style={{ height: tall }}
            >
              <View
                className="rounded-t-control border-2 border-booking-scheduled bg-accent-peach"
                style={{ width: '60%', height }}
              />
            </View>
            {words ? (
              <Text className="text-ink-secondary type-metadata">
                {weekdayLetter(d.date)}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Coins per day, with the window's two ends named under a bar chart too narrow for words. */
export function DayChart({
  days,
}: {
  days: { date: string; total: string }[];
}) {
  const first = days[0];
  const last = days[days.length - 1];
  return (
    <View className="gap-1">
      <DayBars days={days} />
      {days.length > 7 && first && last ? (
        <View className="flex-row justify-between">
          <Text className="text-ink-secondary type-metadata">
            {dayMonth(`${first.date}T12:00:00+08:00`)}
          </Text>
          <Text className="text-ink-secondary type-metadata">
            {dayMonth(`${last.date}T12:00:00+08:00`)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const METHOD_NAME: Record<string, string> = {
  gcash: 'GCash',
  maya: 'Maya',
  cash: 'Cash',
};

/** How shoppers paid: one column a method, a wallet decal on top of each figure. */
export function MethodColumns({
  methods,
}: {
  methods: { method: string; total: string }[];
}) {
  const top = Math.max(...methods.map((m) => Number(m.total)), 0.01);
  const tall = theme.space[16];
  return (
    <View className="flex-row items-end gap-2" testID="method-columns">
      {methods.map((m) => (
        <View
          key={m.method}
          accessible
          accessibilityLabel={`${METHOD_NAME[m.method] ?? 'Other'} ${peso(m.total)}`}
          className="min-w-0 flex-1 items-center gap-1"
        >
          {m.method === 'cash' ? (
            <View className="h-6 w-6 items-center justify-center rounded-control bg-booking-mint">
              <Money size={theme.icon.small} color={mintEdge} />
            </View>
          ) : (
            <WalletMark
              provider={m.method as 'gcash' | 'maya'}
              size={theme.icon.standard}
            />
          )}
          <View
            className="w-full items-center justify-end"
            style={{ height: tall }}
          >
            <View
              className="rounded-t-control border-2 border-booking-scheduled bg-accent-peach"
              style={{
                width: theme.space[6] + 4,
                height:
                  Number(m.total) > 0
                    ? Math.max(theme.space[1], (Number(m.total) / top) * tall)
                    : 0,
              }}
            />
          </View>
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-tag-word"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(m.total)}
          </Text>
          <Text className="text-ink-secondary type-metadata">
            {METHOD_NAME[m.method] ?? 'Other'}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A coin tower for the breakdown: the stack's height is its share of the total. */
function Tower({
  part,
  total,
  mint,
}: {
  part: number;
  total: number;
  mint: boolean;
}) {
  const coins =
    total > 0 ? Math.max(part > 0 ? 1 : 0, Math.round((part / total) * 16)) : 0;
  return (
    <Svg
      width={theme.space[16] + theme.space[3]}
      height={theme.space[16] * 2}
      viewBox="0 0 76 128"
    >
      {Array.from({ length: coins }, (_, i) => (
        <Ellipse
          key={i}
          cx={38}
          cy={120 - i * 7}
          rx={30}
          ry={6.5}
          fill={mint ? mintFill : coinFill}
          stroke={mint ? mintEdge : coinEdge}
          strokeWidth={1.5}
        />
      ))}
      <Ellipse
        cx={38}
        cy={124}
        rx={34}
        ry={4}
        fill={c.overlay.shadow}
        opacity={0.1}
      />
    </Svg>
  );
}

/** Where the coins came from: a tower each, with the sum under both. */
export function Towers({
  service,
  conversion,
  total,
  note,
}: {
  service: string;
  conversion: string;
  total: string;
  note: string;
}) {
  const sum = Number(total);
  const share = (part: string) =>
    sum > 0 ? `${Math.round((Number(part) / sum) * 100)}%` : '0%';
  const columns = [
    [service, copy('Service fees'), false],
    [conversion, copy('COD conversion'), true],
  ] as const;
  return (
    <View
      testID="towers"
      className="gap-3 rounded-sheet border border-border-sand-edge bg-panel-owner p-4"
    >
      <View className="flex-row gap-3">
        {columns.map(([part, name, mint]) => (
          <View
            key={name}
            accessible
            accessibilityLabel={`${name}: ${peso(part)}, ${share(part)}`}
            className="min-w-0 flex-1 items-center gap-1"
          >
            <Tower part={Number(part)} total={sum} mint={mint} />
            <Text
              className="font-jakarta-extrabold text-ink-primary type-section-title"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {peso(part)}
            </Text>
            <Text className="text-ink-secondary type-caption">{name}</Text>
            <Text className="rounded-control bg-tint-owner px-2 py-1 font-jakarta-extrabold text-ink-on-owner-tint type-metadata">
              {share(part)}
            </Text>
          </View>
        ))}
      </View>
      <View className="gap-1 border-t-2 border-dashed border-border-progress-idle pt-3">
        <View className="flex-row items-baseline justify-between gap-2">
          <Text className="font-jakarta-bold text-ink-primary type-caption">
            {copy('Earned fees')}
          </Text>
          <Text
            className="font-jakarta-extrabold text-money-tabular text-ink-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(total)}
          </Text>
        </View>
        <Text className="text-ink-secondary type-caption">{note}</Text>
      </View>
    </View>
  );
}

const MONTH_NAMES = [
  ['Enero', 'January'],
  ['Pebrero', 'February'],
  ['Marso', 'March'],
  ['Abril', 'April'],
  ['Mayo', 'May'],
  ['Hunyo', 'June'],
  ['Hulyo', 'July'],
  ['Agosto', 'August'],
  ['Setyembre', 'September'],
  ['Oktubre', 'October'],
  ['Nobyembre', 'November'],
  ['Disyembre', 'December'],
] as const;

/**
 * The wall calendar: two rings, the month in Filipino and English on the owner band, and a Monday-
 * first grid. A first tap picks From, the next picks To; days after today cannot be picked.
 */
export function WallCalendar({
  month,
  from,
  to,
  today,
  invalid,
  onPick,
  onMonth,
}: {
  /** "2026-09": the month on the page. */
  month: string;
  from: string | undefined;
  to: string | undefined;
  today: string;
  invalid: boolean;
  onPick: (date: string) => void;
  onMonth: (step: -1 | 1) => void;
}) {
  const [fil, eng] = MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? ['', ''];
  const first = `${month}-01`;
  const lead =
    (((Math.floor(Date.parse(`${first}T12:00:00Z`) / 86400000) + 3) % 7) + 7) %
    7;
  const length = Number(
    new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
    ).getUTCDate(),
  );
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from(
      { length },
      (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
    ),
  ];
  while (cells.length % 7) cells.push(null);
  const low = from && to && to < from ? to : from;
  const high = from && to && to < from ? from : to;
  const atToday = month >= today.slice(0, 7);
  return (
    <View
      testID="wall-calendar"
      className="mt-3 rounded-panel bg-surface px-3 pb-3"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      {(['28%', '72%'] as const).map((left) => (
        <View
          key={left}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute z-10 rounded-control border-2 border-decor-kraft-edge bg-canvas"
          style={{
            top: -theme.space[3],
            left,
            width: theme.space[3],
            height: theme.space[6] + 2,
          }}
        />
      ))}
      <View className="-mx-3 mb-2 flex-row items-center justify-between rounded-t-panel bg-action-owner px-2 pb-2 pt-5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy('Previous month')}
          onPress={() => onMonth(-1)}
          testID="month-back"
          className="h-target w-target items-center justify-center active:opacity-80"
        >
          <CaretLeft size={theme.icon.medium} color={c.text.onAction} />
        </Pressable>
        <View className="min-w-0 flex-1 flex-row flex-wrap items-baseline justify-center gap-x-2">
          <Text
            accessibilityRole="header"
            className="font-jakarta-extrabold text-ink-action type-auth-title"
          >
            {fil}
          </Text>
          <Text className="font-jakarta-semibold text-ink-action type-caption">
            {`${eng} ${month.slice(0, 4)}`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy('Next month')}
          accessibilityState={{ disabled: atToday }}
          disabled={atToday}
          onPress={() => onMonth(1)}
          testID="month-next"
          className={`h-target w-target items-center justify-center ${atToday ? 'opacity-40' : 'active:opacity-80'}`}
        >
          <CaretRight size={theme.icon.medium} color={c.text.onAction} />
        </Pressable>
      </View>
      <View className="flex-row">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text
            key={i}
            className="flex-1 text-center font-jakarta-bold text-ink-secondary type-metadata"
          >
            {d}
          </Text>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, row) => (
        <View key={row} className="flex-row">
          {cells.slice(row * 7, row * 7 + 7).map((date, i) => {
            if (!date) return <View key={i} className="min-h-target flex-1" />;
            const future = date > today;
            const end = date === from || date === to;
            const inside = !!low && !!high && date > low && date < high;
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={`${Number(date.slice(8, 10))} ${eng}`}
                accessibilityState={{ disabled: future, selected: end }}
                disabled={future}
                onPress={() => onPick(date)}
                testID={`day-${date}`}
                className={`min-h-target flex-1 items-center justify-center ${inside ? 'bg-tint-owner' : ''}`}
              >
                <View
                  className={`h-10 w-10 items-center justify-center rounded-pill ${end ? (invalid ? 'border-2 border-danger-foreground bg-danger-surface' : 'bg-action-owner') : ''}`}
                >
                  <Text
                    className={`font-jakarta-bold type-caption ${end && !invalid ? 'text-ink-action' : future ? 'text-ink-secondary opacity-40' : 'text-ink-primary'}`}
                  >
                    {Number(date.slice(8, 10))}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
