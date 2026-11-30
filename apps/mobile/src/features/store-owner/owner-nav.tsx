import { router, usePathname } from 'expo-router';
import {
  House,
  Package,
  QrCode,
  Storefront,
  Tray,
  type IconProps,
} from 'phosphor-react-native';
import { useEffect, useState, type ComponentType } from 'react';
import { AppState, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { warn } from '@/stores/alert-store';
import { theme } from '@/theme/tokens';
import { usePaymentsToVerify } from './owner-api';
import { useDashboard } from './parcels/parcels-api';

const TAB_ROUTES = {
  '/store-owner/home': 'home',
  '/store-owner/bookings': 'bookings',
  '/store-owner/scan': 'scan',
  '/store-owner/parcels': 'parcels',
  '/store-owner/store': 'store',
} as const;
type OwnerTabRoute = keyof typeof TAB_ROUTES;
type Key = 'home' | 'bookings' | 'scan' | 'parcels' | 'store';

/** Explains a destination that is not built yet. Pressing one says so rather than doing nothing. */
export const unavailable = (message: string) => () =>
  warn(message, { sticky: true });

/** The tabs swap like the shopper's: Home is the root, and one other tab at most sits above it. */
function goTo(from: string, to: OwnerTabRoute) {
  if (from === to) return;
  if (to === '/store-owner/home') router.dismissTo('/store-owner/home');
  else if (from === '/store-owner/home') router.push(to);
  else router.replace(to);
}

/** How much room the floating bar takes at the bottom of a scroll region. */
export function useOwnerNavClearance() {
  const { fontScale } = useWindowDimensions();
  // The bar grows only by its label line at large text, so that is all the clearance adds.
  return (
    theme.layout.navScrollClearance +
    Math.max(fontScale - 1, 0) * theme.type.metadata.lineHeight
  );
}

/**
 * The owner's bottom navigation, drawn once by the private layout above the page stack, on Home,
 * Bookings and My store only. A white floating bar with a raised Scan disc in the centre.
 */
export function OwnerTabBar() {
  const pathname = usePathname();
  const active = TAB_ROUTES[pathname as keyof typeof TAB_ROUTES];
  if (!active) return null;
  return <OwnerTabBarLive pathname={pathname} active={active} />;
}

/** What is waiting on the owner, as counts on the tabs. Mounted only on the owner's tab pages. */
function useTabBadges() {
  const [awake, setAwake] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) =>
      setAwake(state === 'active'),
    );
    return () => sub.remove();
  }, []);
  // The same keys Home reads, so the cache is shared; queries already pause while offline.
  // ponytail: Home's own poll can double the reads while Home is open; drop this bar's
  // interval if that ever matters.
  const summary = useDashboard(awake).data;
  const payments = usePaymentsToVerify(awake).data;
  return {
    bookings:
      summary || payments !== undefined
        ? (summary?.pending_requests ?? 0) + (payments ?? 0)
        : undefined,
    parcels: summary?.pending_parcels,
  };
}

function OwnerTabBarLive({
  pathname,
  active,
}: {
  pathname: string;
  active: Key;
}) {
  return (
    <OwnerNav
      active={active}
      badges={useTabBadges()}
      onHome={() => goTo(pathname, '/store-owner/home')}
      onBookings={() => goTo(pathname, '/store-owner/bookings')}
      onScan={() => goTo(pathname, '/store-owner/scan')}
      onParcels={() => goTo(pathname, '/store-owner/parcels')}
      onStore={() => goTo(pathname, '/store-owner/store')}
    />
  );
}

export function OwnerNav({
  active,
  onHome,
  onBookings,
  onScan,
  onParcels,
  onStore,
  badges,
}: {
  active: Key;
  onHome: () => void;
  onBookings: () => void;
  onScan: () => void;
  onParcels: () => void;
  onStore: () => void;
  /** Counts waiting on the owner. Zero or unknown draws nothing. */
  badges?: { bookings?: number; parcels?: number };
}) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const largeText = fontScale >= theme.layout.largeFontScale;
  const raise = theme.layout.scanDiscRaise;
  const reduced = useReduceMotion();
  const padLeft = insets.left + theme.space[2];
  const padRight = insets.right + theme.space[2];
  // The selection bar slides between tabs, as the shopper's pill does. Until the row is measured
  // each tab draws its own bar, so selection is never missing.
  const [rowWidth, setRowWidth] = useState(0);
  const slots: {
    key: Key;
    label: string;
    Icon: ComponentType<IconProps>;
    onPress: () => void;
  }[] = [
    { key: 'home', label: 'Home', Icon: House, onPress: onHome },
    {
      key: 'bookings',
      label: 'Bookings',
      Icon: Tray,
      onPress: onBookings,
    },
    {
      key: 'scan',
      label: 'Scan',
      Icon: QrCode,
      onPress: onScan,
    },
    {
      key: 'parcels',
      label: 'Parcels',
      Icon: Package,
      onPress: onParcels,
    },
    { key: 'store', label: 'My store', Icon: Storefront, onPress: onStore },
  ];
  const slot =
    rowWidth > 0 ? (rowWidth - padLeft - padRight) / slots.length : 0;
  const index = slots.findIndex((s) => s.key === active);
  const offset = useSharedValue(0);
  useEffect(() => {
    offset.set(
      withTiming(index * slot, { duration: reduced ? 0 : theme.motion.state }),
    );
  }, [index, slot, reduced, offset]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.get() }],
  }));
  const measured = slot > 0;
  return (
    // The container reaches up to the top of the raised disc so that its upper half still takes
    // touches on Android; only the white surface below `raise` is drawn. Touches anywhere else in
    // that upper band pass through to the page.
    <Animated.View
      pointerEvents="box-none"
      className="absolute bottom-0 left-0 right-0"
      entering={reduced ? undefined : FadeIn.duration(theme.motion.state)}
      exiting={reduced ? undefined : FadeOut.duration(theme.motion.state)}
    >
      <View
        pointerEvents="none"
        className="absolute bottom-0 left-0 right-0 rounded-t-sheet bg-surface"
        style={{ top: raise, boxShadow: theme.shadow.bottomNav }}
      />
      <View
        pointerEvents="box-none"
        accessibilityRole="tablist"
        className="flex-row items-end"
        onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
        style={{
          minHeight: raise + theme.layout.bottomNavHeight + insets.bottom,
          paddingBottom: insets.bottom + theme.space[3],
          paddingLeft: padLeft,
          paddingRight: padRight,
        }}
      >
        {measured && index >= 0 ? (
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            className="absolute h-1 w-4 rounded-pill bg-action-owner"
            style={[
              {
                left: padLeft + slot / 2 - theme.space[4] / 2,
                bottom: insets.bottom + theme.space[3],
              },
              slide,
            ]}
          />
        ) : null}
        {slots.map(({ key, ...rest }) =>
          key === 'scan' ? (
            <ScanSlot
              key={key}
              {...rest}
              selected={active === 'scan'}
              bar={active === 'scan' && !measured}
            />
          ) : (
            <Slot
              key={key}
              {...rest}
              selected={key === active}
              bar={key === active && !measured}
              showLabel={!largeText || key === active}
              badge={
                key === 'bookings'
                  ? badges?.bookings
                  : key === 'parcels'
                    ? badges?.parcels
                    : undefined
              }
            />
          ),
        )}
      </View>
    </Animated.View>
  );
}

function Slot({
  label,
  Icon,
  onPress,
  selected,
  bar,
  showLabel,
  badge,
}: {
  label: string;
  Icon: ComponentType<IconProps>;
  onPress: () => void;
  selected: boolean;
  /** Draws this tab's own bar: only before the sliding one has been measured. */
  bar: boolean;
  showLabel: boolean;
  badge?: number;
}) {
  const tint = selected ? theme.color.action.owner : theme.color.text.secondary;
  const count = badge && badge > 0 ? badge : 0;
  return (
    <Pressable
      accessibilityRole="tab"
      // Labels are hidden at large text, so the name is always explicit; so is the count.
      accessibilityLabel={
        count
          ? copy('{{label}}, {{count}} need attention', {
              label: copy(label),
              count,
            })
          : copy(label)
      }
      accessibilityState={{ selected }}
      onPress={onPress}
      className="min-h-target min-w-target flex-1 items-center justify-end gap-1 active:opacity-70"
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Outline in both states, as drawn: the tint, the bold label and the bar mark selection. */}
        <Icon size={theme.icon.standard} color={tint} />
        {count ? (
          <View className="absolute -right-3 -top-2 min-w-5 items-center rounded-pill border-2 border-surface bg-action-owner px-1">
            <Text className="font-jakarta-bold text-ink-action type-metadata">
              {count > 9 ? '9+' : String(count)}
            </Text>
          </View>
        ) : null}
      </View>
      {showLabel && (
        // One line always: at Large text only the active label shows, and bold "Bookings" is wider
        // than its fifth of the bar, so it shrinks to fit rather than breaking mid-word.
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          className={`text-center ${selected ? 'font-jakarta-bold text-metadata' : 'type-metadata'}`}
          style={{ color: tint }}
        >
          {label}
        </Text>
      )}
      {/* Selection is never colour alone: the bold label and the bar carry it too. This slot
          keeps the bar's room either way, so the sliding bar lands exactly where it sat. */}
      <View
        className={`h-1 w-4 rounded-pill ${bar ? 'bg-action-owner' : 'bg-transparent'}`}
      />
    </Pressable>
  );
}

function ScanSlot({
  label,
  Icon,
  onPress,
  selected,
  bar,
}: {
  label: string;
  Icon: ComponentType<IconProps>;
  onPress: () => void;
  selected: boolean;
  bar: boolean;
}) {
  const ring = theme.layout.scanDiscRing;
  const disc = theme.target.prominent + ring * 2;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={copy(label)}
      accessibilityState={{ selected }}
      onPress={onPress}
      className="min-w-target flex-1 items-center justify-end gap-1"
    >
      {({ pressed }) => (
        <>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            className="items-center justify-center rounded-pill border-surface"
            style={{
              width: disc,
              height: disc,
              borderWidth: ring,
              backgroundColor: pressed
                ? theme.color.action.ownerPressed
                : theme.color.action.owner,
              boxShadow: theme.shadow.scanDisc,
            }}
          >
            <Icon
              size={theme.icon.standard}
              color={theme.color.text.onAction}
            />
          </View>
          {/* Scan is a critical owner action, so its label stays at every text size: 58pt at 200% in a 68pt slot. */}
          <Text
            className={`text-center type-metadata ${selected ? 'font-jakarta-bold text-ink-owner' : 'text-ink-primary'}`}
          >
            {label}
          </Text>
          <View
            className={`h-1 w-4 rounded-pill ${bar ? 'bg-action-owner' : 'bg-transparent'}`}
          />
        </>
      )}
    </Pressable>
  );
}
