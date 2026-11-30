import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  ArrowClockwise,
  Clock,
  Coins,
  Info,
  Money,
  Package,
  PencilSimple,
  Tag,
} from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { ShopWindow, type DoorKind } from '@/components/ui/storefront';
import { useSession } from '@/features/auth/session-provider';
import { initialsOf } from '@/features/auth/components/profile-ui';
import { manilaToday } from '@/features/booking/draft';
import { StorePhoto } from '@/features/discovery/store-photo';
import { PinnedNote } from '@/features/review/review-ui';
import { copy } from '@/i18n/copy';
import { hasOpenDay, setupValues } from './application';
import { OfflineLine, OwnerOnly } from './application-ui';
import {
  WAITING,
  useCreditPurchases,
  useLatestRating,
  useOwnerAvailability,
  useOwnerStore,
} from './my-store-api';
import { useOwnerSettings } from './application-api';
import {
  AccountDisc,
  AccountSheet,
  CodServices,
  CreditTicket,
  Group,
  HowShoppersBook,
  LinkRow,
  MoneyRows,
  Notice,
  OwnerSign,
  Panel,
  SeeAllReviews,
  SpaceShelf,
  UnderLine,
  type SignState,
} from './my-store-ui';
import { capacity, clockTime, isoWeekday, reasonText } from './owner-home';
import { useOwnerNavClearance } from './owner-nav';

type Section = 'hours' | 'capacity' | 'payments' | 'fees' | 'cod';
const edit = (section: Section) =>
  router.push({
    pathname: '/store-owner/setup/[section]',
    params: { section },
  });
const go = (
  path:
    | '/store-owner/store-edit'
    | '/store-owner/earnings'
    | '/store-owner/credits'
    | '/store-owner/credits/history'
    | '/store-owner/reviews',
) => router.push(path);

/**
 * My store, in the order of the owner's day: can shoppers book me (space and credits), money, then
 * the settings shoppers see, then the storefront itself. Every figure is the server's; the account
 * disc and its Log out work in every state, including before anything loads.
 */
export function MyStoreScreen() {
  return (
    <OwnerOnly>
      <MyStore />
    </OwnerOnly>
  );
}

function MyStore() {
  const session = useSession();
  const clearance = useOwnerNavClearance();
  const store = useOwnerStore();
  const availability = useOwnerAvailability();
  const settings = useOwnerSettings();
  const rating = useLatestRating();
  const purchases = useCreditPurchases();
  const [account, setAccount] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const initials = initialsOf(session.user?.name);

  const accountDisc = (
    <AccountDisc name={session.user?.name} onPress={() => setAccount(true)} />
  );
  const sheet = (
    <AccountSheet
      visible={account}
      onClose={() => setAccount(false)}
      name={session.user?.name}
      email={session.user?.email}
      mobile={session.user?.mobile_number}
      initials={initials}
      busy={leaving}
      onLogout={() => {
        setLeaving(true);
        void session.logout();
      }}
    />
  );
  const refetchAll = () =>
    Promise.all([
      store.refetch(),
      availability.refetch(),
      settings.refetch(),
      rating.refetch(),
      purchases.refetch(),
    ]);

  const failed =
    (store.isError && !store.data) ||
    (availability.isError && !availability.data) ||
    (settings.isError && !settings.data);
  if (failed)
    return (
      <AppScreen
        testID="my-store-error"
        inset={{ className: 'bg-photo-well', statusBar: 'dark' }}
      >
        <OwnerSign
          state={{ kind: 'error' }}
          account={accountDisc}
          rating={null}
          onEdit={() => go('/store-owner/store-edit')}
        />
        <View className="gap-4 pt-2">
          <Notice
            tone="danger"
            title={copy('Couldn’t load your store')}
            body={copy(
              'Check your connection, then try again. Your bookings and parcels are safe.',
            )}
            action={
              <AppButton
                label="Try again"
                actor="store-owner"
                size="compact"
                icon={ArrowClockwise}
                onPress={() => void refetchAll()}
                testID="my-store-retry"
              />
            }
          />
          <Text className="text-ink-secondary type-caption">
            {copy(
              'Your account and Log out stay on the settings button above.',
            )}
          </Text>
        </View>
        <View style={{ height: clearance }} />
        {sheet}
      </AppScreen>
    );

  if (!store.data || !availability.data || !settings.data)
    return (
      <AppScreen
        testID="my-store-loading"
        inset={{ className: 'bg-disabled-surface', statusBar: 'dark' }}
      >
        <OwnerSign
          state={{ kind: 'loading' }}
          account={accountDisc}
          rating={null}
          onEdit={() => go('/store-owner/store-edit')}
        />
        <View className="gap-4 pt-2" accessibilityElementsHidden>
          {[176, 132, 132].map((height, i) => (
            <View
              key={i}
              className="rounded-panel bg-disabled-surface"
              style={{ height }}
            />
          ))}
        </View>
        {sheet}
      </AppScreen>
    );

  const today = isoWeekday(manilaToday());
  const s = settings.data;
  const a = availability.data;
  const setup = !s.setup_completed_at;
  const door: DoorKind = setup ? 'soon' : a.is_bookable ? 'open' : 'closed';
  const todayHours = s.operating_hours.find((d) => d.weekday === today);
  const openToday =
    todayHours &&
    !todayHours.is_closed &&
    todayHours.opens_at &&
    todayHours.closes_at;
  const under = setup ? (
    <UnderLine
      icon={Info}
      lead={copy('Shoppers can’t find you')}
      strong={copy('until you open')}
    />
  ) : door === 'closed' && openToday ? (
    <UnderLine
      icon={Clock}
      lead={copy('Hours say open,')}
      strong={copy('bookings are off')}
    />
  ) : openToday ? (
    <UnderLine
      icon={Clock}
      lead={copy('Open today')}
      strong={`${clockTime(todayHours.opens_at!)} – ${clockTime(todayHours.closes_at!)}`}
    />
  ) : (
    <UnderLine
      icon={Clock}
      lead={copy('Pickup hours')}
      strong={copy('Closed today')}
    />
  );
  const aggregate = rating.data?.aggregate;
  const ratingLine =
    setup || !aggregate
      ? null
      : aggregate.count > 0 && aggregate.average !== null
        ? copy('{{average}} from {{count}} reviews', {
            average: aggregate.average.toFixed(1),
            count: aggregate.count,
          })
        : copy('Not rated yet');
  const pending = purchases.data?.pages[0]?.data.find(
    (p) => p.status === WAITING,
  );
  const credits = {
    available: a.available_credits,
    reserved: a.reserved_credits,
    balance: a.credit_balance,
  };
  const outOfCredits = a.unavailable_reasons.includes(
    'parcel_credits_exhausted',
  );
  const signState: SignState = {
    kind: 'ready',
    store: store.data,
    door,
    version: store.dataUpdatedAt,
  };
  const space = (
    <SpaceShelf space={capacity(a)} onPress={() => edit('capacity')} />
  );
  const ticket = (
    <CreditTicket
      credits={credits}
      pending={pending}
      onBuy={
        door === 'closed' && outOfCredits
          ? undefined
          : () => go('/store-owner/credits')
      }
    />
  );
  const values = setupValues(s);

  return (
    <AppScreen
      testID="my-store"
      inset={{ className: 'bg-action-owner', statusBar: 'light' }}
      onRefresh={refetchAll}
    >
      <OwnerSign
        state={signState}
        account={accountDisc}
        rating={ratingLine}
        under={under}
        onEdit={() => go('/store-owner/store-edit')}
      />
      <View className="gap-6 pt-4">
        <OfflineLine
          consequence={copy('Your store details may be out of date.')}
        />
        {setup ? (
          <>
            <Group title={copy('Finish setup to open')}>
              <Panel>
                <LinkRow
                  icon={Clock}
                  title={copy('Pickup hours')}
                  detail={hasOpenDay(s) ? copy('Done') : values.hours}
                  done={hasOpenDay(s)}
                  onPress={() => edit('hours')}
                />
                <LinkRow
                  divided
                  icon={Package}
                  title={copy('Parcel capacity')}
                  detail={values.capacity}
                  onPress={() => edit('capacity')}
                />
                <LinkRow
                  divided
                  icon={Money}
                  title={copy('Payment methods')}
                  detail={values.payments}
                  onPress={() => edit('payments')}
                />
                <LinkRow
                  divided
                  icon={Tag}
                  title={copy('Parcel fees')}
                  detail={values.fees}
                  onPress={() => edit('fees')}
                />
                <LinkRow
                  divided
                  icon={Coins}
                  title={copy('COD options')}
                  detail={values.cod}
                  onPress={() => edit('cod')}
                />
              </Panel>
              <AppButton
                label="Continue setup"
                actor="store-owner"
                arrow
                onPress={() => router.push('/store-owner/setup')}
                testID="continue-setup"
              />
            </Group>
            {ticket}
          </>
        ) : (
          <>
            {door === 'closed' ? (
              <Notice
                tone="warning"
                title={copy('Shoppers can’t book you right now')}
                body={a.unavailable_reasons.map(reasonText).join(' ')}
                action={
                  outOfCredits ? (
                    <AppButton
                      label="Buy credits"
                      actor="store-owner"
                      size="compact"
                      arrow
                      onPress={() => go('/store-owner/credits')}
                      testID="paused-buy"
                    />
                  ) : undefined
                }
              />
            ) : null}
            <View className="gap-4">
              {outOfCredits ? (
                <>
                  {ticket}
                  {space}
                </>
              ) : (
                <>
                  {space}
                  {ticket}
                </>
              )}
            </View>
            <MoneyRows
              onEarnings={() => go('/store-owner/earnings')}
              onCredits={() => go('/store-owner/credits/history')}
            />
            <HowShoppersBook settings={s} today={today} onEdit={edit} />
            <CodServices settings={s} onEdit={() => edit('cod')} />
            <Group
              title={copy('Your storefront')}
              action={
                <AppButton
                  label="Edit"
                  actor="store-owner"
                  variant="secondary"
                  size="compact"
                  shape="pill"
                  icon={PencilSimple}
                  accessibilityLabel={copy(
                    'Edit store name, photo and description',
                  )}
                  onPress={() => go('/store-owner/store-edit')}
                />
              }
            >
              <ShopWindow
                actor="store-owner"
                photo={
                  store.data.has_photo ? (
                    <StorePhoto
                      storeId={store.data.id}
                      name={store.data.name}
                      path={`/store-owner/store/photo?v=${store.dataUpdatedAt}`}
                      style={{ width: '100%', height: '100%' }}
                      fallback={null}
                    />
                  ) : null
                }
                description={store.data.description}
                caption={copy('What shoppers read on your store')}
              />
              {rating.data?.latest ? (
                <View className="px-2 pt-6">
                  <PinnedNote rating={rating.data.latest} inline />
                </View>
              ) : rating.isError ? (
                <Text className="text-ink-secondary type-caption">
                  Reviews didn’t load. Pull down to try again.
                </Text>
              ) : rating.data ? (
                <Text className="text-ink-secondary type-caption">
                  No reviews yet. Shoppers can rate you after a completed
                  booking.
                </Text>
              ) : null}
              {aggregate && aggregate.count > 0 ? (
                <SeeAllReviews
                  count={aggregate.count}
                  average={aggregate.average}
                  onPress={() => go('/store-owner/reviews')}
                />
              ) : null}
            </Group>
          </>
        )}
      </View>
      <View style={{ height: clearance }} />
      {sheet}
    </AppScreen>
  );
}
