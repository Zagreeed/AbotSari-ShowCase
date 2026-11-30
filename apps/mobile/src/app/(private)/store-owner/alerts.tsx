import { Redirect } from 'expo-router';
import { useSession } from '@/features/auth/session-provider';
import { NotificationCenter } from '@/features/notifications/notification-center';

export default function OwnerAlerts() {
  const { actor } = useSession();
  if (actor && actor !== 'store-owner')
    return <Redirect href="/shopper/alerts" />;
  return <NotificationCenter actor="store-owner" />;
}
