import {
  memo,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  Pressable,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Line,
  Path,
  Polygon,
  Text as SvgText,
} from 'react-native-svg';
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  Clock,
  Lightning,
  PencilSimple,
  PersonSimpleWalk,
  Plus,
  Storefront,
  X,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { Valance } from '@/components/ui/valance';
import { Swing } from '@/features/auth/components/auth-sign';
import { StorePhoto } from '@/features/discovery/store-photo';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { Booking } from './booking-api';
import type { Stage } from './booking-tracker';
import type { BookingType } from './draft';

/**
 * The shopper booking flow's clothesline (sampayan): the store's sign and valance, a line under it,
 * the booking type as a bottle cap and every parcel as a kraft box pegged to it. After sending, the
 * same line carries the booking's stages, and the current one hangs its deadline below. Everything
 * here draws server values it is handed; nothing decides a state.
 */

const color = theme.color;
const decor = color.decor;
const kraft = decor.kraft;
const collapse = theme.layout.stageCollapse;
/** The one curve the line moves on; built on use, so a module that never animates never asks for it. */
const ease = () =>
  Easing.bezier(
    ...(theme.motion.collapse.bezier as [number, number, number, number]),
  );

export const TYPE_COLOR: Record<BookingType, string> = {
  walk_in: theme.booking.color.walk,
  pre_scheduled: theme.booking.color.scheduled,
  on_demand: theme.booking.color.urgent,
};
export const TYPE_ICON: Record<BookingType, ComponentType<IconProps>> = {
  walk_in: PersonSimpleWalk,
  pre_scheduled: CalendarCheck,
  on_demand: Lightning,
};
export const TYPE_LABEL: Record<BookingType, string> = {
  walk_in: 'Walk-In',
  pre_scheduled: 'Pre-Scheduled',
  on_demand: 'On-Demand',
};
/** A server booking type the app has a cap for; anything else draws no cap rather than a broken one. */
export const isBookingType = (type: unknown): type is BookingType =>
  typeof type === 'string' && type in TYPE_LABEL;

/** The string's sag: a quadratic in a 100 × 40 box, 8 at each hook and 38 at the middle. */
const sagY = (t: number) => 8 * (1 - t) ** 2 + 60 * t * (1 - t) + 8 * t * t;
/** One hung item's column; wide enough for a 48pt target and a 12pt label under it. */
const SLOT = theme.space[16] + theme.space[4];

/**
 * Decoration screen readers skip. Give it `className="absolute …"` when its children are placed
 * against the parent: an in-flow wrapper would become the box they are positioned in.
 */
export function Hidden({
  children,
  className,
  style,
}: {
  children?: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents={className ? 'none' : undefined}
      className={className}
      style={style}
    >
      {children}
    </View>
  );
}

function Peg() {
  return (
    <View
      className="z-10 -mb-2 items-center rounded-control border"
      style={{
        width: theme.space[2],
        height: theme.space[4],
        backgroundColor: kraft.top,
        borderColor: kraft.edge,
      }}
    />
  );
}

/** The line and its two hooks. Decorative: the items hung on it carry the meaning. */
export function Clothesline({
  height,
  label,
  children,
  style,
}: {
  height: number;
  label: string;
  children: ReactNode;
  style?: object;
}) {
  return (
    <Animated.View
      accessibilityRole="none"
      accessibilityLabel={label}
      className="-mt-2"
      style={[{ height }, style]}
    >
      <Hidden>
        <Svg
          width="100%"
          height={40}
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          style={{ position: 'absolute', left: 0, top: 0 }}
        >
          <Path
            d="M2 8 Q50 52 98 8"
            fill="none"
            stroke={decor.string}
            strokeWidth={1.6}
            vectorEffect="non-scaling-stroke"
          />
        </Svg>
        {(['left', 'right'] as const).map((side) => (
          <View
            key={side}
            className="absolute h-3 w-3 rounded-pill border-2 bg-surface"
            style={{
              top: theme.space[1],
              [side]: theme.space[1],
              borderColor: kraft.edge,
            }}
          />
        ))}
      </Hidden>
      {children}
    </Animated.View>
  );
}

/** Something pegged to the line at `t` (0 to 1 along it). */
export function Hung({
  t,
  swing = false,
  onLayout,
  children,
}: {
  t: number;
  swing?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const body = (
    <View className="items-center">
      <Hidden>
        <Peg />
      </Hidden>
      {children}
    </View>
  );
  return (
    <View
      onLayout={onLayout}
      className="absolute items-center"
      style={{
        left: `${t * 100}%`,
        top: sagY(t) * 0.8 + 2,
        width: SLOT,
        marginLeft: -SLOT / 2,
      }}
    >
      {swing ? <Swing>{body}</Swing> : body}
    </View>
  );
}

/** The 21-tooth crimp of a bottle cap, as points on a 46 × 46 box. */
const CRIMP = (() => {
  const cap = theme.shape.bottleCap;
  const c = cap.size / 2;
  const points: string[] = [];
  for (let i = 0; i < cap.teeth * 2; i++) {
    const r = i % 2 ? cap.innerRadius : cap.outerRadius;
    const a = (Math.PI * i) / cap.teeth - Math.PI / 2;
    points.push(
      `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`,
    );
  }
  return points.join(' ');
})();

/** The booking type: a tansan in the type's colour. Its label is always drawn under it. */
export function BottleCap({
  type,
  label = true,
}: {
  type: BookingType;
  label?: boolean;
}) {
  const cap = theme.shape.bottleCap;
  const Icon = TYPE_ICON[type];
  return (
    <View
      className="items-center"
      accessible
      accessibilityLabel={copy('Booking type: {{type}}', {
        type: TYPE_LABEL[type],
      })}
    >
      <View
        className="items-center justify-center"
        style={{ width: cap.size, height: cap.size }}
      >
        <Svg
          width={cap.size}
          height={cap.size}
          viewBox={`0 0 ${cap.size} ${cap.size}`}
          style={{ position: 'absolute' }}
        >
          <Polygon points={CRIMP} fill={TYPE_COLOR[type]} />
          <Circle
            cx={cap.size / 2}
            cy={cap.size / 2}
            r={cap.rimRadius}
            fill="none"
            stroke={color.text.onAction}
            strokeOpacity={0.55}
            strokeWidth={1.5}
          />
        </Svg>
        <Icon size={theme.icon.medium} color={color.text.onAction} />
      </View>
      {/* One line, wider than the 80pt slot it hangs in (the board's nowrap): "Pre-Scheduled"
          broke mid-word at Large text. */}
      {label ? (
        <View className="items-center" style={{ width: SLOT * 2 }}>
          <Text
            numberOfLines={1}
            className="mt-[2px] font-jakarta-bold text-ink-secondary type-metadata"
          >
            {TYPE_LABEL[type]}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** `held`: at the owner's store, sealed with owner-rust tape (owner journey). */
export type BoxState =
  'blank' | 'current' | 'done' | 'error' | 'filled' | 'held';

const BOX_FACES: Record<
  BoxState,
  {
    top: string;
    left: string;
    right: string;
    edge: string;
    tape: string;
    dashed?: boolean;
  }
> = {
  blank: {
    top: color.background.canvas,
    left: color.background.canvas,
    right: color.background.canvas,
    edge: color.border.addEdge,
    tape: 'transparent',
    dashed: true,
  },
  current: {
    top: color.action.shopper,
    left: color.action.shopper,
    right: color.action.shopperPressed,
    edge: color.text.primary,
    tape: color.accent.peach,
  },
  done: kraft,
  filled: kraft,
  held: { ...kraft, tape: color.action.owner },
  error: { ...kraft, edge: color.status.danger.foreground },
};

/**
 * A parcel: a small isometric kraft box with its number on a round label. Decorative. Memoised: a
 * shelf redraws up to 18 of them as its count is typed.
 */
export const ParcelBox = memo(function ParcelBox({
  n,
  state = 'filled',
  size,
}: {
  n: number | string;
  state?: BoxState;
  /** Drawn size; the shape scales from its 44 grid. */
  size?: number;
}) {
  const box = theme.shape.parcelBox;
  const face = BOX_FACES[state];
  const stroke = {
    stroke: face.edge,
    strokeWidth: state === 'error' ? 2 : 1.2,
    strokeLinejoin: 'round' as const,
    strokeDasharray: face.dashed ? '3 2.4' : undefined,
  };
  return (
    <Svg width={size ?? box.size} height={size ?? box.size} viewBox="0 0 44 44">
      <Polygon points="22,3 40,11 22,19 4,11" fill={face.top} {...stroke} />
      <Polygon points="4,11 22,19 22,41 4,33" fill={face.left} {...stroke} />
      <Polygon points="40,11 22,19 22,41 40,33" fill={face.right} {...stroke} />
      <Line
        x1={13}
        y1={7}
        x2={31}
        y2={15}
        stroke={face.tape}
        strokeWidth={3.2}
        strokeLinecap="round"
      />
      <Circle
        cx={22}
        cy={29}
        r={box.labelRadius}
        fill={color.surface.default}
        stroke={face.edge}
        strokeWidth={1.2}
      />
      <SvgText
        x={22}
        y={33.2}
        textAnchor="middle"
        fontFamily="PlusJakartaSans_800ExtraBold"
        fontSize={12}
        fill={state === 'blank' ? color.text.secondary : color.text.primary}
      >
        {n}
      </SvgText>
    </Svg>
  );
});

const BOX_WORDS: Record<BoxState, string> = {
  blank: 'not filled in yet',
  current: 'filling in now',
  done: 'filled in',
  filled: 'filled in',
  error: 'needs an answer',
  held: 'at your store',
};

/** A parcel box as a button on the line: it jumps to that parcel. */
function BoxButton({
  n,
  state,
  onPress,
}: {
  n: number;
  state: BoxState;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('Parcel {{n}}, {{state}}', {
        n,
        state: BOX_WORDS[state],
      })}
      accessibilityState={{ selected: state === 'current', disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-target min-w-target items-center active:opacity-80"
    >
      <Hidden>
        <View className="items-center">
          <ParcelBox n={n} state={state} />
          <View className="h-4 items-center justify-center">
            {state === 'done' ? (
              <Check
                size={theme.icon.small - 2}
                color={color.action.shopper}
                weight="bold"
              />
            ) : state === 'current' ? (
              <PencilSimple
                size={theme.icon.small - 2}
                color={color.action.shopper}
                weight="bold"
              />
            ) : null}
          </View>
          {state === 'error' ? (
            <View className="absolute -right-2 -top-2 h-5 w-5 items-center justify-center rounded-pill bg-danger-foreground">
              <Text className="font-jakarta-extrabold text-ink-action type-metadata">
                !
              </Text>
            </View>
          ) : null}
        </View>
      </Hidden>
    </Pressable>
  );
}

/**
 * The wizard's line: the booking type's cap on the left and one box per parcel. With no type yet
 * it shows a hint instead. Parcel boxes are buttons only where the wizard can jump to them.
 */
export function ParcelLine({
  type,
  boxes,
  onJump,
  onAdd,
  hint,
  height = theme.space[16] * 2 - theme.space[4],
}: {
  type: BookingType | null;
  boxes: BoxState[];
  onJump?: (index: number) => void;
  onAdd?: () => void;
  hint?: string;
  height?: number;
}) {
  const t0 = type ? 0.38 : 0.14;
  const t1 = 0.87;
  const n = boxes.length + (onAdd ? 1 : 0);
  const at = (i: number) => (n === 1 ? 0.56 : t0 + ((t1 - t0) * i) / (n - 1));
  return (
    <Clothesline height={height} label={copy('Your parcels')}>
      {hint ? (
        <Text className="absolute inset-x-0 top-11 text-center font-jakarta-semibold text-ink-secondary type-caption">
          {hint}
        </Text>
      ) : null}
      {type ? (
        // Far enough in that the cap's one-line label clears the screen edge at Large text.
        <Hung t={0.16}>
          <BottleCap type={type} />
        </Hung>
      ) : null}
      {boxes.map((state, i) => (
        <Hung key={i} t={at(i)} swing={i === boxes.length - 1}>
          <BoxButton
            n={i + 1}
            state={state}
            onPress={onJump ? () => onJump(i) : undefined}
          />
        </Hung>
      ))}
      {onAdd ? (
        <Hung t={at(boxes.length)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('Add a parcel')}
            onPress={onAdd}
            className="mt-1 h-target w-target items-center justify-center rounded-card border border-dashed border-border-add-edge active:opacity-80"
          >
            <Plus size={theme.icon.medium} color={color.action.shopper} />
          </Pressable>
        </Hung>
      ) : null}
    </Clothesline>
  );
}

export type StageTone = 'live' | 'wait' | 'ended';

const STAGE_TAG = {
  done: { box: 'bg-success-foreground', icon: Check, ink: color.text.onAction },
  upcoming: {
    box: 'border border-border-add-edge bg-canvas',
    icon: null,
    ink: color.text.secondary,
  },
  live: {
    box: 'border-2 border-booking-scheduled bg-warning-surface',
    icon: Clock,
    ink: color.text.primary,
  },
  wait: {
    box: 'border-2 border-border-field bg-panel-shopper',
    icon: Clock,
    ink: color.text.secondary,
  },
  ended: {
    box: 'border-2 border-danger-foreground bg-danger-surface',
    icon: X,
    ink: color.status.danger.ink,
  },
} as const;

function SmallStage({
  label,
  kind,
}: {
  label: string;
  kind: keyof typeof STAGE_TAG;
}) {
  const tag = STAGE_TAG[kind];
  const Icon = tag.icon;
  const now = kind === 'live' || kind === 'wait' || kind === 'ended';
  return (
    <>
      <Hidden>
        <View
          className={`h-10 w-10 items-center justify-center rounded-control pt-2 ${tag.box}`}
        >
          <View className="absolute top-1 h-1 w-1 self-center rounded-pill bg-canvas" />
          {Icon ? (
            <Icon size={theme.icon.small - 2} color={tag.ink} weight="bold" />
          ) : null}
        </View>
      </Hidden>
      <Text
        numberOfLines={1}
        className={`mt-1 type-metadata ${now ? 'font-jakarta-extrabold text-ink-primary' : kind === 'done' ? 'font-jakarta-semibold text-ink-primary' : 'font-jakarta-semibold text-ink-secondary'}`}
      >
        {label}
      </Text>
    </>
  );
}

/**
 * After sending, the line carries the booking's stages from `bookingStages()`. The current stage
 * keeps its tag and name like the others, and its big tag (`children`, the deadline) hangs below
 * on a stem. `collapsed` is 0 or 1 from the page's scroll: at 1 the big tag lifts away and the
 * line shortens, in one smooth timing with no spring, and comes back the same way.
 */
export function StageLine({
  stages,
  tone,
  collapsed,
  children,
}: {
  stages: Stage[];
  tone: StageTone;
  collapsed?: SharedValue<number>;
  children?: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const current = stages.findIndex(
    (s) => s.state === 'current' || s.state === 'ended',
  );
  // A completed booking has no current stage; its progress is its last stage.
  const focus = stages[current] ?? stages[stages.length - 1];
  const n = stages.length;
  const hasTag = current >= 0 && !!children;
  // The line is as tall as the stage that hangs the big tag, measured: the tag's words wrap
  // differently at every text size, and a fixed height let a long tag spill over the page title.
  // With no big tag (a completed booking) only the short line is drawn.
  const [hangs, setHangs] = useState(0);
  const tall = !hasTag
    ? collapse.to
    : hangs
      ? Math.max(collapse.to, hangs + theme.space[3])
      : collapse.from;
  const none = useSharedValue(0);
  const progress = collapsed ?? none;
  const lineStyle = useAnimatedStyle(() => ({
    height: tall - (tall - collapse.to) * progress.value,
  }));
  // Opacity finishes first (300ms of the 360ms move), as on the board: it dissolves, then settles.
  const fade = theme.motion.collapse.opacity / theme.motion.collapse.move;
  const tagStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, fade], [1, 0], 'clamp'),
    transform: [{ translateY: -theme.space[3] * progress.value }],
  }));
  // The big tag gets its own width rather than the 80pt column it hangs from, and slides sideways
  // only as far as it must to stay inside the screen's gutters.
  const gutter = theme.space[4];
  const tagWidth = Math.min(
    theme.space[16] * 3 + theme.space[4],
    width - gutter * 2,
  );
  // The real tag is often narrower than its 208pt box; clamping by the box let the peg land off it.
  const [tagMeasured, setTagMeasured] = useState(0);
  const tagShift = (t: number) => {
    const center = t * width;
    const half = (tagMeasured || tagWidth) / 2;
    if (center - half < gutter) return gutter + half - center;
    if (center + half > width - gutter) return width - gutter - half - center;
    return 0;
  };
  return (
    <Clothesline
      height={tall}
      style={lineStyle}
      label={copy('Booking progress: {{stage}}', { stage: focus?.label ?? '' })}
    >
      {stages.map((stage, i) => {
        const t = n === 1 ? 0.5 : 0.1 + (0.8 * i) / (n - 1);
        const kind =
          i === current ? tone : stage.state === 'done' ? 'done' : 'upcoming';
        return (
          <Hung
            key={stage.key}
            t={t}
            swing={i === current}
            onLayout={
              i === current && hasTag
                ? (e) => {
                    const { y, height } = e.nativeEvent.layout;
                    const next = Math.ceil(y + height);
                    setHangs((was) => (Math.abs(was - next) > 1 ? next : was));
                  }
                : undefined
            }
          >
            <SmallStage label={stage.label} kind={kind} />
            {i === current && children ? (
              <Animated.View
                className="items-center"
                style={[{ width: tagWidth }, tagStyle]}
                pointerEvents="box-none"
              >
                <Hidden>
                  <View
                    className="bg-decor-string"
                    style={{
                      width: theme.border.focus,
                      height: theme.layout.stageStem,
                    }}
                  />
                </Hidden>
                <View
                  className="items-center self-center"
                  style={{
                    maxWidth: tagWidth,
                    transform: [{ translateX: tagShift(t) }],
                  }}
                  onLayout={(e) => {
                    const w = Math.ceil(e.nativeEvent.layout.width);
                    setTagMeasured((was) => (Math.abs(was - w) > 1 ? w : was));
                  }}
                >
                  {children}
                </View>
                {/* The punch hole stays under the stem, not at the tag's centre: the tag slides
                    sideways near the screen edges and the string has to meet the hole anyway. */}
                <Hidden
                  className="absolute h-2 w-2 rounded-pill border-2 border-accent-peach bg-canvas"
                  style={{
                    // Where it sat inside the tag: its 2pt border plus 6pt.
                    top: theme.layout.stageStem + theme.space[2],
                    left: '50%',
                    marginLeft: -theme.space[1],
                  }}
                />
              </Animated.View>
            ) : null}
          </Hung>
        );
      })}
    </Clothesline>
  );
}

/** Drives a `StageLine`'s collapse from the page's vertical scroll offset. */
export function useStageCollapse() {
  const reduced = useReduceMotion();
  const collapsed = useSharedValue(0);
  const target = useSharedValue(0);
  const onScrollY = (y: number) => {
    // Collapses past 56 but only reopens near the top: the line shortening moves the scroll offset,
    // and one threshold both ways let that flip the tag back and forth.
    const next =
      y > collapse.scroll ? 1 : y < theme.space[4] ? 0 : target.value;
    if (next === target.value) return;
    target.value = next;
    collapsed.value = reduced
      ? next
      : withTiming(next, {
          duration: theme.motion.collapse.move,
          easing: ease(),
        });
  };
  return { collapsed, onScrollY };
}

const TAG_TONE = {
  live: {
    box: 'border-2 border-booking-scheduled bg-warning-surface',
    kicker: 'text-booking-scheduled',
  },
  wait: {
    box: 'border-2 border-border-field bg-panel-shopper',
    kicker: 'text-ink-secondary',
  },
  ended: {
    box: 'border-2 border-danger-foreground bg-danger-surface',
    kicker: 'text-danger-ink',
  },
} as const;

/**
 * The current stage's big tag: a kicker ("Paid · your turn"), the main line, and a quiet sub. A
 * `clock` replaces the main line with a running countdown the page computes from a server time.
 */
export function StageTag({
  tone,
  kicker,
  title,
  sub,
  clock,
  badge,
}: {
  tone: StageTone;
  kicker: string;
  title?: string;
  sub?: string;
  clock?: string;
  /** Drawn left of a clock: the countdown disc. */
  badge?: ReactNode;
}) {
  const look = TAG_TONE[tone];
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={[kicker, clock ?? title, sub]
        .filter(Boolean)
        .join(', ')}
      className={`items-center rounded-card px-3 pb-2 pt-4 ${look.box} ${clock ? 'flex-row gap-2' : ''}`}
      // Flat on the page, no drop shadow: it hangs from its stem, it doesn't float.
      style={{
        minWidth: theme.space[16] * 2,
        maxWidth: '100%',
      }}
    >
      {clock && badge ? <Hidden>{badge}</Hidden> : null}
      <View className={clock ? 'min-w-0 shrink' : 'items-center'}>
        <Text
          className={`font-jakarta-bold type-metadata ${look.kicker} ${clock ? '' : 'text-center'}`}
        >
          {kicker}
        </Text>
        {clock ? (
          <Text
            className="font-jakarta-extrabold text-ink-primary type-auth-title"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {clock}
          </Text>
        ) : title ? (
          <Text
            className={`text-center font-jakarta-extrabold type-card-title ${tone === 'ended' ? 'text-danger-ink' : 'text-ink-primary'}`}
          >
            {title}
          </Text>
        ) : null}
        {sub ? (
          <Text
            className={`text-ink-secondary type-metadata ${clock ? '' : 'text-center'}`}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function BackDisc({
  onPress,
  label,
}: {
  onPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-target min-w-target items-center justify-center rounded-pill bg-canvas active:opacity-80"
    >
      <ArrowLeft size={theme.icon.standard} color={color.text.primary} />
    </Pressable>
  );
}

/**
 * The store's sign over the line: back, the store's name, the step or booking under it, and the
 * store's photo in a medallion. `blank` stands in when the store could not load, `skeleton` while
 * it loads.
 */
export function BookingSign({
  title,
  sub,
  onBack,
  backLabel = 'Back',
  storeId,
  hasPhoto,
  variant = 'sign',
}: {
  title: string;
  sub: string;
  onBack: () => void;
  backLabel?: string;
  storeId?: number;
  hasPhoto?: boolean;
  variant?: 'sign' | 'blank' | 'skeleton';
}) {
  const fill =
    variant === 'sign'
      ? 'bg-action-shopper'
      : variant === 'blank'
        ? 'bg-photo-well'
        : 'bg-disabled-surface';
  const ink = variant === 'sign' ? 'text-canvas' : 'text-ink-primary';
  const subInk =
    variant === 'sign' ? 'text-accent-peach' : 'text-ink-secondary';
  return (
    <View
      accessibilityState={variant === 'skeleton' ? { busy: true } : undefined}
    >
      <View className={`flex-row items-center gap-3 px-4 pb-3 pt-1 ${fill}`}>
        <BackDisc onPress={onBack} label={backLabel} />
        {variant === 'skeleton' ? (
          <View className="min-w-0 flex-1 gap-2">
            <View className="h-5 w-3/4 rounded-control bg-border-progress-idle" />
            <View className="h-3 w-2/5 rounded-control bg-border-progress-idle" />
          </View>
        ) : (
          <View className="min-w-0 flex-1">
            <Text
              accessibilityRole="header"
              translate={false}
              className={`font-jakarta-extrabold type-auth-title ${ink}`}
            >
              {title}
            </Text>
            <Text className={`font-jakarta-semibold type-caption ${subInk}`}>
              {sub}
            </Text>
          </View>
        )}
        {variant === 'sign' && storeId ? (
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={copy('Store photo')}
            className="h-11 w-11 overflow-hidden rounded-pill border-2 border-accent-peach bg-photo-well"
          >
            <StorePhoto
              storeId={storeId}
              name={title}
              hasPhoto={hasPhoto}
              style={{ width: '100%', height: '100%' }}
              fallback={
                <View className="h-full w-full items-center justify-center">
                  <Storefront
                    size={theme.icon.medium}
                    color={color.action.shopper}
                  />
                </View>
              }
            />
          </View>
        ) : null}
      </View>
      <Valance className={fill} size={theme.space[6]} />
    </View>
  );
}

const STAMP = {
  hold: 'border-booking-scheduled text-booking-scheduled',
  bad: 'border-danger-foreground text-danger-ink',
  ok: 'border-success-foreground text-success-foreground',
  /** Closed with nothing owed either way: a cancelled top-up. */
  off: 'border-ink-secondary text-ink-secondary',
  /** A record the owner made: accepted, confirmed, recorded. Never a celebration. */
  ink: 'border-ink-primary text-ink-primary',
  /** The owner's own mark on a parcel: received. */
  act: 'border-action-owner text-ink-owner',
} as const;

/** A rubber stamp: a word in a ring, tilted. Never green for something still being checked. */
export function Stamp({
  label,
  tone,
  small = false,
  still = false,
}: {
  label: string;
  tone: keyof typeof STAMP;
  small?: boolean;
  /** Pressed without the landing motion, for a money outcome. */
  still?: boolean;
}) {
  const reduced = useReduceMotion() || still;
  const scale = useSharedValue(reduced ? 1 : 1.4);
  const opacity = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    scale.value = withTiming(1, {
      duration: theme.motion.navigation,
      easing: ease(),
    });
    opacity.value = withTiming(1, { duration: theme.motion.state });
  }, [reduced, scale, opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ rotate: small ? '-4deg' : '-8deg' }, { scale: scale.value }],
  }));
  const [ring, ink] = STAMP[tone].split(' ');
  return (
    <Animated.View
      className={`self-start rounded-card border-2 bg-surface ${small ? 'px-2 py-[2px]' : 'px-3 py-1'} ${ring}`}
      style={style}
    >
      <Text
        className={`font-jakarta-extrabold uppercase ${small ? 'type-metadata' : 'type-tag-word'} ${ink}`}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

/** A slip of paper taped at both corners, for a reason the shopper should keep reading. */
export function TapedSlip({ children }: { children: ReactNode }) {
  return (
    <View
      className="mx-2 mb-2 mt-4 gap-3 rounded-control bg-surface px-4 pb-5 pt-6"
      style={{
        boxShadow: theme.shadow.pinnedNote,
        transform: [{ rotate: '-1deg' }],
      }}
    >
      <Hidden className="absolute inset-0">
        {(['left', 'right'] as const).map((side) => (
          <View
            key={side}
            className="absolute bg-decor-tape"
            style={{
              top: -theme.space[2],
              [side]: theme.space[3],
              width: theme.space[16] + theme.space[2],
              height: theme.space[6],
              transform: [{ rotate: side === 'left' ? '-8deg' : '7deg' }],
            }}
          />
        ))}
      </Hidden>
      {children}
    </View>
  );
}

/** "Pinned at the store, not accepted yet": the parcels on the store's corkboard. */
export function Corkboard({
  count,
  caption,
}: {
  count: number;
  caption: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={
        count === 1
          ? copy('{{caption}}: 1 parcel', { caption })
          : copy('{{caption}}: {{count}} parcels', { caption, count })
      }
      className="gap-2 rounded-panel border-frame bg-decor-corkboard-surface px-3 pb-3 pt-5"
      style={{ borderColor: decor.corkboard.frame }}
    >
      <Hidden>
        <View className="flex-row flex-wrap justify-center gap-10 pb-3 pt-1">
          {Array.from({ length: count }, (_, i) => (
            <View
              key={i}
              className="items-center"
              style={{ transform: [{ rotate: i % 2 ? '4deg' : '-3deg' }] }}
            >
              <View className="z-10 -mb-2 h-3 w-3 rounded-pill bg-action-shopper" />
              <ParcelBox n={i + 1} />
            </View>
          ))}
        </View>
      </Hidden>
      <Text className="text-center font-jakarta-semibold text-ink-secondary type-caption">
        {caption}
      </Text>
    </View>
  );
}

/** A card hung from a string through a ringed hole: the big parcel tag, the QR ticket, the price tag. */
export function HungCard({
  children,
  ring = 'peach',
  className = '',
}: {
  children: ReactNode;
  ring?: 'peach' | 'reserved';
  className?: string;
}) {
  // The ring and the string sit on the outer box, after the card, so the string draws over the
  // card's top edge and ends inside the hole, as on the board.
  return (
    <View className="items-center pt-4">
      <View
        className={`w-full gap-2 rounded-panel bg-surface px-4 pb-4 pt-8 ${className || 'items-center'}`}
        style={{
          boxShadow: theme.shadow.pinnedNote,
          borderWidth: theme.border.focus,
          borderColor: ring === 'peach' ? color.accent.peach : kraft.top,
        }}
      >
        {children}
      </View>
      <Hidden
        className="absolute h-3 w-3 rounded-pill border-2 border-accent-peach bg-canvas"
        style={{
          top: theme.space[4] + theme.space[3],
          left: '50%',
          marginLeft: -theme.space[3] / 2,
        }}
      />
      <Hidden
        className="absolute top-0 bg-decor-string"
        style={{
          width: theme.border.focus,
          height: theme.space[8],
          left: '50%',
          marginLeft: -theme.border.focus / 2,
        }}
      />
    </View>
  );
}

/** One line of the store's price board, with a dotted leader to its amount. */
export function BoardLine({
  label,
  sub,
  amount,
  big = false,
  muted = false,
}: {
  label: string;
  sub?: string;
  amount: string;
  big?: boolean;
  muted?: boolean;
}) {
  return (
    <View className="flex-row items-end gap-2">
      <View className="min-w-0 shrink">
        <Text
          className={`font-jakarta-semibold type-caption ${muted ? 'text-ink-secondary' : 'text-ink-primary'}`}
        >
          {label}
        </Text>
        {sub ? (
          <Text className="text-ink-secondary type-metadata">{sub}</Text>
        ) : null}
      </View>
      <View className="mb-2 min-w-2 flex-1 border-b-2 border-dotted border-border-field" />
      <Text
        translate={false}
        className={`font-jakarta-extrabold ${big ? 'text-action-shopper type-screen-title' : muted ? 'text-ink-secondary type-card-title' : 'text-ink-primary type-card-title'}`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {amount}
      </Text>
    </View>
  );
}

/** The quote's reasons as words a shopper can act on; an unknown code gets the neutral line. */
const UNAVAILABLE: Record<string, string> = {
  owner_unavailable: 'The store owner can’t take bookings at the moment.',
  owner_inactive: 'The store owner can’t take bookings at the moment.',
  application_unapproved: 'This store isn’t open for bookings yet.',
  listing_inactive: 'This store isn’t taking bookings right now.',
  setup_incomplete: 'This store hasn’t finished setting up.',
  settings_unavailable: 'This store isn’t taking bookings right now.',
  capacity_full:
    'The store doesn’t have space for this many parcels at the moment.',
  payment_methods_unavailable:
    'The store has no way to take payment right now.',
  payment_method_unsupported: 'The store doesn’t take the payment you chose.',
  on_demand_service_fee_cash_unsupported:
    'On-Demand can’t be paid in cash before the store accepts.',
  on_demand_deferred_service_fee_must_be_cash:
    'With Deferred COD the service fee is paid in cash at the counter.',
  pre_scheduled_service_fee_cash_unsupported:
    'Pre-Scheduled can’t be paid in cash before the store accepts.',
  cash_cod_funding_unsupported: 'The store doesn’t take COD in cash.',
  on_demand_cash_cod_funding_unsupported: 'On-Demand can’t fund a COD in cash.',
  pre_scheduled_cash_cod_funding_unsupported:
    'Pre-Scheduled can’t fund a COD in cash.',
  digital_cod_provider_unsupported:
    'The store doesn’t take COD by the wallet you chose.',
  deferred_cod_requires_cod:
    'Deferred COD is only for a cash-on-delivery parcel.',
  deferred_cod_booking_type_unsupported: 'Deferred COD is only for On-Demand.',
  deferred_cod_disabled: 'The store doesn’t offer Deferred COD.',
  deferred_cod_limit_exceeded:
    'The COD is above the store’s Deferred COD limit.',
  parcel_credits_exhausted: 'The store can’t take more bookings right now.',
  deferred_cod_unresolved_default:
    'Deferred COD is off for you until an earlier one is settled.',
};
const UNAVAILABLE_FALLBACK = 'The store can’t take this booking as it is.';
export const unavailableCopy = (reasons: readonly string[]) => [
  ...new Set(reasons.map((r) => UNAVAILABLE[r] ?? UNAVAILABLE_FALLBACK)),
];

/** What an ended booking says, from its status, type and the server's reason code. */
export function endedCopy(
  b: Pick<
    Booking,
    'status' | 'booking_type' | 'cancellation_reason' | 'decision_reason'
  >,
  store: string,
) {
  if (b.status === 'declined')
    return {
      stamp: 'Declined',
      title: copy('{{store}} declined your request', { store }),
      quote: b.decision_reason || null,
      reason: b.decision_reason ? null : 'The store didn’t give a reason.',
    };
  if (b.status === 'expired')
    return {
      stamp: 'Expired',
      title: 'This request expired',
      quote: null,
      reason:
        b.booking_type === 'walk_in'
          ? 'Your booking QR expired before the store scanned it.'
          : 'The store didn’t answer in time.',
    };
  const reason = b.cancellation_reason ?? '';
  return {
    stamp: 'Cancelled',
    title:
      reason === 'payment_expired'
        ? 'This booking was cancelled'
        : 'This request was cancelled',
    quote: null,
    reason:
      reason === 'payment_expired'
        ? 'The payment window ended before a payment was confirmed.'
        : reason && !/^[a-z_]+$/.test(reason)
          ? reason
          : 'It was cancelled before it started.',
  };
}

/** "10:12 AM", Manila time. Intl rather than toLocaleString, which Hermes cannot format. */
export const manilaClock = (iso: string) =>
  new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));

/** What is left of a server window: "24:18" under an hour, "1h 58m" above it. */
export const countdown = (ms: number) =>
  ms >= 3600000
    ? `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`
    : `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export type StageTagText = {
  tone: StageTone;
  kicker: string;
  title?: string;
  clock?: string;
  sub?: string;
};

/**
 * The words on the current stage's tag, from the booking's own status and server times. `now` only
 * formats what is left of a server window; it never moves the status.
 */
export function stageTagText(
  b: Pick<
    Booking,
    | 'status'
    | 'booking_type'
    | 'response_deadline_at'
    | 'payment_due_at'
    | 'payment_correction_due_at'
    | 'payment_review_state'
    | 'declined_at'
    | 'cancelled_at'
    | 'expired_at'
  >,
  now: number,
  qrExpiresAt?: string | null,
): StageTagText {
  if (b.status === 'pending') {
    const storeTurn = copy('Accepted · store’s turn');
    if (b.booking_type === 'walk_in')
      return {
        tone: 'live',
        kicker: copy('Accepted · your turn'),
        title: copy('Show your QR at the counter'),
        sub: qrExpiresAt
          ? copy('Valid until {{time}}', { time: manilaClock(qrExpiresAt) })
          : undefined,
      };
    if (b.booking_type === 'on_demand' && b.response_deadline_at) {
      const left = Date.parse(b.response_deadline_at) - now;
      const at = manilaClock(b.response_deadline_at);
      return left > 0
        ? {
            tone: 'live',
            kicker: storeTurn,
            clock: countdown(left),
            sub: copy('Answers by {{time}}', { time: at }),
          }
        : {
            tone: 'live',
            kicker: storeTurn,
            title: copy('Window ended {{time}}', { time: at }),
            sub: copy('Not declined. Closing shortly.'),
          };
    }
    return {
      tone: 'live',
      kicker: storeTurn,
      title: copy('Waiting for the store'),
      sub: copy('No time limit'),
    };
  }
  if (b.status === 'payment_required') {
    if (b.payment_review_state?.is_paused)
      return {
        tone: 'live',
        kicker: copy('Paid · store’s turn'),
        title: copy('Store is checking'),
        sub: copy('Timer paused'),
      };
    const due = b.payment_correction_due_at ?? b.payment_due_at;
    if (!due)
      return {
        tone: 'live',
        kicker: copy('Paid · your turn'),
        title: copy('Pay the store'),
      };
    const left = Date.parse(due) - now;
    const at = manilaClock(due);
    if (left <= 0)
      return {
        tone: 'live',
        kicker: copy('Paid · window closed'),
        title: copy('Window closed {{time}}', { time: at }),
        sub: copy('Refresh to check'),
      };
    return {
      tone: 'live',
      kicker: copy('Paid · your turn'),
      clock: countdown(left),
      sub: b.payment_correction_due_at
        ? copy('Fix by {{time}}', { time: at })
        : copy('Pay by {{time}}', { time: at }),
    };
  }
  const ended = {
    declined: ['Declined', b.declined_at],
    cancelled: ['Cancelled', b.cancelled_at],
    expired: ['Expired', b.expired_at],
  }[b.status as 'declined' | 'cancelled' | 'expired'];
  if (ended)
    return {
      tone: 'ended',
      kicker: copy(ended[0]!),
      title: ended[1] ? manilaClock(ended[1]) : undefined,
    };
  return {
    tone: 'wait',
    kicker: copy('Loading'),
    title: copy('Getting the details'),
  };
}
