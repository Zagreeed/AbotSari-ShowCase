import { Stack } from 'expo-router';
import { View } from 'react-native';
import { ShopperTabBar } from '@/features/discovery/shopper-tab-bar';
import { usePush } from '@/features/notifications/use-push';
import { OwnerTabBar } from '@/features/store-owner/owner-nav';
import { useStackOptions } from '@/lib/use-stack-options';
export const unstable_settings = { initialRouteName: 'index' };
export default function PrivateLayout() {
  const screenOptions = useStackOptions();
  usePush();
  // The shopper's top-level pages swap in place: a cross-fade under a nav bar that is drawn once,
  // above the stack, so it never slides in with a page. Everything else keeps the rising transition.
  const tabPage = {
    animation: screenOptions.animation === 'none' ? 'none' : 'fade',
  } as const;
  return (
    <View className="flex-1">
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="shopper/home" options={tabPage} />
        <Stack.Screen name="shopper/bookings/index" options={tabPage} />
        <Stack.Screen name="shopper/alerts" options={tabPage} />
        <Stack.Screen name="shopper/profile/index" options={tabPage} />
        <Stack.Screen name="store-owner/home" options={tabPage} />
        <Stack.Screen name="store-owner/bookings" options={tabPage} />
        <Stack.Screen name="store-owner/scan/index" options={tabPage} />
        <Stack.Screen name="store-owner/parcels/index" options={tabPage} />
        <Stack.Screen name="store-owner/store" options={tabPage} />
      </Stack>
      <ShopperTabBar />
      <OwnerTabBar />
    </View>
  );
}
