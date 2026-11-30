import { Text } from '@/components/ui/app-text';
import { ArrowRight, ShoppingBagOpen, Storefront } from 'phosphor-react-native';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AppScreen } from '@/components/ui/app-screen';
import { Valance } from '@/components/ui/valance';
import {
  AuthBackButton,
  Emblem,
  Swing,
} from '@/features/auth/components/auth-sign';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import type { AuthActor } from '@/features/auth/auth-types';
import { theme } from '@/theme/tokens';
import { DuoAwning } from '../duo-awning';

const roles = {
  shopper: {
    Icon: ShoppingBagOpen,
    title: 'Shopper',
    action: 'Continue as shopper',
    description:
      'Find a nearby store to receive your parcels, then pick them up when it suits you.',
  },
  'store-owner': {
    Icon: Storefront,
    title: 'Store owner',
    action: 'Continue as store owner',
    description: 'Hold parcels for your neighbors and earn from your store.',
  },
} as const;

/**
 * Two mini storefronts, each one card and one press: the whole card is the target. The sign carries
 * the role's colour; its lettering is white on owner orange (4.8:1) and cream on teal.
 */
export function ChooseRoleScreen({
  onChoose,
  onBack,
}: {
  onChoose: (actor: AuthActor) => void;
  onBack: () => void;
}) {
  const awning = theme.space[16];
  const reduced = useReduceMotion();
  return (
    <AppScreen testID="choose-role-screen">
      <DuoAwning height={awning}>
        <View className="absolute left-4 top-3">
          <AuthBackButton onPress={onBack} />
        </View>
        <View
          className="absolute inset-x-0 items-center"
          style={{ top: awning - theme.space[6] }}
        >
          <Swing>
            <Emblem size="sign" />
          </Swing>
        </View>
      </DuoAwning>
      <View className="items-center gap-2 pb-6 pt-16">
        <Text
          accessibilityRole="header"
          className="text-center font-jakarta-extrabold text-display text-ink-primary"
        >
          Choose your role
        </Text>
        <Text className="text-center text-ink-secondary type-body-shopper">
          Select the experience that fits you best.
        </Text>
      </View>
      <View className="gap-4 pb-2">
        {(['shopper', 'store-owner'] as const).map((actor, i) => {
          const owner = actor === 'store-owner';
          const fill = owner ? 'bg-action-owner' : 'bg-action-shopper';
          const accent = owner
            ? theme.color.text.ownerAccent
            : theme.color.action.shopper;
          const { Icon, title, action, description } = roles[actor];
          return (
            <Animated.View
              key={actor}
              entering={
                reduced
                  ? undefined
                  : FadeInDown.duration(theme.motion.enter).delay(
                      theme.motion.state + i * theme.motion.feedback,
                    )
              }
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={action}
                accessibilityHint={description}
                onPress={() => onChoose(actor)}
                className="overflow-hidden rounded-panel bg-surface active:opacity-90"
                style={{ boxShadow: theme.shadow.hangingTag }}
              >
                <View className={`flex-row items-center gap-3 p-4 ${fill}`}>
                  <View className="h-12 w-12 items-center justify-center rounded-pill border-2 border-accent-peach bg-canvas">
                    <Icon
                      size={theme.icon.standard}
                      color={
                        owner
                          ? theme.color.action.owner
                          : theme.color.action.shopper
                      }
                    />
                  </View>
                  <Text
                    className={`min-w-0 flex-1 font-jakarta-extrabold text-screen-title ${owner ? 'text-ink-action' : 'text-canvas'}`}
                  >
                    {title}
                  </Text>
                </View>
                <Valance className={fill} size={theme.space[6]} />
                <View className="gap-3 px-4 pb-4 pt-3">
                  <Text className="text-ink-secondary type-body-shopper">
                    {description}
                  </Text>
                  <View className="flex-row items-center gap-2">
                    <Text
                      className={`font-jakarta-bold text-body-owner ${owner ? 'text-ink-owner' : 'text-action-shopper'}`}
                    >
                      {action}
                    </Text>
                    <ArrowRight size={theme.icon.medium} color={accent} />
                  </View>
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </AppScreen>
  );
}
