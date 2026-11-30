import { useCallback, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { SignOut } from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { InlineNotice } from '@/components/ui/inline-notice';
import { useOnline } from '@/features/booking/booking-ui';
import {
  goToTab,
  useShopperNavFrame,
} from '@/features/discovery/shopper-tab-bar';
import { copy } from '@/i18n/copy';
import { useShopperShell } from '@/stores/shopper-shell-store';
import { signInset } from '../components/auth-sign';
import {
  AccountRow,
  CounterTag,
  LogoutSheet,
  PickupReceipt,
  ProfileSign,
  type ReceiptState,
} from '../components/profile-ui';
import {
  asOfTime,
  completedPickups,
  profileKeys,
  useAccount,
} from '../profile-api';
import { useSession } from '../session-provider';

const HERE = '/shopper/profile';

/**
 * The shopper's Profile tab: their sign, the name stores see at the counter, their pickups as a
 * receipt, and the way out. Every value is the server's: `GET /me`
 * and the completed-pickups page of `GET /transactions`. Edit, Log out on every phone and Close
 * account need a connection; Log out works offline, because clearing this phone is authoritative
 * for this phone.
 */
export function ProfileScreen() {
  const session = useSession();
  const online = useOnline();
  const frame = useShopperNavFrame();
  const { account } = useAccount();
  const pickups = useQuery({
    queryKey: profileKeys.pickups,
    queryFn: ({ signal }) => completedPickups(signal),
  });
  const saved = useShopperShell((state) => state.profileSaved);
  const setSaved = useShopperShell((state) => state.setProfileSaved);
  const [logout, setLogout] = useState<'closed' | 'open' | 'leaving'>('closed');
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (router.canGoBack()) router.back();
        else router.replace('/shopper/home');
        return true;
      });
      return () => {
        sub.remove();
        // The saved line belongs to the return from Edit, not to the next visit.
        setSaved(false);
      };
    }, [setSaved]),
  );
  const edit = () => router.push('/shopper/profile/edit');
  const receipt: ReceiptState = pickups.data
    ? {
        kind: 'ready',
        pickups: pickups.data,
        asOf: online ? undefined : asOfTime(pickups.dataUpdatedAt),
      }
    : !online
      ? { kind: 'offline' }
      : pickups.isError
        ? { kind: 'failed', onRetry: () => void pickups.refetch() }
        : { kind: 'loading' };
  const displayName = account?.shopper_profile?.display_name;
  return (
    <AppScreen testID="profile-shopper" inset={signInset('shopper')}>
      <ProfileSign account={account} online={online} onEdit={edit} />
      <CounterTag displayName={displayName} />
      <View className="gap-6 pt-6">
        {online ? null : (
          <InlineNotice
            tone="warning"
            message={copy('You’re offline')}
            detail={
              pickups.data
                ? copy(
                    'Showing what loaded at {{time}}. Log out still works.',
                    {
                      time: asOfTime(pickups.dataUpdatedAt),
                    },
                  )
                : copy('Log out still works.')
            }
          />
        )}
        {saved && displayName ? (
          <InlineNotice
            tone="success"
            message={copy('Details saved. Stores see you as {{name}}', {
              name: displayName,
            })}
          />
        ) : null}
        <PickupReceipt
          state={receipt}
          onSeeBookings={() => goToTab(HERE, '/shopper/bookings')}
          onFindStore={() => goToTab(HERE, '/shopper/home')}
        />
        <View className="gap-3">
          <AccountRow onPress={() => router.push('/shopper/profile/account')} />
          <AppButton
            label="Log out"
            variant="sand"
            icon={SignOut}
            onPress={() => setLogout('open')}
            testID="logout"
          />
        </View>
        {/* The floating nav sits over the end of the page; this keeps the last control clear of it. */}
        <View style={{ height: frame.height + frame.bottom }} />
      </View>
      <LogoutSheet
        visible={logout !== 'closed'}
        email={account?.email}
        busy={logout === 'leaving'}
        onClose={() => setLogout('closed')}
        onLogout={() => {
          setLogout('leaving');
          void session.logout();
        }}
      />
    </AppScreen>
  );
}
