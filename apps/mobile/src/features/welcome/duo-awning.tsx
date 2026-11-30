import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Polygon } from 'react-native-svg';
import { Awning } from '@/components/ui/valance';
import { useBleed } from '@/features/auth/components/auth-sign';
import { theme } from '@/theme/tokens';
import { useReduceMotion } from '@/lib/use-reduce-motion';

/** Welcome and Choose role belong to no actor yet, so their awning carries both colours. */
const STRIPES = [
  'bg-action-owner',
  'bg-photo-well',
  'bg-action-shopper',
  'bg-photo-well',
] as const;

export function DuoAwning({
  height,
  children,
}: {
  height: number;
  /** Laid over the awning: the hanging emblem, the bunting, a back button. */
  children?: ReactNode;
}) {
  const stripe = theme.space[6];
  const bleed = useBleed();
  return (
    <View className={bleed}>
      {/* Awning offsets stripes and scallops together, so each scallop ends its own stripe. */}
      <Awning classes={STRIPES} size={stripe} height={height} />
      {children}
    </View>
  );
}

/** One string of flags. It drops in, then sways a few times in the breeze and rests. */
function BuntingRow({
  index,
  still,
  children,
}: {
  index: number;
  still: boolean;
  children: ReactNode;
}) {
  const reduced = useReduceMotion() || still;
  const drop = useSharedValue(reduced ? 1 : 0);
  const breeze = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      drop.value = 1;
      breeze.value = 0;
      return;
    }
    const delay = theme.motion.feedback + index * theme.motion.feedback;
    drop.value = withDelay(
      delay,
      withTiming(1, { duration: theme.motion.navigation }),
    );
    // ponytail: a finite breeze (about 10s); loop it with focus-aware pausing if a constant sway is wanted.
    breeze.value = withDelay(
      delay + theme.motion.navigation + index * theme.motion.enter,
      withRepeat(
        withTiming(1, {
          duration: theme.motion.toast,
          easing: Easing.inOut(Easing.sin),
        }),
        4,
        true,
      ),
    );
    return () => {
      cancelAnimation(drop);
      cancelAnimation(breeze);
    };
  }, [reduced, index, drop, breeze]);
  // Only transform and opacity, about the string's top, so the ends stay on the awning.
  const style = useAnimatedStyle(() => ({
    opacity: drop.value,
    transform: [
      { translateY: (drop.value - 1) * theme.space[3] },
      { scaleY: 1 + breeze.value * 0.06 },
    ],
  }));
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { transformOrigin: 'top' }, style]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Banderitas: two sagging strings of triangle flags in both actors' colours. Decorative. `compact`
 * is the request-sent page's single string, pinned to the top of the page instead of under an awning.
 */
/** `still`: hung without the drop and breeze, beside a money outcome, where celebration is not allowed. */
export function Bunting({
  compact = false,
  still = false,
  colors = [
    theme.color.action.owner,
    theme.color.accent.peach,
    theme.color.action.shopper,
    theme.color.accent.amber,
  ],
}: {
  compact?: boolean;
  still?: boolean;
  /** The flags' colours in order. The owner's activation run leaves out green (nothing is green before handover). */
  colors?: string[];
}) {
  const W = 390;
  let n = 0;
  const rows = (
    compact
      ? ([[4, 30, 16]] as const)
      : ([
          [2, 44, 8],
          [24, 50, 25],
        ] as const)
  ).map(([y, sag, start], index) => {
    const flags: ReactNode[] = [];
    for (let x = start; x < W; x += 34) {
      const t = x / W;
      const py = y + 4 * sag * t * (1 - t);
      const angle = (Math.atan((4 * sag * (1 - 2 * t)) / W) * 180) / Math.PI;
      flags.push(
        <Polygon
          key={`f${y}-${x}`}
          points="-12,0 12,0 0,28"
          fill={colors[n++ % colors.length]}
          transform={`translate(${x} ${py}) rotate(${angle.toFixed(1)})`}
        />,
      );
    }
    return (
      <BuntingRow key={y} index={index} still={still}>
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${W} 124`}
          preserveAspectRatio="xMidYMin slice"
        >
          <Path
            d={`M0 ${y} Q ${W / 2} ${y + 2 * sag} ${W} ${y}`}
            fill="none"
            stroke={theme.color.decor.string}
            strokeWidth={theme.border.hairline * 1.5}
          />
          {flags}
        </Svg>
      </BuntingRow>
    );
  });
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`absolute inset-x-0 ${compact ? 'top-0' : 'top-full'}`}
      style={{
        height: compact ? theme.space[16] : theme.layout.logoMarkLarge,
      }}
    >
      {rows}
    </View>
  );
}
