import { copy } from '@/i18n/copy';
import { Text } from '@/components/ui/app-text';
import { Valance } from '@/components/ui/valance';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { useCompactAuth } from './use-compact-auth';
import {
  ArrowLeft,
  EnvelopeSimple,
  Key,
  LockSimple,
  type IconProps,
} from 'phosphor-react-native';
import { useEffect, type ComponentType, type ReactNode } from 'react';
import { Image, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { AuthActor } from '../auth-types';
import { theme } from '@/theme/tokens';

const mark = require('../../../../assets/abotsari-mark.png');

/**
 * The full-colour mark, bare. It is only ever placed on a light neutral ground (the cream canvas
 * or a cream emblem); on teal or rust one half of it disappears.
 */
export function BrandLogo({ large = false }: { large?: boolean }) {
  return (
    <Image
      accessible
      accessibilityRole="image"
      accessibilityLabel="AbotSari"
      source={mark}
      resizeMode="contain"
      className={large ? 'h-logo-large w-logo-large' : 'h-logo w-logo'}
    />
  );
}

const EMBLEM = {
  hero: ['h-logo-large w-logo-large', 'h-16 w-16'],
  sign: ['h-16 w-16', 'h-12 w-12'],
  compact: ['h-12 w-12', 'h-8 w-8'],
} as const;

/** The mark on a cream disc ringed in peach, so it can sit on a painted sign. */
export function Emblem({ size }: { size: keyof typeof EMBLEM }) {
  const [disc, logo] = EMBLEM[size];
  return (
    <View
      className={`${disc} items-center justify-center rounded-pill border-2 border-accent-peach bg-canvas`}
      style={{ boxShadow: theme.shadow.hangingTag }}
    >
      <Image
        accessible
        accessibilityRole="image"
        accessibilityLabel="AbotSari"
        source={mark}
        resizeMode="contain"
        className={logo}
      />
    </View>
  );
}

/** A cream disc, so the arrow reads on the sign as well as on the canvas. */
export function AuthBackButton({
  onPress,
  disabled = false,
}: {
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityState={{ disabled }}
      accessibilityRole="button"
      accessibilityLabel={copy('Go back')}
      onPress={onPress}
      className={[
        'h-target w-target items-center justify-center rounded-pill bg-canvas active:bg-photo-well',
        disabled ? 'opacity-60' : '',
      ].join(' ')}
    >
      <ArrowLeft color={theme.color.text.primary} size={theme.icon.standard} />
    </Pressable>
  );
}

/** The status-bar band above a sign, painted in the sign's colour. */
export const signInset = (actor: AuthActor) =>
  ({
    className:
      actor === 'store-owner' ? 'bg-action-owner' : 'bg-action-shopper',
    statusBar: 'light',
  }) as const;

/** Bleeds a band past the screen gutter, matching `AppScreen`'s px-4 / px-6. */
export function useBleed() {
  const { width } = useWindowDimensions();
  return width < theme.layout.wideGutterWidth ? '-mx-4' : '-mx-6';
}

/**
 * The title with its role word ("shopper", "store owner") painted peach, so the two look-alike
 * forms never get mixed up. Peach on owner orange is 3.36:1, enough only for this large word.
 */
function RoleTitle({
  actor,
  title,
  compact,
}: {
  actor: AuthActor;
  title: string;
  compact: boolean;
}) {
  const owner = actor === 'store-owner';
  const word = owner ? 'store owner' : 'shopper';
  const at = title.toLowerCase().indexOf(word);
  return (
    <Text
      accessibilityRole="header"
      className={[
        'font-jakarta-extrabold',
        compact ? 'text-auth-title' : 'text-display',
        owner ? 'text-ink-action' : 'text-canvas',
      ].join(' ')}
    >
      {at < 0 ? (
        title
      ) : (
        <>
          {title.slice(0, at)}
          <Text className="text-accent-peach">
            {title.slice(at, at + word.length)}
          </Text>
          {title.slice(at + word.length)}
        </>
      )}
    </Text>
  );
}

export type Hang = 'open' | 'mail' | 'key' | 'lock' | 'sachets';

/** Swings once from its string on entry; still under reduced motion. */
export function Swing({ children }: { children: ReactNode }) {
  const reduced = useReduceMotion();
  const angle = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    angle.value = withSequence(
      withTiming(10, { duration: 0 }),
      withTiming(-6, { duration: theme.motion.navigation }),
      withTiming(3, { duration: theme.motion.sheet }),
      withTiming(0, { duration: theme.motion.enter }),
    );
  }, [reduced, angle]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.value}deg` }],
  }));
  return (
    <Animated.View style={[{ transformOrigin: 'top' }, style]}>
      {children}
    </Animated.View>
  );
}

function StringLine({ long = false }: { long?: boolean }) {
  return (
    <View
      className={`self-center bg-decor-string ${long ? 'h-6' : 'h-4'}`}
      style={{ width: theme.border.focus }}
    />
  );
}

function Tag({
  className,
  big = false,
  children,
}: {
  className: string;
  big?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      className={[
        'items-center justify-center',
        big ? 'rounded-panel px-6 pb-4 pt-8' : 'rounded-card px-4 pb-2 pt-4',
        className,
      ].join(' ')}
      style={{ boxShadow: theme.shadow.hangingTag }}
    >
      <View className="absolute top-1 h-2 w-2 self-center rounded-pill bg-decor-string" />
      {children}
    </View>
  );
}

const SACHETS = [
  'bg-accent-amber',
  'bg-accent-peach',
  'ACTION',
  'TINT',
  'bg-accent-amber',
  'bg-accent-peach',
] as const;
const SACHET_TILT = [-4, 0, -4, 5, -4, 0];

function HangingItem({ actor, hang }: { actor: AuthActor; hang: Hang }) {
  const owner = actor === 'store-owner';
  const accent = owner
    ? theme.color.text.ownerAccent
    : theme.color.action.shopper;
  const edge = owner ? 'border-action-owner' : 'border-action-shopper';
  const icon = (
    Icon: ComponentType<IconProps>,
    size: number,
    color: string,
  ) => <Icon size={size} color={color} />;
  if (hang === 'sachets')
    return (
      <View className="absolute right-5 top-full mt-1 flex-row gap-2 border-t-2 border-decor-string pt-1">
        {SACHETS.map((fill, i) => (
          <Swing key={i}>
            <View
              className={[
                'h-8 w-6 overflow-hidden rounded-control',
                fill === 'ACTION'
                  ? owner
                    ? 'bg-action-owner'
                    : 'bg-action-shopper'
                  : fill === 'TINT'
                    ? owner
                      ? 'bg-tint-owner'
                      : 'bg-tint-shopper'
                    : fill,
              ].join(' ')}
              style={{ transform: [{ rotate: `${SACHET_TILT[i]}deg` }] }}
            >
              <View className="mt-3 h-2 bg-surface opacity-60" />
            </View>
          </Swing>
        ))}
      </View>
    );
  if (hang === 'key' || hang === 'lock')
    return (
      <View className="items-center">
        <Swing>
          <StringLine long />
          {hang === 'key' ? (
            <Tag big className="bg-accent-amber">
              {icon(Key, theme.icon.large, theme.color.text.primary)}
            </Tag>
          ) : (
            <Tag big className={`border-2 bg-canvas ${edge}`}>
              {icon(LockSimple, theme.icon.large, accent)}
            </Tag>
          )}
        </Swing>
      </View>
    );
  return (
    <View className="absolute right-6 top-full">
      <Swing>
        <StringLine />
        {hang === 'open' ? (
          <Tag className={`border-2 bg-canvas ${edge}`}>
            <Text
              translate={false}
              className={`font-jakarta-extrabold text-body-shopper ${owner ? 'text-ink-owner' : 'text-action-shopper'}`}
            >
              Bukas
            </Text>
          </Tag>
        ) : (
          <Tag className="bg-accent-peach">
            {icon(
              EnvelopeSimple,
              theme.icon.standard,
              theme.color.text.primary,
            )}
          </Tag>
        )}
      </Swing>
    </View>
  );
}

type Props = {
  actor: AuthActor;
  title: string;
  subtitle: string;
  /** No back (verify): the emblem leads the lettering on one row. */
  onBack?: () => void;
  disabled?: boolean;
  /** Long forms always use the compact strip; others collapse to it at large text. */
  compact?: boolean;
  hang?: Hang;
  /** A new value swings the hanging item again, as if the sign were bumped (a failed submit). */
  nudge?: string;
};

/** The actor's painted sign heading an account page, with its valance and hanging item. */
export function AuthSign({
  actor,
  title,
  subtitle,
  onBack,
  disabled = false,
  compact: forced = false,
  hang,
  nudge,
}: Props) {
  const bleed = useBleed();
  const compact = useCompactAuth() || forced;
  const owner = actor === 'store-owner';
  const fill = owner ? 'bg-action-owner' : 'bg-action-shopper';
  const lettering = (
    <View className="min-w-0 flex-1 gap-1">
      <RoleTitle actor={actor} title={title} compact={compact} />
      <Text
        className={[
          compact ? 'type-caption' : 'font-jakarta-semibold text-body-owner',
          owner ? 'text-ink-action' : 'text-accent-peach',
        ].join(' ')}
      >
        {subtitle}
      </Text>
    </View>
  );
  return (
    <View
      className={[
        bleed,
        hang === 'key' || hang === 'lock' ? 'mb-2' : hang ? 'mb-12' : 'mb-2',
      ].join(' ')}
    >
      <View
        className={`${fill} ${compact ? 'gap-2 pb-3' : 'gap-3 pb-4'} px-4 pt-1`}
      >
        {onBack ? (
          <>
            <View className="min-h-target flex-row items-center justify-between gap-3">
              <AuthBackButton onPress={onBack} disabled={disabled} />
              <Emblem size={compact ? 'compact' : 'sign'} />
            </View>
            {lettering}
          </>
        ) : (
          <View className="flex-row items-center gap-3 pt-3">
            <Emblem size={compact ? 'compact' : 'sign'} />
            {lettering}
          </View>
        )}
      </View>
      <Valance className={fill} size={theme.space[6]} />
      {hang ? <HangingItem key={nudge} actor={actor} hang={hang} /> : null}
    </View>
  );
}
