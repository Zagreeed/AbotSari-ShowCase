import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Path,
  Rect,
} from 'react-native-svg';
import { Check, Storefront, X } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';
import { elevation } from './discovery-ui';
import type { Availability } from './types';

const L = theme.map.layout;
const ART_W = L.pinArtWidth;
const ART_H = L.pinArtHeight;
const TIP_X = L.pinTipX;
const TIP_Y = L.pinTipY;
/** The head's centre and radius in the 64 × 84 artwork; the tail runs from it to the tip. */
const HEAD_Y = 30;
const HEAD_R = 26.5;
const STROKE = L.markerStroke;

/** The status a pin carries: its fill and its badge glyph, so colour is never the only signal. */
const tone = {
  Available: {
    fill: theme.map.color.teal,
    badge: theme.map.color.teal,
    Glyph: Check,
  },
  Unavailable: {
    fill: theme.color.capacity.freeBorder,
    badge: theme.color.status.danger.foreground,
    Glyph: X,
  },
} satisfies Record<Availability, unknown>;

/** A teardrop: a circle whose two tangents meet at the tip. One path, one continuous outline. */
function tear(cx: number, cy: number, r: number, tip: number) {
  const b = Math.acos(r / (tip - cy));
  const dx = r * Math.sin(b);
  const y = cy + r * Math.cos(b);
  return `M${cx - dx} ${y}A${r} ${r} 0 1 1 ${cx + dx} ${y}L${cx} ${tip}Z`;
}
const PIN = tear(TIP_X, HEAD_Y, HEAD_R, TIP_Y);

/**
 * The marker's own anchor: MapLibre puts the box's bottom centre on the coordinate, and this
 * offset lowers the box so the pin's tip (not the artwork's bottom edge) lands there instead.
 */
export function pinOffset(selected: boolean): [number, number] {
  const height = selected ? L.pinSelectedHeight : L.pinHeight;
  return [0, ((ART_H - TIP_Y) / ART_H) * height];
}
/** The dot is anchored at the centre of its mat, a little below the box's centre. */
export const dotOffset: [number, number] = [
  0,
  -(L.dotAnchorY - L.dotHeight / 2),
];

/**
 * The pin is drawn at its close-up size and only ever scaled down, so the SVG never blurs. The
 * selected pin stops shrinking early so its name chip stays readable.
 */
export function markerScale(zoom: number, selected: boolean) {
  'worklet';
  // Linear between zoom 12 (0.55), the default 15.5 (0.85) and 18 (1), clamped outside.
  const z = Math.min(Math.max(zoom, 12), 18);
  const scale =
    z < 15.5 ? 0.55 + ((z - 12) / 3.5) * 0.3 : 0.85 + ((z - 15.5) / 2.5) * 0.15;
  return selected ? Math.max(scale, 0.85) : scale;
}

/** The awning across the head: cream stripes, then a scalloped edge. Clipped to the head. */
function Awning({ fill, clip }: { fill: string; clip: string }) {
  const cream = theme.color.background.canvas;
  const stripes = [];
  for (let x = 4, i = 0; x < 60; x += 8, i++)
    if (i % 2)
      stripes.push(
        <Rect key={x} x={x} y={0} width={8} height={17} fill={cream} />,
      );
  const scallops = [];
  for (let x = 8, i = 0; x < 60; x += 8, i++)
    scallops.push(
      <Circle key={x} cx={x} cy={17} r={4} fill={i % 2 ? cream : fill} />,
    );
  return (
    <G clipPath={`url(#${clip})`}>
      {stripes}
      {scallops}
    </G>
  );
}

/**
 * The store pin stands: an awning-capped drop with a ground shadow at its tip, drawn above the
 * shopper's flat location dot. Its tip is the store's coordinate (see `pinOffset`).
 */
// Memoised: a refetch hands back equal props, and redrawing a marker view makes it flash.
export const StoreMarker = memo(function StoreMarker({
  id,
  name,
  availability,
  selected,
  zoom,
}: {
  id: string;
  name: string;
  availability: Availability;
  selected: boolean;
  /** The map's live zoom. A shared value, so pinching rescales without re-rendering. */
  zoom: SharedValue<number>;
}) {
  const { fill, badge, Glyph } = tone[availability] ?? tone.Unavailable;
  const width = selected ? L.pinSelectedWidth : L.pinWidth;
  const height = selected ? L.pinSelectedHeight : L.pinHeight;
  const k = width / ART_W;
  const ground = 11 / L.groundEllipseRatio;
  const clip = `pin-head-${id}`;
  const scaled = useAnimatedStyle(() => ({
    transform: [{ scale: markerScale(zoom.value, selected) }],
  }));
  return (
    // Scaled about the tip, so the pin keeps standing on the store's coordinate.
    <Animated.View
      collapsable={false}
      className="items-center"
      style={[{ transformOrigin: 'bottom' }, scaled]}
    >
      {selected && (
        <View
          className="mb-1 rounded-pill bg-map-teal px-3 py-1"
          style={elevation(theme.map.shadow.card)}
        >
          <Text
            className="font-jakarta-semibold text-metadata text-ink-action"
            translate={false}
          >
            {name}
          </Text>
        </View>
      )}
      <View style={{ width, height }}>
        <Svg width={width} height={height} viewBox={`0 0 ${ART_W} ${ART_H}`}>
          <Defs>
            <ClipPath id={clip}>
              <Circle cx={TIP_X} cy={HEAD_Y} r={HEAD_R - 1.5} />
            </ClipPath>
          </Defs>
          <Ellipse
            cx={TIP_X}
            cy={TIP_Y}
            rx={11}
            ry={ground}
            fill={theme.color.overlay.shadow}
            fillOpacity={0.3}
          />
          {selected && (
            <Ellipse
              cx={TIP_X}
              cy={TIP_Y}
              rx={21}
              ry={21 / L.groundEllipseRatio}
              fill="none"
              stroke={fill}
              strokeWidth={2.5}
            />
          )}
          {/* No boxShadow: it follows the view's rectangle. The shadow is the pin's own shape. */}
          <Path
            d={PIN}
            fill={theme.color.overlay.shadow}
            fillOpacity={theme.map.shadow.navigation.opacity}
            translateY={theme.map.shadow.card.offsetY}
          />
          <Path
            d={PIN}
            fill={fill}
            stroke={theme.color.surface.default}
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
          <Awning fill={fill} clip={clip} />
          <Circle cx={51} cy={11} r={10} fill={theme.color.surface.default} />
        </Svg>
        <View
          className="absolute items-center justify-center"
          style={{
            left: (TIP_X - 9) * k,
            top: (37 - 9) * k,
            width: 18 * k,
            height: 18 * k,
          }}
        >
          <Storefront
            weight="fill"
            size={18 * k}
            color={theme.color.text.onAction}
          />
        </View>
        <View
          className="absolute items-center justify-center"
          style={{ left: 41 * k, top: 1 * k, width: 20 * k, height: 20 * k }}
        >
          <Glyph size={12 * k} weight="bold" color={badge} />
        </View>
      </View>
    </Animated.View>
  );
});

/**
 * The shopper's location lies flat: an ink core on a peach mat, foreshortened like the pin's ground
 * shadow and outside the status palette, so it never reads as a store. One slow ripple crosses the
 * mat; it stops under reduced motion.
 */
export function LocationDot() {
  const reduced = useReduceMotion();
  const ripple = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      ripple.value = 0;
      return;
    }
    ripple.value = withRepeat(
      withTiming(1, {
        duration: theme.motion.ripple,
        easing: Easing.bezier(0.2, 0.6, 0.3, 1),
      }),
      -1,
    );
  }, [reduced, ripple]);
  const ring = useAnimatedStyle(() => ({
    opacity: 1 - ripple.value,
    transform: [
      { scaleX: 1 + ripple.value * 0.9 },
      { scaleY: 1 + ripple.value * 0.9 },
    ],
  }));
  const w = L.dotWidth;
  const h = L.dotHeight;
  const ink = theme.color.text.primary;
  return (
    <View style={{ width: w, height: h }} pointerEvents="none">
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <Ellipse
          cx={L.dotAnchorX}
          cy={L.dotAnchorY}
          rx={26}
          ry={26 / L.groundEllipseRatio}
          fill={theme.color.accent.peach}
          fillOpacity={0.7}
          stroke={theme.map.color.locationMatEdge}
          strokeWidth={1}
        />
      </Svg>
      {reduced ? null : (
        <Animated.View
          className="absolute inset-0"
          style={[
            { transformOrigin: `${L.dotAnchorX}px ${L.dotAnchorY}px` },
            ring,
          ]}
        >
          <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
            <Ellipse
              cx={L.dotAnchorX}
              cy={L.dotAnchorY}
              rx={13}
              ry={13 / L.groundEllipseRatio}
              fill="none"
              stroke={ink}
              strokeOpacity={0.45}
              strokeWidth={1.5}
            />
          </Svg>
        </Animated.View>
      )}
      <View className="absolute inset-0">
        <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
          <Circle
            cx={L.dotAnchorX}
            cy={17}
            r={7}
            fill={ink}
            stroke={theme.color.surface.default}
            strokeWidth={2.5}
          />
        </Svg>
      </View>
    </View>
  );
}
