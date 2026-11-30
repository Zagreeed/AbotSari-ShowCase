import { Redirect } from 'expo-router';
import { useSession } from '@/features/auth/session-provider';
import { NotificationCenter } from '@/features/notifications/notification-center';

export default function ShopperAlerts() {
  const { actor } = useSession();
  if (actor && actor !== 'shopper')
    return <Redirect href="/store-owner/alerts" />;
  return <NotificationCenter actor="shopper" />;
}
