import { type ComponentType } from 'react';
import { Pressable, type PressableProps, View } from 'react-native';
import type { IconProps } from 'phosphor-react-native';
import { Check, X } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { Availability } from './types';

/**
 * Floating chrome sits on the map, where `map.color.border` only reaches 1.76:1
 * against the map ground. Elevation carries the boundary instead.
 */
export function elevation(shadow: {
  offsetY: number;
  blur: number;
  opacity: number;
}) {
  const alpha = Math.round(shadow.opacity * 255)
    .toString(16)
    .padStart(2, '0');
  return {
    boxShadow: [
      {
        offsetX: 0,
        offsetY: shadow.offsetY,
        blurRadius: shadow.blur,
        color: theme.color.overlay.shadow + alpha,
      },
    ],
  };
}

/**
 * The availability table every discovery surface reads: `is_bookable` mapped to one Filipino word,
 * its English meaning, a colour and a glyph. Filters, stalls, rows and pins all use it.
 */
export const AVAILABILITY = {
  Available: {
    word: 'Bukas',
    en: 'Available',
    door: 'open',
    ink: theme.color.status.success.foreground,
    edge: 'border-success-foreground',
    fill: 'bg-success-foreground',
    text: 'text-success-foreground',
    Glyph: Check,
  },
  Unavailable: {
    word: 'Sarado',
    en: 'Unavailable',
    door: 'closed',
    ink: theme.color.status.danger.foreground,
    edge: 'border-danger-foreground',
    fill: 'bg-danger-foreground',
    text: 'text-danger-foreground',
    Glyph: X,
  },
} as const satisfies Record<Availability, unknown>;

/**
 * The map filter: two little door signs hanging under the search bar. A chosen one is filled in
 * its status colour and shows a check, so the state is never colour alone.
 */
export function AvailabilityFilters({
  filters,
  onToggle,
}: {
  filters: Availability[];
  onToggle: (status: Availability) => void;
}) {
  return (
    <View className="flex-row flex-wrap items-start gap-3 pl-6">
      {(['Available', 'Unavailable'] as const).map((status, i) => {
        const on = filters.includes(status);
        const look = AVAILABILITY[status];
        return (
          <View key={status} className="items-center">
            <View
              className="h-4 bg-decor-string"
              style={{ width: theme.border.focus }}
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={copy('{{word}}, {{en}}', {
                word: look.word,
                en: copy(look.en),
              })}
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(status)}
              testID={`filter-${status}`}
              className={`min-h-target items-center rounded-card border-2 px-3 pb-1 pt-3 active:opacity-80 ${look.edge} ${on ? look.fill : 'bg-canvas'}`}
              style={{
                minWidth: theme.space[12] * 2,
                boxShadow: theme.shadow.hangingTag,
                transform: [{ rotate: i ? '2deg' : '-3deg' }],
              }}
            >
              <View
                className={`absolute top-1 h-2 w-2 rounded-pill ${on ? 'bg-surface' : 'bg-decor-string'}`}
              />
              <View className="flex-row items-center gap-1">
                {on ? (
                  <Check
                    size={theme.icon.small}
                    weight="bold"
                    color={theme.color.text.onAction}
                  />
                ) : null}
                <Text
                  translate={false}
                  className={`type-tag-word ${on ? 'text-ink-action' : look.text}`}
                >
                  {look.word}
                </Text>
              </View>
              <Text
                className={`type-metadata ${on ? 'text-ink-action' : 'text-ink-secondary'}`}
              >
                {copy(look.en)}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

export function distanceLabel(km: number) {
  return km < 1
    ? copy('{{distance}} m', { distance: Math.round((km * 1000) / 10) * 10 })
    : copy('{{distance}} km', {
        distance: km.toLocaleString('en-PH', { maximumFractionDigits: 1 }),
      });
}
export function IconButton({
  icon: Icon,
  label,
  compact = false,
  ...props
}: PressableProps & {
  icon: ComponentType<IconProps>;
  label: string;
  compact?: boolean;
}) {
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={copy(label)}
      className="min-h-target min-w-target items-center justify-center active:opacity-70"
    >
      <View
        className="items-center justify-center rounded-pill bg-surface"
        style={{
          width: compact ? theme.space[8] : theme.target.minimum,
          height: compact ? theme.space[8] : theme.target.minimum,
          ...elevation(theme.map.shadow.navigation),
        }}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <Icon
          size={compact ? theme.icon.small : theme.icon.medium}
          color={theme.map.color.teal}
        />
      </View>
    </Pressable>
  );
}
/** The status as its word and glyph, in its colour: "✓ Bukas" or "✕ Sarado". */
export function StatusWord({
  status,
  english = false,
}: {
  status: Availability;
  /** The English word instead ("Available"), where a row already explains the store. */
  english?: boolean;
}) {
  const look = AVAILABILITY[status];
  return (
    <View className="flex-row items-center gap-1">
      <look.Glyph size={theme.icon.small} weight="bold" color={look.ink} />
      <Text translate={false} className={`type-label ${look.text}`}>
        {english ? copy(look.en) : look.word}
      </Text>
    </View>
  );
}
