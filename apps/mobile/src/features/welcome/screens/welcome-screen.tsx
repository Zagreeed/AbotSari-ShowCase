import { useCompactAuth } from '@/features/auth/components/use-compact-auth';
import { Text } from '@/components/ui/app-text';
import { ShoppingBagOpen, Storefront } from 'phosphor-react-native';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Emblem, Swing } from '@/features/auth/components/auth-sign';
import { theme } from '@/theme/tokens';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { Bunting, DuoAwning } from '../duo-awning';

const LINES = [
  {
    Icon: ShoppingBagOpen,
    fill: 'bg-action-shopper',
    text: 'Book a trusted sari-sari store near you to receive and hold your parcels.',
  },
  {
    Icon: Storefront,
    fill: 'bg-action-owner',
    text: 'Hold parcels for your neighbors and earn from your store.',
  },
] as const;

/**
 * The shared entry before a role is picked: a two-colour awning strung with banderitas, the mark
 * hanging from it on a cream emblem, one statement, a line per actor and an amber "Get started".
 */
export function WelcomeScreen({ onGetStarted }: { onGetStarted: () => void }) {
  const compact = useCompactAuth();
  const { width, fontScale } = useWindowDimensions();
  const reduced = useReduceMotion();
  // Headline, the two lines, then the button rise in one after another under the swinging mark.
  const rise = (i: number) =>
    reduced
      ? undefined
      : FadeInDown.duration(theme.motion.enter).delay(
          theme.motion.state + i * theme.motion.feedback,
        );
  const awning = compact
    ? theme.layout.logoMarkLarge
    : theme.layout.logoMarkLarge * 2;
  return (
    <AppScreen testID="welcome-screen">
      <DuoAwning height={awning}>
        <Bunting />
        <View
          className="absolute inset-x-0 items-center"
          style={{ top: awning - theme.space[6] }}
        >
          <Swing>
            <Emblem size="hero" />
          </Swing>
        </View>
      </DuoAwning>
      {/* Clears the emblem's 88pt below the awning, less the valance, plus a gap. */}
      <View
        className="grow items-center justify-center gap-5 px-1 pb-2"
        style={{ paddingTop: theme.layout.logoMarkLarge - theme.space[5] }}
      >
        <Animated.View entering={rise(0)}>
          <Text
            accessibilityRole="header"
            className={`text-center text-ink-primary ${width / fontScale < 360 ? 'type-welcome-headline-narrow' : 'type-welcome-headline'}`}
          >
            Your neighborhood, within reach.
          </Text>
        </Animated.View>
        <View className="w-full max-w-reading gap-3">
          {LINES.map(({ Icon, fill, text }, i) => (
            <Animated.View
              key={fill}
              entering={rise(i + 1)}
              className="flex-row items-start gap-3"
            >
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className={`h-8 w-8 items-center justify-center rounded-pill ${fill}`}
              >
                <Icon
                  size={theme.icon.small}
                  color={theme.color.text.onAction}
                />
              </View>
              <Text className="min-w-0 flex-1 text-ink-secondary type-body-shopper">
                {text}
              </Text>
            </Animated.View>
          ))}
        </View>
      </View>
      <Animated.View entering={rise(3)} className="pb-2 pt-2">
        <AppButton
          label="Get started"
          variant="amber"
          arrow
          shape="panel"
          onPress={onGetStarted}
        />
      </Animated.View>
    </AppScreen>
  );
}
