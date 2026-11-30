import { useEffect, useState } from 'react';
import { AppState, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, ClipboardText, House, User } from 'phosphor-react-native';
import { theme } from '@/theme/tokens';
import { useUnreadCount } from '@/features/notifications/notifications-api';
import { homeTabRef, useShopperShell } from '@/stores/shopper-shell-store';
import {
  ShopperNav,
  type ShopperDestination,
  type ShopperDestinationKey,
} from './shopper-nav';

const TAB_ROUTES = {
  '/shopper/home': 'home',
  '/shopper/bookings': 'bookings',
  '/shopper/alerts': 'alerts',
  '/shopper/profile': 'profile',
} as const satisfies Record<string, ShopperDestinationKey>;
export type ShopperTabRoute = keyof typeof TAB_ROUTES;

/**
 * Where the floating bar sits and how much room it takes, shared by the bar and by every page that
 * has to clear it. The position is Home's original one, so nothing shifts on the map.
 */
export function useShopperNavFrame() {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const measured = useShopperShell((state) => state.navHeight);
  return {
    bottom: insets.bottom + theme.map.layout.navigationBottom,
    left: insets.left + theme.space[4],
    right: insets.right + theme.space[4],
    // The bar can outgrow the estimate when a label wraps at large text, so the measurement wins
    // once it lands.
    height: Math.max(
      theme.map.layout.navigationHeight,
      theme.map.layout.navigationHeight * fontScale,
      measured,
    ),
  };
}

/**
 * A press on a destination, as stack moves. The stack never holds more than Home plus one other
 * page, so Back from Bookings or Profile always lands on the map:
 * - Home dismisses back to the map (or replaces a cold-linked page with it);
 * - leaving Home pushes the page;
 * - moving between the other pages replaces one with the other.
 * Pressing the page already showing re-centres the map on Home and does nothing elsewhere.
 */
export function goToTab(from: string, to: ShopperTabRoute) {
  if (from === to) {
    if (to === '/shopper/home') useShopperShell.getState().reselectHome();
    return;
  }
  if (to === '/shopper/home') router.dismissTo('/shopper/home');
  else if (from === '/shopper/home') router.push(to);
  else router.replace(to);
}

/**
 * The shopper's bottom navigation, drawn once above the private stack. The pages under it
 * cross-fade (see the private layout), so the bar itself never moves or blinks while switching —
 * only its selection pill slides. It steps aside, fading, on every other route: a booking, the
 * booking form, and Home while a store sheet or search is open.
 */
export function ShopperTabBar() {
  const pathname = usePathname();
  const homeHidden = useShopperShell((state) => state.homeNavHidden);
  const setNavHeight = useShopperShell((state) => state.setNavHeight);
  const reduced = useReduceMotion();
  const frame = useShopperNavFrame();
  const active: ShopperDestinationKey | undefined =
    TAB_ROUTES[pathname as ShopperTabRoute];
  const [awake, setAwake] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) =>
      setAwake(state === 'active'),
    );
    return () => sub.remove();
  }, []);
  // Only on the shopper's tab pages: the private layout mounts this bar for both actors.
  const unread = useUnreadCount(awake && !!active).data ?? 0;
  if (!active || (active === 'home' && homeHidden)) return null;
  const destinations: ShopperDestination[] = [
    {
      key: 'home',
      label: 'Home',
      Icon: House,
      onPress: () => goToTab(pathname, '/shopper/home'),
    },
    {
      key: 'bookings',
      label: 'Bookings',
      Icon: ClipboardText,
      onPress: () => goToTab(pathname, '/shopper/bookings'),
    },
    {
      key: 'alerts',
      label: 'Alerts',
      Icon: Bell,
      unread,
      onPress: () => goToTab(pathname, '/shopper/alerts'),
    },
    {
      key: 'profile',
      label: 'Profile',
      Icon: User,
      onPress: () => goToTab(pathname, '/shopper/profile'),
    },
  ];
  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(theme.motion.state)}
      exiting={reduced ? undefined : FadeOut.duration(theme.motion.state)}
      pointerEvents="box-none"
      className="absolute"
      style={{ left: frame.left, right: frame.right, bottom: frame.bottom }}
    >
      <ShopperNav
        destinations={destinations}
        active={active}
        homeRef={homeTabRef}
        onLayout={(event) => setNavHeight(event.nativeEvent.layout.height)}
      />
    </Animated.View>
  );
}
