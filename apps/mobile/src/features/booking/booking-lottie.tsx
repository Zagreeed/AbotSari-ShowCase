// This module must only be loaded through booking-celebration's lazy boundary. A top-level import
// anywhere else puts native Lottie evaluation back into Expo Router's initial route scan.
import { useEffect, useRef } from 'react';
import LottieView from 'lottie-react-native';

// Metro resolves Lottie JSON as a module, so no assetExts entry is needed.
const CHECK = require('../../../assets/lottie/booking-check.json');
const CONFETTI = require('../../../assets/lottie/booking-confetti.json');
const HOURGLASS = require('../../../assets/lottie/booking-hourglass.json');
const CLOCK = require('../../../assets/lottie/payment-clock.json');
const WARNING = require('../../../assets/lottie/warning-status.json');
const SOURCES = {
  check: CHECK,
  confetti: CONFETTI,
  hourglass: HOURGLASS,
  clock: CLOCK,
  warning: WARNING,
};
// The compositions that depict a wait still happening. They loop because the loop is the
// information: the caller unmounts them when the server says the state has moved.
const LOOPING: (keyof typeof SOURCES)[] = ['hourglass', 'clock'];

// Playback tuning per composition. 1x is too quick to register on a phone — except for the
// warning mark, which plays inside a notice that dismisses itself and has to finish first.
const SPEED: Record<keyof typeof SOURCES, number> = {
  check: 0.6,
  confetti: 0.6,
  hourglass: 0.6,
  clock: 0.6,
  warning: 1,
};
// booking-check.json fades all of its layers to zero over frames 50-62, so its final frame is
// blank. Playing only to frame 50 stops on the completed mark and holds it there.
const CHECK_HOLD_FRAME = 50;

/**
 * Every composition is square, so the container matches them exactly. That is the precondition for
 * raising renderMode to HARDWARE later without the bounds mismatch that mis-renders hardware layers.
 */
export default function BookingLottie({
  kind,
  size,
  onFinish,
  testID,
}: {
  kind: keyof typeof SOURCES;
  size: number;
  onFinish?: () => void;
  testID?: string;
}) {
  const check = kind === 'check';
  const waiting = LOOPING.includes(kind);
  const ref = useRef<LottieView>(null);
  // The check is driven rather than autoplayed, so it can stop short of its own fade-out.
  useEffect(() => {
    if (check) ref.current?.play(0, CHECK_HOLD_FRAME);
  }, [check]);
  return (
    <LottieView
      ref={ref}
      testID={testID}
      source={SOURCES[kind]}
      autoPlay={!check}
      loop={waiting}
      speed={SPEED[kind]}
      style={{ width: size, height: size }}
      onAnimationFinish={onFinish}
      onAnimationFailure={onFinish}
    />
  );
}
