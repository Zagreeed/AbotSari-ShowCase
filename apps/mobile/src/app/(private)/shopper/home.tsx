import { Redirect } from 'expo-router';
import { useSession } from '@/features/auth/session-provider';
import { DiscoveryScreen } from '@/features/discovery/discovery-screen';
export default function ShopperHome() {
  const session = useSession();
  if (session.actor === 'store-owner')
    return <Redirect href="/store-owner/home" />;
  if (session.phase !== 'signed-in' || !session.user)
    return <Redirect href="/" />;
  if (!session.user.email_verified)
    return <Redirect href="/verify-email/shopper" />;
  return <DiscoveryScreen />;
}
