import { Text } from '@/components/ui/app-text';
import type { PropsWithChildren } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { ShieldCheck } from 'phosphor-react-native';
import type { AuthActor } from '../auth-types';
import { theme } from '@/theme/tokens';

/**
 * The form column. It sits straight on the cream canvas: the white fields give the form its
 * structure, so a card around them would only be a second, competing frame. It rises in just
 * after the sign, while the hanging item swings.
 */
export function AuthPanel({
  children,
  onLayout,
}: {
  actor: AuthActor;
  verification?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
} & PropsWithChildren) {
  const reduced = useReduceMotion();
  return (
    <Animated.View
      onLayout={onLayout}
      className="gap-4"
      entering={
        reduced
          ? undefined
          : FadeInDown.duration(theme.motion.enter).delay(theme.motion.feedback)
      }
    >
      {children}
    </Animated.View>
  );
}
/** A quiet line under the form: a shield in the actor's colour and what verification means. */
export function TrustNote({
  actor,
  children,
}: { actor: AuthActor } & PropsWithChildren) {
  return (
    <View className="flex-row items-center gap-2">
      <ShieldCheck
        size={theme.icon.medium}
        color={
          actor === 'store-owner'
            ? theme.color.text.ownerAccent
            : theme.color.action.shopper
        }
      />
      <Text className="flex-1 text-ink-secondary type-caption">{children}</Text>
    </View>
  );
}
