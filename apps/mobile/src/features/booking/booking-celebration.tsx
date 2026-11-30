import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { Check, HourglassMedium } from 'phosphor-react-native';
import { theme } from '@/theme/tokens';

// lottie-react-native ships native code, so an older development APK cannot acquire it through a
// Metro reload. Animation is therefore treated as an enhancement throughout this file: the static
// mark and backdrop are the real UI and render identically whether or not Lottie ever loads.
//
// `CelebrationBoundary`, `useMotionReady` and `lazyLottie` are exported because the payment
// deadline pill needs the same three guarantees — deferred mount, reduced-motion opt-out and a
// static fallback when the native module is absent. They are the contract, not a convenience:
// anything that mounts Lottie has to go through all three.

const HERO = theme.layout.successMarkSize;
const RING = theme.layout.successRingSize;

/** Renders its fallback instead of crashing when the native Lottie view is missing or fails. */
export class CelebrationBoundary extends Component<
  PropsWithChildren<{ fallback: ReactNode }>,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * True once the route transition has finished, and never under reduced motion. Parsing the
 * compositions and inflating two native views inside the transition is the main jank risk on this
 * screen, so the mount waits it out. A timer rather than InteractionManager, which React Native
 * 0.86 deprecates, or requestIdleCallback, which is not present on every runtime.
 */
export function useMotionReady() {
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (reduced) return;
    const timer = setTimeout(() => setReady(true), theme.motion.navigation);
    return () => clearTimeout(timer);
  }, [reduced]);
  return ready;
}

// A fresh lazy wrapper per mount, so a failed native evaluation is never cached as a rejection.
// Inlined at each call site rather than shared through a hook, matching MapAttempt in map-boundary.
export const lazyLottie = () =>
  lazy(() =>
    Promise.resolve().then(
      // Native evaluation must stay behind this boundary.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      () => require('./booking-lottie') as typeof import('./booking-lottie'),
    ),
  );

/**
 * The two heroes this screen can show. Pending is not success and may not borrow its colours:
 * DESIGN_SYSTEM.md:63 requires the warning pair to carry a clock icon and an explicit label. The
 * hourglass is that icon; the heading and status pill are that label.
 */
const MARKS = {
  done: {
    Glyph: Check,
    halo: 'bg-success-surface',
    fill: 'bg-action-shopper',
    color: theme.color.text.onAction,
    lottie: 'check',
    testID: 'booking-check-animation',
  },
  waiting: {
    Glyph: HourglassMedium,
    halo: 'bg-warning-surface',
    fill: 'bg-booking-scheduled',
    color: theme.color.text.onAction,
    lottie: 'hourglass',
    testID: 'booking-hourglass-animation',
  },
} as const;

export type MarkKind = keyof typeof MARKS;

// booking-check.json paints its own halo, ring and circle, so the done hero is the composition and
// nothing else. The clock composition is a bare glyph, so the waiting hero has to draw those rings
// itself. Sized so the animated glyph lands near the static one, keeping the swap invisible.
const WAITING_GLYPH = theme.icon.large * 2;

/** Pale halo, white ring, tinted circle — the frame both the glyph and the animation sit inside. */
function MarkRings({
  kind,
  testID,
  children,
}: PropsWithChildren<{ kind: MarkKind; testID?: string }>) {
  const { halo, fill } = MARKS[kind];
  return (
    <View
      testID={testID}
      className={`items-center justify-center rounded-pill ${halo}`}
      style={{ width: HERO, height: HERO }}
    >
      <View
        className="items-center justify-center rounded-pill bg-surface"
        style={{ width: RING, height: RING }}
      >
        <View
          className={`items-center justify-center rounded-pill ${fill}`}
          style={{
            width: RING - theme.space[6],
            height: RING - theme.space[6],
          }}
        >
          {children}
        </View>
      </View>
    </View>
  );
}

/** The mark as plain views. The fallback whenever motion is off or Lottie is unavailable. */
function StaticMark({ kind }: { kind: MarkKind }) {
  const { Glyph, color } = MARKS[kind];
  return (
    <MarkRings kind={kind} testID={`booking-static-${kind}`}>
      <Glyph size={theme.icon.large} color={color} />
    </MarkRings>
  );
}

/**
 * The confirmation hero. `done` is a finished check that holds; `waiting` is an hourglass that
 * loops for as long as the booking is still waiting on a person.
 *
 * The static mark is the *fallback*, never a preview: showing a finished check for the length of
 * the route transition and then replacing it with one that draws itself from nothing read as a
 * flicker. The box holds its size throughout, so nothing shifts.
 */
export function SuccessMark({ kind = 'done' }: { kind?: MarkKind }) {
  const reduced = useReducedMotion();
  const ready = useMotionReady();
  const [BookingLottie] = useState(lazyLottie);
  const mark = MARKS[kind];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center"
      style={{ width: HERO, height: HERO }}
    >
      {reduced ? (
        <StaticMark kind={kind} />
      ) : ready ? (
        <CelebrationBoundary fallback={<StaticMark kind={kind} />}>
          <Suspense fallback={null}>
            {kind === 'waiting' ? (
              <MarkRings kind={kind}>
                <BookingLottie
                  kind={mark.lottie}
                  size={WAITING_GLYPH}
                  testID={mark.testID}
                />
              </MarkRings>
            ) : (
              <BookingLottie
                kind={mark.lottie}
                size={HERO}
                testID={mark.testID}
              />
            )}
          </Suspense>
        </CelebrationBoundary>
      ) : null}
    </View>
  );
}

/**
 * One-shot confetti behind the hero. Unmounts itself when the composition finishes so nothing keeps
 * drawing on an idle screen. Renders nothing at all under reduced motion or without Lottie.
 */
export function Confetti() {
  const ready = useMotionReady();
  const [BookingLottie] = useState(lazyLottie);
  const { width } = useWindowDimensions();
  const [done, setDone] = useState(false);
  if (!ready || done) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      className="absolute inset-x-0 items-center"
      // The composition is square and sized to the screen, so it is far taller than the hero it
      // sits behind. Pulling it up by half the difference puts its centre on the check's centre;
      // `top-0` left the burst starting half a screen too low.
      style={{ top: (HERO - width) / 2 }}
    >
      <CelebrationBoundary fallback={null}>
        <Suspense fallback={null}>
          <BookingLottie
            kind="confetti"
            size={width}
            onFinish={() => setDone(true)}
            testID="booking-confetti-animation"
          />
        </Suspense>
      </CelebrationBoundary>
    </View>
  );
}

// Soft decorative shapes from the confirmation design. Static views rather than a second Lottie:
// they never move, so animating them would cost a native view for nothing. These numbers are
// artwork geometry traced from the design, not layout spacing, so they are deliberately not on the
// space scale; nothing in the content column is positioned against them.
const BLOBS: {
  className: string;
  size: number;
  top: number;
  left?: number;
  right?: number;
}[] = [
  { className: 'bg-booking-celebrationSage', size: 140, top: -46, left: -54 },
  { className: 'bg-booking-celebrationCream', size: 120, top: -34, right: -40 },
  { className: 'bg-booking-mint', size: 76, top: 96, right: -26 },
  { className: 'bg-booking-celebrationCream', size: 92, top: 150, left: -38 },
  { className: 'bg-booking-celebrationSage', size: 54, top: 232, right: 24 },
  { className: 'bg-booking-urgentTint', size: 64, top: 206, left: 18 },
];

const BITS: {
  className: string;
  width: number;
  height: number;
  top: number;
  left?: number;
  right?: number;
  rotate: string;
}[] = [
  {
    className: 'bg-booking-urgent',
    width: 8,
    height: 8,
    top: 54,
    left: 24,
    rotate: '0deg',
  },
  {
    className: 'bg-accent-peach',
    width: 18,
    height: 7,
    top: 88,
    left: 58,
    rotate: '-38deg',
  },
  {
    className: 'bg-accent-amber',
    width: 8,
    height: 8,
    top: 76,
    right: 44,
    rotate: '0deg',
  },
  {
    className: 'bg-booking-walk',
    width: 20,
    height: 8,
    top: 178,
    right: 34,
    rotate: '42deg',
  },
];

/**
 * Full-bleed decorative backdrop for the confirmation screen. `celebrate={false}` keeps the soft
 * blobs, which are the page's artwork either way, and drops the scattered bits.
 */
export function CelebrationBackdrop({
  celebrate = true,
}: {
  celebrate?: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      className="absolute inset-0 overflow-hidden"
    >
      {BLOBS.map((blob, index) => (
        <View
          key={`blob-${index}`}
          className={`absolute rounded-pill opacity-60 ${blob.className}`}
          style={{
            width: blob.size,
            height: blob.size,
            top: blob.top,
            left: blob.left,
            right: blob.right,
          }}
        />
      ))}
      {/* The scattered bits read as frozen confetti, so they go with the motion, not the blobs —
          and with the confetti itself on a screen that is not celebrating. */}
      {reduced || !celebrate
        ? null
        : BITS.map((bit, index) => (
            <View
              key={`bit-${index}`}
              className={`absolute rounded-pill ${bit.className}`}
              style={{
                width: bit.width,
                height: bit.height,
                top: bit.top,
                left: bit.left,
                right: bit.right,
                transform: [{ rotate: bit.rotate }],
              }}
            />
          ))}
    </View>
  );
}
