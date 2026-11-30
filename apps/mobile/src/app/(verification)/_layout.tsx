import { Stack } from 'expo-router';
import { useStackOptions } from '@/lib/use-stack-options';
export const unstable_settings = { initialRouteName: 'index' };
export default function VerificationLayout() {
  const screenOptions = useStackOptions('auth');
  return <Stack screenOptions={screenOptions} />;
}
