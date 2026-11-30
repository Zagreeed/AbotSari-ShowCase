import { Redirect } from 'expo-router';
import { useSession } from '@/features/auth/session-provider';
export default function HomeEntry() {
  const session = useSession();
  return (
    <Redirect
      href={
        session.actor === 'store-owner' ? '/store-owner/home' : '/shopper/home'
      }
    />
  );
}
