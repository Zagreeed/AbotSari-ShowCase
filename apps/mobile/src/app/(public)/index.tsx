import { Redirect, useRouter } from 'expo-router';
import { WelcomeScreen } from '@/features/welcome/screens/welcome-screen';
import { useSession } from '@/features/auth/session-provider';
export default function WelcomeRoute() {
  const router = useRouter();
  const { actor } = useSession();
  if (actor)
    return (
      <Redirect href={{ pathname: '/sign-in/[actor]', params: { actor } }} />
    );
  return <WelcomeScreen onGetStarted={() => router.push('/choose-role')} />;
}
