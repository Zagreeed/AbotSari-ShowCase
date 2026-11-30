import { useEffect, useState, type ComponentType, type RefObject } from 'react';
import {
  Pressable,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import type { IconProps } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { elevation } from './discovery-ui';

export type ShopperDestinationKey = 'home' | 'bookings' | 'alerts' | 'profile';
export type ShopperDestination = {
  key: ShopperDestinationKey;
  label: string;
  Icon: ComponentType<IconProps>;
  /** Omitted for a destination that is not built yet; it renders disabled. */
  onPress?: () => void;
  /** Explains why a disabled destination cannot be opened. */
  unavailableHint?: string;
  /** The server's unread count: named in the label, and a dot while the page isn't showing. */
  unread?: number;
};

// The bar's own horizontal padding, which the selection pill has to start inside of.
const BAR_INSET = theme.space[2];

/**
 * Every destination is an icon over a short label. The selected one sits on a mint pill that
 * slides between destinations as the pages under the bar cross-fade, so moving between pages
 * reads as one continuous motion. Selection is carried by three cues together — the pill, a
 * filled icon and a SemiBold label — so it never relies on colour alone. At large text sizes four
 * labels no longer fit a quarter of the bar each, so only the selected one keeps its label there
 * (approved in DESIGN_SYSTEM.md); every destination still carries an explicit accessible name.
 *
 * The page being shown is never drawn as disabled, even when pressing it again does nothing:
 * dimming the current page made it read as the one place the shopper could not be.
 */
export function ShopperNav({
  destinations,
  active,
  homeRef,
  onLayout,
}: {
  destinations: readonly ShopperDestination[];
  active: ShopperDestinationKey;
  homeRef?: RefObject<View | null>;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const largeText = fontScale >= theme.layout.largeFontScale;
  const reduced = useReduceMotion();
  const [slot, setSlot] = useState(0);
  const index = destinations.findIndex((d) => d.key === active);
  const offset = useSharedValue(0);
  useEffect(() => {
    offset.set(
      withTiming(index * slot, { duration: reduced ? 0 : theme.motion.state }),
    );
  }, [index, slot, reduced, offset]);
  const pill = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.get() }],
  }));
  return (
    <View
      className="flex-row items-center rounded-pill bg-map-teal px-2 py-1"
      onLayout={(event) => {
        onLayout?.(event);
        setSlot(
          (event.nativeEvent.layout.width - BAR_INSET * 2) /
            destinations.length,
        );
      }}
      // The bar owns its own shape, fill, height and shadow so the elevation follows the
      // pill; the caller positions it and reads the measured height back.
      style={{
        minHeight: Math.max(
          theme.map.layout.navigationHeight,
          theme.map.layout.navigationHeight * fontScale,
        ),
        ...elevation(theme.map.shadow.navigation),
      }}
    >
      {slot > 0 && index >= 0 ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute rounded-pill bg-map-mint"
          style={[
            {
              left: BAR_INSET,
              top: theme.space[1],
              bottom: theme.space[1],
              width: slot,
            },
            pill,
          ]}
        />
      ) : null}
      {destinations.map((destination) => (
        <Destination
          key={destination.key}
          destination={destination}
          selected={destination.key === active}
          showLabel={!largeText || destination.key === active}
          buttonRef={destination.key === 'home' ? homeRef : undefined}
        />
      ))}
    </View>
  );
}

function Destination({
  destination: { label, Icon, onPress, unavailableHint, unread = 0 },
  selected,
  showLabel,
  buttonRef,
}: {
  destination: ShopperDestination;
  selected: boolean;
  showLabel: boolean;
  buttonRef?: RefObject<View | null>;
}) {
  const disabled = !onPress && !selected;
  // Teal on the mint pill 5.9:1 selected, mint on the teal bar 5.9:1 otherwise. A disabled
  // destination is dimmed further; an inactive control is exempt from the text-contrast minimum,
  // and its hint says why.
  const tint = selected ? theme.map.color.teal : theme.map.color.mint;
  return (
    <Pressable
      ref={buttonRef}
      accessibilityRole="button"
      // Labels can be hidden at large text sizes, so the name is always explicit.
      accessibilityLabel={
        unread > 0
          ? copy('{{label}}, {{count}} unread', {
              label: copy(label),
              count: unread,
            })
          : copy(label)
      }
      accessibilityState={{ selected, disabled }}
      accessibilityHint={disabled ? unavailableHint : undefined}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-target min-w-target flex-1 items-center justify-center gap-1 py-1 ${disabled ? 'opacity-60' : 'active:opacity-70'}`}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon
          size={theme.icon.medium}
          color={tint}
          weight={selected ? 'fill' : 'regular'}
        />
        {unread > 0 && !selected ? (
          <View
            testID="unread-dot"
            className="absolute -right-1 -top-1 h-3 w-3 rounded-pill border-2 border-map-teal bg-accent-peach"
          />
        ) : null}
      </View>
      {showLabel && (
        <Text
          className="text-center type-metadata"
          // Same size and line height; the selected label only takes the SemiBold family.
          style={{
            color: tint,
            ...(selected
              ? { fontFamily: theme.type.labelButton.fontFamily }
              : null),
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
