import { Stack } from 'expo-router';

import { useStackOptions } from '@/lib/use-stack-options';

export default function PublicLayout() {
  const screenOptions = useStackOptions('auth');
  return <Stack screenOptions={screenOptions} />;
}
