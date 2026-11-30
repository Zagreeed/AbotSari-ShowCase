import { useCallback } from 'react';
import { BackHandler } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';

export function AuthNavigationLock({ pending }: { pending: boolean }) {
  useFocusEffect(
    useCallback(() => {
      if (!pending) return;
      const listener = BackHandler.addEventListener(
        'hardwareBackPress',
        () => true,
      );
      return () => listener.remove();
    }, [pending]),
  );
  return <Stack.Screen options={{ gestureEnabled: !pending }} />;
}
