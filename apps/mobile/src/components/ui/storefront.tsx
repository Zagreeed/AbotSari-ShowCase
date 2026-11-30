import type { ComponentType, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { PencilSimple, Quotes, type IconProps } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { Awning, Valance } from '@/components/ui/valance';
import { Swing } from '@/features/auth/components/auth-sign';
import type { AuthActor } from '@/features/auth/auth-types';
import { clockTime } from '@/features/store-owner/owner-home';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';

/**
 * The Storefront pieces both actors read the same way: the door sign that carries a store's real
 * status, the peach price tag, the hours placard and the shop window. Owner and shopper pages draw
 * the same record with them, so the two sides never disagree about what a store shows.
 */

export type DoorKind = 'open' | 'closed' | 'soon' | 'wait' | 'blank';

/** The one value → word → colour table. `is_bookable` decides open or closed; setup decides soon. */
const DOOR = {
  open: {
    word: 'Bukas',
    box: 'border-success-foreground bg-success-surface',
    ink: 'text-success-foreground',
    sub: 'text-ink-on-success-surface',
  },
  closed: {
    word: 'Sarado',
    box: 'border-danger-foreground bg-danger-surface',
    ink: 'text-danger-foreground',
    sub: 'text-danger-ink',
  },
  soon: {
    word: 'Soon',
    box: 'border-dashed border-border-add-edge bg-surface',
    ink: 'text-ink-primary',
    sub: 'text-ink-secondary',
  },
  /** Soon, while someone else decides: an application in review. */
  wait: {
    word: 'Soon',
    box: 'border-booking-scheduled bg-warning-surface',
    ink: 'text-booking-scheduled',
    sub: 'text-booking-scheduled',
  },
  /** Nothing known yet (loading, or a status this app has no word for): no word is guessed. */
  blank: {
    word: '· · ·',
    box: 'border-dashed border-border-add-edge bg-surface',
    ink: 'text-ink-secondary',
    sub: 'text-ink-secondary',
  },
} as const;

export const doorWord = (kind: DoorKind) => DOOR[kind].word;

/** The string and the hole a hanging thing is tied through. Decorative. */
export function StringLine() {
  return (
    <View
      className="h-4 self-center bg-decor-string"
      style={{ width: theme.border.focus }}
    />
  );
}

/**
 * The door sign: the Filipino word a tindahan hangs, with its English meaning under it, always
 * both, so colour is never the only signal. It is announced, because it carries status.
 */
export function DoorSign({
  kind,
  caption,
}: {
  kind: DoorKind;
  caption: string;
}) {
  const door = DOOR[kind];
  return (
    <View className="items-center">
      <StringLine />
      <Swing>
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={
            kind === 'blank' ? caption : `${door.word}, ${caption}`
          }
          className={`items-center rounded-card border-2 px-3 pb-2 pt-4 ${door.box}`}
          style={{
            boxShadow: theme.shadow.hangingTag,
            minWidth: theme.space[12] * 2,
          }}
        >
          <View className="absolute top-1 h-2 w-2 rounded-pill bg-decor-string" />
          <Text translate={false} className={`type-tag-word ${door.ink}`}>
            {door.word}
          </Text>
          <Text className={`text-center type-metadata ${door.sub}`}>
            {caption}
          </Text>
        </View>
      </Swing>
    </View>
  );
}

/**
 * A sign's valance with what hangs from it: a line on the left, the door sign on the right. In flow,
 * not absolute, so anything below never slides under the door.
 */
export function SignFoot({
  actor,
  door,
  children,
  fill,
}: {
  actor: AuthActor;
  door?: ReactNode;
  children?: ReactNode;
  /** The valance colour, when the sign is a placeholder (blank or loading). */
  fill?: string;
}) {
  return (
    <View>
      <Valance
        className={
          fill ??
          (actor === 'store-owner' ? 'bg-action-owner' : 'bg-action-shopper')
        }
        size={theme.space[6]}
      />
      {door || children ? (
        <View className="flex-row items-start justify-between gap-3 px-4">
          <View className="min-w-0 flex-1 pt-3">{children}</View>
          {door ? <View className="mr-2">{door}</View> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The peach price tag with its string hole: "Small ₱20". */
export function PriceTag({ label, amount }: { label: string; amount: string }) {
  const tag = theme.shape.priceTag;
  return (
    <View
      className="flex-row items-center gap-1 bg-accent-peach pl-5 pr-3"
      style={{
        minHeight: tag.height,
        borderTopLeftRadius: tag.radiusStart,
        borderBottomLeftRadius: tag.radiusStart,
        borderTopRightRadius: tag.radiusEnd,
        borderBottomRightRadius: tag.radiusEnd,
      }}
    >
      <View
        className="absolute left-2 rounded-pill bg-surface"
        style={{ width: tag.hole, height: tag.hole }}
      />
      <Text className="text-ink-primary type-metadata">{label}</Text>
      <Text
        translate={false}
        className="text-ink-primary type-tag-word"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {amount}
      </Text>
    </View>
  );
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type HoursDay = {
  weekday: number;
  is_closed: boolean;
  opens_at: string | null;
  closes_at: string | null;
};

/** One day's hours as read: "7 AM – 9 PM", "Closed", or "Not set" for a day never saved. */
export function dayHours(day: HoursDay | undefined) {
  if (!day) return copy('Not set');
  if (day.is_closed) return copy('Closed');
  if (!day.opens_at || !day.closes_at) return copy('Not set');
  return `${clockTime(day.opens_at)} – ${clockTime(day.closes_at)}`;
}

/**
 * The week, Monday first, with runs of identical days folded ("Mon – Fri") and today on its own
 * highlighted row. `today` is the ISO weekday (1–7) on the Philippine calendar.
 */
export function weekRows(hours: HoursDay[], today: number) {
  const rows: { label: string; value: string; today: boolean }[] = [];
  let start = 1;
  for (let day = 1; day <= 7; day++) {
    const value = dayHours(hours.find((h) => h.weekday === day));
    const next = dayHours(hours.find((h) => h.weekday === day + 1));
    const breaks =
      day === 7 || day === today || day + 1 === today || next !== value;
    if (!breaks) continue;
    rows.push({
      label:
        start === day
          ? DAYS[day - 1]!
          : `${DAYS[start - 1]} – ${DAYS[day - 1]}`,
      value,
      today: start === day && day === today,
    });
    start = day + 1;
  }
  return rows;
}

const ACCENT = {
  'store-owner': {
    edge: 'border-action-owner',
    tint: 'bg-tint-owner',
    ink: 'text-ink-owner',
    icon: theme.color.text.ownerAccent,
  },
  shopper: {
    edge: 'border-action-shopper',
    tint: 'bg-tint-shopper',
    ink: 'text-action-shopper',
    icon: theme.color.action.shopper,
  },
} as const;

export function HoursList({
  hours,
  today,
  actor,
}: {
  hours: HoursDay[];
  today: number;
  actor: AuthActor;
}) {
  const accent = ACCENT[actor];
  return (
    <View>
      {weekRows(hours, today).map((row, i) => (
        <View
          key={row.label}
          accessible
          accessibilityLabel={
            row.today
              ? copy('{{day}}, today, {{hours}}', {
                  day: row.label,
                  hours: row.value,
                })
              : `${row.label}, ${row.value}`
          }
          className={[
            'flex-row flex-wrap justify-between gap-x-3 rounded-card px-3 py-2',
            row.today ? accent.tint : i > 0 ? 'border-t border-border' : '',
          ].join(' ')}
        >
          <Text className="text-ink-primary type-body-owner">
            {row.label}
            {row.today ? (
              <Text className={`type-metadata ${accent.ink}`}>
                {`  ${copy('today')}`}
              </Text>
            ) : null}
          </Text>
          <Text
            translate={false}
            className={`type-body-owner ${row.value === copy('Closed') ? 'text-ink-secondary' : 'text-ink-primary'}`}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {row.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A round pencil badge on a card's top-right corner: the whole card opens its editor. */
export function CornerPencil({ actor }: { actor: AuthActor }) {
  const accent = ACCENT[actor];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`absolute h-8 w-8 items-center justify-center rounded-pill border-2 border-canvas ${accent.tint}`}
      style={{ top: -theme.space[3], right: -theme.space[2] }}
    >
      <PencilSimple size={theme.icon.small} color={accent.icon} />
    </View>
  );
}

/**
 * A placard hung on two strings: hours, the price board, a section the whole of which opens its
 * editor. With `onPress` the whole placard is the target and a pencil "Change" chip says so.
 */
export function Placard({
  actor,
  icon: Icon,
  title,
  onPress,
  accessibilityLabel,
  changeLabel = 'Change',
  tilt = 0,
  children,
}: {
  actor: AuthActor;
  icon: ComponentType<IconProps>;
  title: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Empty for the pencil alone, where the placard is too narrow for the word. */
  changeLabel?: string;
  tilt?: number;
  children: ReactNode;
}) {
  const accent = ACCENT[actor];
  const body = (
    <>
      <View className="absolute left-2 top-2 h-2 w-2 rounded-pill bg-decor-string" />
      <View className="absolute right-2 top-2 h-2 w-2 rounded-pill bg-decor-string" />
      <View className="min-h-8 flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <Icon size={theme.icon.medium} color={accent.icon} />
          <Text className="min-w-0 flex-1 text-ink-primary type-card-title">
            {title}
          </Text>
        </View>
        {onPress && changeLabel ? (
          <View
            className={`min-h-8 flex-row items-center gap-1 rounded-pill px-2 ${accent.tint}`}
          >
            <PencilSimple size={theme.icon.small} color={accent.icon} />
            <Text className={`type-metadata ${accent.ink}`}>{changeLabel}</Text>
          </View>
        ) : null}
      </View>
      {children}
      {/* The pencil alone rides the placard's corner, so a narrow placard keeps its title row. */}
      {onPress && !changeLabel ? <CornerPencil actor={actor} /> : null}
    </>
  );
  const frame = `gap-2 rounded-panel border-2 bg-canvas px-3 pb-3 pt-4 ${accent.edge}`;
  const style = tilt ? { transform: [{ rotate: `${tilt}deg` }] } : undefined;
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      className={`${frame} active:opacity-80`}
      style={style}
    >
      {body}
    </Pressable>
  ) : (
    <View className={frame} style={style}>
      {body}
    </View>
  );
}

/** A lettered fee with a dotted leader to its price, as on a price board. */
export function FeeLine({ label, amount }: { label: string; amount: string }) {
  return (
    <View className="flex-row items-end gap-2">
      <Text className="font-jakarta-semibold text-caption text-ink-primary">
        {label}
      </Text>
      <View className="mb-2 min-w-2 flex-1 border-b-2 border-dotted border-border-field" />
      <Text
        translate={false}
        className="font-jakarta-extrabold text-ink-owner type-auth-title"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {amount}
      </Text>
    </View>
  );
}

/** A painted awning standing in for a store with no photo yet. Decorative. */
function AwningArt({ actor }: { actor: AuthActor }) {
  const fill =
    actor === 'store-owner' ? 'bg-action-owner' : 'bg-action-shopper';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="h-full w-full bg-photo-well"
    >
      <Awning
        classes={[fill, 'bg-canvas']}
        size={theme.space[6]}
        height={theme.space[8]}
      />
    </View>
  );
}

/**
 * The shop window: the store's photo (or a painted awning when it has none), with what shoppers
 * read about the store tacked to the glass as a note.
 */
export function ShopWindow({
  actor,
  photo,
  description,
  caption,
}: {
  actor: AuthActor;
  /** The `StorePhoto` to draw; null draws the painted awning. */
  photo: ReactNode | null;
  description: string | null | undefined;
  caption: string;
}) {
  const tack =
    actor === 'store-owner' ? 'bg-action-owner' : 'bg-action-shopper';
  return (
    <View className="pb-1">
      <View
        className="overflow-hidden rounded-panel bg-photo-well"
        style={{ height: theme.layout.handoverPhoto - theme.space[6] }}
      >
        {photo ?? <AwningArt actor={actor} />}
      </View>
      <View
        className="mx-3 -mt-10 gap-2 rounded-card bg-canvas px-4 pb-3 pt-5"
        style={{
          boxShadow: theme.shadow.pinnedNote,
          transform: [{ rotate: '-0.8deg' }],
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={`absolute -top-2 h-4 w-4 self-center rounded-pill ${tack}`}
        />
        {description ? (
          <Text
            translate={false}
            className="text-ink-primary type-body-shopper"
          >{`“${description}”`}</Text>
        ) : (
          <Text className="text-ink-secondary type-body-shopper">
            No description yet.
          </Text>
        )}
        <View className="flex-row items-center gap-1">
          <Quotes size={theme.icon.small} color={theme.color.text.secondary} />
          <Text className="text-ink-secondary type-metadata">{caption}</Text>
        </View>
      </View>
    </View>
  );
}
