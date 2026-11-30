import { Redirect } from 'expo-router';
import { useSession } from '@/features/auth/session-provider';
export default function VerificationEntry() {
  const session = useSession();
  return (
    <Redirect
      href={{
        pathname: '/verify-email/[actor]',
        params: { actor: session.actor ?? 'shopper' },
      }}
    />
  );
}
