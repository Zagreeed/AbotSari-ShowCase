import { copy } from '@/i18n/copy';
import { Text } from '@/components/ui/app-text';
import { ArrowRight, type IconProps } from 'phosphor-react-native';
import type { ComponentType } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type { AuthActor } from '@/features/auth/auth-types';
import { theme } from '@/theme/tokens';

type AppButtonProps = {
  label: string;
  onPress: () => void;
  actor?: AuthActor;
  /**
   * `tonal` is a filled but quiet action: it carries the weight of a full-width button
   * without competing with a `primary` one, for a repeatable, non-committal action such as
   * re-reading status. It is not for anything that moves money or custody.
   *
   * `destructive` is the danger-filled confirm of a decision the person has already been asked
   * about — the one place a solid red button is the primary action on screen.
   *
   * `sand` is the owner's quiet secondary on a white card or the canvas: a sand fill and edge with
   * ink text, so a second card's action does not read as loudly as the first card's primary.
   *
   * `amber` is the shared entry action on Welcome, before a role is picked: `accent.amber` with
   * ink text (8.1:1). It belongs to neither actor.
   */
  variant?:
    | 'primary'
    | 'secondary'
    | 'ghost'
    | 'tonal'
    | 'destructive'
    | 'sand'
    | 'amber';
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  /** The accessible name, when a short visible label needs a fuller one. */
  accessibilityLabel?: string;
  testID?: string;
  arrow?: boolean;
  /** Decorative leading glyph. It duplicates the label, so it stays out of the a11y tree. */
  icon?: ComponentType<IconProps>;
  shape?: 'pill' | 'panel';
  /** `compact` is for contextual actions beside content, not page CTAs. */
  size?: 'default' | 'compact';
  /**
   * Accent for a destructive action. It recolours the outline and the label; `primary` keeps its
   * fill, because a solid red CTA would outweigh the primary action standing beside it. A danger
   * tone never replaces the confirmation an irreversible action still needs.
   */
  tone?: 'default' | 'danger';
};
export function AppButton({
  label,
  onPress,
  actor = 'shopper',
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityHint,
  accessibilityLabel: name,
  testID,
  arrow = false,
  icon: Icon,
  shape = 'pill',
  size = 'default',
  tone = 'default',
}: AppButtonProps) {
  const blocked = disabled || loading;
  const owner = actor === 'store-owner';
  // Danger replaces the actor accent rather than sitting beside it: status meaning is
  // role-independent, so a destructive action reads the same for both actors.
  const danger = tone === 'danger';
  const filled = variant === 'primary' || variant === 'destructive';
  const sand = variant === 'sand' || variant === 'amber';
  const foreground = disabled
    ? theme.color.state.disabled.foreground
    : filled
      ? theme.color.text.onAction
      : sand
        ? theme.color.text.primary
        : danger
          ? theme.color.status.danger.foreground
          : owner
            ? theme.color.text.ownerAccent
            : theme.color.action.shopper;
  const textColor = disabled
    ? 'text-disabled-foreground'
    : filled
      ? 'text-ink-action'
      : sand
        ? 'text-ink-primary'
        : danger
          ? 'text-danger-foreground'
          : owner
            ? 'text-ink-owner'
            : 'text-action-shopper';
  const surface = disabled
    ? 'bg-disabled-surface'
    : variant === 'destructive'
      ? 'bg-danger-fill'
      : variant === 'primary'
        ? owner
          ? 'bg-action-owner'
          : 'bg-action-shopper active:bg-action-shopperPressed'
        : variant === 'amber'
          ? 'bg-accent-amber'
          : sand
            ? 'border border-border-sand-edge bg-sand-button'
            : variant === 'tonal'
              ? owner
                ? 'bg-tint-owner'
                : 'bg-booking-mint'
              : variant === 'secondary'
                ? danger
                  ? 'border border-danger-foreground'
                  : owner
                    ? 'border border-action-owner'
                    : 'border border-action-shopper'
                : 'bg-transparent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        loading
          ? copy('{{label}}, in progress', { label: copy(name ?? label) })
          : copy(name ?? label)
      }
      accessibilityHint={accessibilityHint}
      accessibilityState={{ busy: loading, disabled: blocked }}
      disabled={blocked}
      onPress={onPress}
      testID={testID}
      className={[
        'flex-row items-center justify-center gap-2 py-3 active:opacity-80',
        size === 'compact' ? 'shrink px-3' : 'w-full px-4',
        size === 'compact' || variant === 'ghost'
          ? 'min-h-target'
          : 'min-h-prominent',
        shape === 'pill' ? 'rounded-pill' : 'rounded-panel',
        surface,
      ].join(' ')}
    >
      {loading ? <ActivityIndicator color={foreground} /> : null}
      {Icon && !loading ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon color={foreground} size={theme.icon.medium} />
        </View>
      ) : null}
      <Text className={['shrink text-center type-label', textColor].join(' ')}>
        {label}
      </Text>
      {arrow && !loading ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <ArrowRight color={foreground} size={theme.icon.medium} />
        </View>
      ) : null}
    </Pressable>
  );
}
