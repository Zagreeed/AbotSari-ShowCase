import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * The platform's reduce-motion setting, read from the OS rather than from an animation library,
 * so it is available to any screen without one. It starts `true`: motion is added once the
 * setting has actually been read, never before, and a setting that cannot be read stays off.
 */
export function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        changed = true;
        setReduceMotion(enabled);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active && !changed) setReduceMotion(enabled);
      })
      .catch(() => {
        /* Keep motion disabled if the setting cannot be read. */
      });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduceMotion;
}
