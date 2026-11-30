import '@/global.css';
import 'react-native-gesture-handler';

import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { useSession } from '@/features/auth/session-provider';
import { SessionGate } from '@/features/auth/components/session-gate';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { AppProviders } from '@/providers/app-providers';
import { useStackOptions } from '@/lib/use-stack-options';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontError, fontsLoaded]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AppProviders>
      <SessionRoutes />
    </AppProviders>
  );
}

export function SessionRoutes() {
  const screenOptions = useStackOptions();
  const authOptions = useStackOptions('auth');
  const session = useSession();
  if (session.phase === 'restoring' || session.phase === 'error')
    return <SessionGate />;
  const authenticated = session.phase === 'signed-in' && !!session.user;
  const verified = authenticated && session.user?.email_verified === true;
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Protected guard={!authenticated}>
        <Stack.Screen name="(public)" />
        {/* Guarded so signing in drops it: left in history, it outlived (public) after a reset
            and the stack landed back on its "Check your email" instead of (private). */}
        <Stack.Screen name="forgot-password" options={authOptions} />
      </Stack.Protected>
      <Stack.Protected guard={authenticated && !verified}>
        <Stack.Screen name="(verification)" />
      </Stack.Protected>
      <Stack.Protected guard={verified}>
        <Stack.Screen name="(private)" />
        {/* PayMongo's return link, abotsari://credits/purchases/{id}. */}
        <Stack.Screen name="credits/purchases/[id]" />
      </Stack.Protected>
      {/* Last, so it never becomes the stack's first (initial) route. Unguarded: the link opens
          on a phone that is still signed in. */}
      <Stack.Screen name="reset-password" options={authOptions} />
    </Stack>
  );
}
