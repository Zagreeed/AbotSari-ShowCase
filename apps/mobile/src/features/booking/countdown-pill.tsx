// The shared treatment for a server-issued deadline that is still running down. Both the payment
// window and the On-Demand store-response window use it, so the two reads the same way: the shopper
// should not have to learn a second visual language one screen later.
//
// Nothing here decides anything. The caller passes server fields; this file only formats what is
// left of them and draws how much of the window has gone.
import {
  Suspense,
  useState,
  type ComponentType,
  type PropsWithChildren,
} from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { type IconProps } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { theme } from '@/theme/tokens';
import { DecorIcon } from './booking-ui';
import {
  CelebrationBoundary,
  lazyLottie,
  useMotionReady,
} from './booking-celebration';
import { philippineTime } from './draft';

// The badge is a mark, not a control, so it takes the minimum-target size rather than an icon size:
// it has to read as the card's anchor at a glance without becoming tappable. The glyph inside it is
// one step down, so the composition's own dial sits inside the disc with a margin instead of
// butting against its edge. The ring sits in the next step up, which leaves an even gap around the
// disc without inventing a spacing value for it.
const DEADLINE_MARK = theme.target.minimum;
const DEADLINE_GLYPH = theme.icon.large;
const RING_SIZE = theme.target.prominent;
const RING_STROKE = theme.border.focus;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * The white disc the deadline state sits on, whatever is drawn inside it. It is shared so the
 * animated clock and every static icon occupy the same badge: the fallback has to be a complete
 * substitute, not a barer version of the same thing, and a card that changed shape when the
 * animation failed to load would announce the failure.
 */
function DeadlineBadge({ children }: PropsWithChildren) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="shrink-0 items-center justify-center rounded-pill bg-surface"
      style={{ width: DEADLINE_MARK, height: DEADLINE_MARK }}
    >
      {children}
    </View>
  );
}

/**
 * How much of the window is left, drawn as an arc around the badge. The fraction comes from two
 * server fields on the same record — the deadline and the moment the clock started — so the client
 * invents no window length of its own; a caller that cannot supply both passes no `fraction` and
 * gets the plain badge.
 *
 * It survives reduced motion, because it is information rather than decoration: it does not animate,
 * it simply redraws once a second with the countdown text beside it.
 */
function CountdownRing({
  fraction,
  color = theme.booking.color.urgent,
  children,
}: PropsWithChildren<{ fraction?: number; color?: string }>) {
  if (fraction === undefined) return <DeadlineBadge>{children}</DeadlineBadge>;
  const left = Math.min(1, Math.max(0, fraction));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="shrink-0 items-center justify-center"
      style={{ width: RING_SIZE, height: RING_SIZE }}
    >
      <Svg
        width={RING_SIZE}
        height={RING_SIZE}
        style={{ position: 'absolute' }}
        // Start the arc at twelve o'clock and drain clockwise, the way a person reads a clock face.
        viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
      >
        {/* The unfilled remainder, in the token the unselected radio ring already uses — the arc
            means nothing without a full circumference to read it against. `urgentTint` was 1.07:1
            on the warning surface, which is invisible; this is 1.34:1, faint by intent. The arc
            itself is 3.42:1 there, clearing the 3:1 a meaningful graphic needs. */}
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          stroke={theme.booking.color.radio}
          strokeWidth={RING_STROKE}
          fill="none"
        />
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          stroke={color}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - left)}
          fill="none"
          transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
        />
      </Svg>
      <DeadlineBadge>{children}</DeadlineBadge>
    </View>
  );
}

/**
 * The clock that turns while a window is open. It is the waiting-state exception in
 * DESIGN_SYSTEM.md, not decoration: it depicts a wait that is genuinely still happening and the
 * caller unmounts it the moment the window closes — the loop stops when the state does. It carries
 * no meaning of its own. The countdown text beside it says everything, which is why the whole badge
 * is out of the accessibility tree and why the static phosphor icon underneath is a complete
 * substitute rather than a degraded one.
 */
export function DeadlineClock({
  icon,
  fraction,
  ringColor,
  testID,
}: {
  icon: ComponentType<IconProps>;
  fraction?: number;
  /** The arc's ink; the stage tag draws it in the hold brown, never clay. */
  ringColor?: string;
  testID?: string;
}) {
  const reduced = useReducedMotion();
  const ready = useMotionReady();
  const [BookingLottie] = useState(lazyLottie);
  // The composition paints its own dial in `booking.color.urgent`, so the static clock is drawn in
  // the same colour rather than the card's ink: the two have to read as one mark.
  const still = (
    <DecorIcon
      icon={icon}
      size={theme.icon.large}
      color={theme.booking.color.urgent}
    />
  );
  return (
    <CountdownRing fraction={fraction} color={ringColor}>
      {reduced || !ready ? (
        still
      ) : (
        <CelebrationBoundary fallback={still}>
          <Suspense fallback={still}>
            <BookingLottie kind="clock" size={DEADLINE_GLYPH} testID={testID} />
          </Suspense>
        </CelebrationBoundary>
      )}
    </CountdownRing>
  );
}

export type CountdownTone = {
  /** Panel surface class, e.g. `bg-warning-surface`. */
  surface: string;
  /** Label text class, e.g. `text-warning-foreground`. */
  text: string;
  icon: ComponentType<IconProps>;
  label: string;
  /** Overrides the static glyph colour when the state is no longer a wait. */
  iconColor?: string;
};

/**
 * A server deadline, drawn. `running` decides whether the clock turns and the arc is drawn at all —
 * a closed or paused window is not a wait the person can act on, so it falls back to the static
 * icon that names the state.
 */
export function CountdownPill({
  tone,
  deadlineAt,
  startedAt,
  remaining,
  footnote,
  running,
  accessibilityLabel,
  clockTestID,
}: {
  tone: CountdownTone;
  /** The server's deadline, shown in full underneath the countdown. */
  deadlineAt: string;
  /** When the window opened. Without it the arc is omitted rather than guessed. */
  startedAt?: string | null;
  /**
   * Milliseconds left, from the caller's `useNow` tick. Passed in rather than read here so this
   * stays pure: reading the clock during render makes the arc jump whenever anything else
   * re-renders.
   */
  remaining: number;
  footnote: string;
  running: boolean;
  accessibilityLabel: string;
  clockTestID?: string;
}) {
  // NaN from a missing or unparseable `startedAt` fails `> 0` on its own, so the arc is simply
  // omitted rather than guessed.
  const span = startedAt
    ? Date.parse(deadlineAt) - Date.parse(startedAt)
    : Number.NaN;
  const fraction = running && span > 0 ? remaining / span : undefined;
  return (
    // One accessible node: a per-second live region would talk over everything else on the screen.
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      className={`flex-row items-center gap-3 rounded-panel p-4 ${tone.surface}`}
    >
      {running ? (
        <DeadlineClock
          icon={tone.icon}
          fraction={fraction}
          testID={clockTestID}
        />
      ) : (
        <DeadlineBadge>
          <DecorIcon
            icon={tone.icon}
            size={theme.icon.large}
            color={tone.iconColor ?? theme.color.text.primary}
          />
        </DeadlineBadge>
      )}
      <View className="min-w-0 flex-1 gap-1">
        <Text
          className={`font-jakarta-semibold text-section-title ${tone.text}`}
          // Countdowns are tabular: without it every digit change nudges the label sideways.
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {tone.label}
        </Text>
        <Text className="text-ink-secondary type-caption" translate={false}>
          {`${footnote} ${philippineTime(deadlineAt)}`}
        </Text>
      </View>
    </View>
  );
}
