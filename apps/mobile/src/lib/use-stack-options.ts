import { theme } from '@/theme/tokens';
import { useReduceMotion } from './use-reduce-motion';

/**
 * Native transitions keep navigation off the JS animation loop. The account pages slide like a
 * book (`ios_from_right`, Android only; iOS uses its own push), so back reads as going back.
 */
export function useStackOptions(variant?: 'auth') {
  const reduceMotion = useReduceMotion();
  return {
    headerShown: false,
    animation: reduceMotion
      ? 'none'
      : variant === 'auth'
        ? 'ios_from_right'
        : 'fade_from_bottom',
    // Android uses the native transition duration; this controls iOS.
    animationDuration: theme.motion.navigation,
    animationTypeForReplace: 'push',
    contentStyle: { backgroundColor: theme.color.background.canvas },
  } as const;
}
