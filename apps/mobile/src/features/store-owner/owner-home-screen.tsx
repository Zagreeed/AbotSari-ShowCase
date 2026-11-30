import { Redirect, router } from 'expo-router';
import { ArrowClockwise, CaretRight, Storefront } from 'phosphor-react-native';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { signInset } from '@/features/auth/components/auth-sign';
import { useSession } from '@/features/auth/session-provider';
import type { BookingApiError } from '@/features/booking/booking-api';
import {
  DecorIcon,
  useLiveScreen,
  useOnline,
} from '@/features/booking/booking-ui';
import { manilaToday, peso, remainingTime } from '@/features/booking/draft';
import {
  OfflineNotice,
  OfflineStrip,
  useNow,
} from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { useOwnerHome } from './owner-api';
import { needsSetup } from './application';
import { ApplicationHome } from './application-home';
import {
  ClearLead,
  CounterBins,
  FullLead,
  HealthTickets,
  HomeStoop,
  NoCreditsLead,
  PausedLead,
  RequestsLead,
  SetupLead,
  ShelfCard,
  UrgentLead,
} from './home-kit';
import { OwnerAwning, Problem } from './owner-chrome';
import {
  atStoreRows,
  capacity,
  dateLine,
  greeting,
  hoursToday,
  leadFor,
  reasonText,
  talliesPerRow,
  type Availability,
  type Lead,
} from './owner-home';
import { useOwnerNavClearance } from './owner-nav';
import { parcelsPath } from './parcels/parcels';
import { useRefreshOwner } from './scan/scan-api';

// The shared owner pieces keep their old import path for the screens that already use it.
export { Brand, LeadShell, Problem, Skeleton } from './owner-chrome';

/** Home is the root; Parcels opens above it, as the tab bar does. */
const openParcels = () => router.push('/store-owner/parcels');

// The store, money and credit pages, from the rows and the sign that summarise them.
const pages = {
  store: () => router.push('/store-owner/store'),
  earnings: () => router.push('/store-owner/earnings'),
  credits: () => router.push('/store-owner/credits'),
  buy: () => router.push('/store-owner/credits'),
};

/** The Store Owner's Home. A shopper who lands here is sent to their own. */
export function OwnerHomeScreen() {
  const session = useSession();
  if (session.actor && session.actor !== 'store-owner')
    return <Redirect href="/shopper/home" />;
  return <OwnerHome name={session.user?.name} />;
}

function OwnerHome({ name }: { name?: string }) {
  const live = useLiveScreen();
  const online = useOnline();
  const q = useOwnerHome(live);
  const refresh = useRefreshOwner();
  const { width, fontScale } = useWindowDimensions();
  // The clock only ticks while an On-Demand request could be counting down.
  const now = useNow((q.onDemand.data?.length ?? 0) > 0);
  const clearance = useOwnerNavClearance();
  const summary = q.summary.data;
  const availability = q.availability.data;
  // Each poll of a query with no data clears its error while it runs, which unmounted the
  // application Home (and its map) every 30s. The 404 holds until a store actually loads.
  const [noStore, setNoStore] = useState(false);
  const error = (q.summary.error ??
    q.availability.error) as BookingApiError | null;
  const loaded = !!summary && !!availability;
  if (!loaded && error?.status === 404 && !noStore) setNoStore(true);
  if (loaded && noStore) setNoStore(false);

  const hours = hoursToday(q.settings.data?.operating_hours, manilaToday());
  const awning = (stoop: boolean) => (
    <OwnerAwning
      title={greeting(new Date(now), name)}
      sub={dateLine(new Date(now))}
      offline={
        !online && loaded ? (
          <OfflineStrip
            updatedAt={q.summary.dataUpdatedAt}
            consequence={copy(
              'New requests and payments will not appear until you reconnect.',
            )}
          />
        ) : undefined
      }
    >
      {stoop ? (
        <HomeStoop
          availability={availability}
          hours={hours}
          onDoor={pages.store}
        />
      ) : null}
    </OwnerAwning>
  );

  if (!summary || !availability) {
    // No approved store: Home follows the application instead.
    if (noStore) return <ApplicationHome />;
    return (
      <AppScreen
        testID="home-store-owner"
        inset={signInset('store-owner')}
        onRefresh={refresh}
      >
        {awning(!error)}
        <View className="gap-3 py-2">
          {error ? (
            <Problem
              title="Your store could not load"
              body={error.message}
              retry={() => {
                void q.summary.refetch();
                void q.availability.refetch();
              }}
            />
          ) : !online ? (
            <OfflineNotice consequence="Reconnect to load your store." />
          ) : (
            <HomeSkeleton />
          )}
        </View>
      </AppScreen>
    );
  }

  const lead = leadFor({
    summary,
    availability,
    pending: q.onDemand.data,
    paymentsToVerify: q.paymentsToVerify.data,
    now,
  });
  const failed = [
    q.settings,
    q.paymentsToVerify,
    q.onDemand,
    q.active,
    q.earnings,
  ].filter((query) => query.error && query.data === undefined);

  return (
    <AppScreen
      testID="home-store-owner"
      inset={signInset('store-owner')}
      onRefresh={refresh}
    >
      {awning(true)}
      <View className="gap-5 py-2">
        {failed.length > 0 && (
          <View className="gap-2">
            <InlineNotice
              tone="warning"
              message={copy('Some figures could not load.')}
            />
            <AppButton
              label="Reload figures"
              actor="store-owner"
              variant="secondary"
              icon={ArrowClockwise}
              onPress={() => failed.forEach((query) => void query.refetch())}
            />
          </View>
        )}
        {needsSetup(q.settings.data) && (
          <SetupLead onSetup={() => router.push('/store-owner/approved')} />
        )}
        {lead && (
          <LeadCard
            lead={lead}
            now={now}
            availability={availability}
            ready={summary.held_parcels}
          />
        )}
        <CounterBins
          payments={q.paymentsToVerify.data}
          arriving={summary.pending_parcels}
          ready={summary.held_parcels}
          stacked={talliesPerRow(width, fontScale) === 1}
          onPayments={() =>
            router.push({
              pathname: '/store-owner/bookings',
              params: { tab: 'payments' },
            })
          }
          onParcels={openParcels}
        />
        <ShelfCard
          availability={availability}
          rows={q.active.data ? atStoreRows(q.active.data) : undefined}
          failed={!!q.active.error}
          onOpen={openParcels}
          onRow={(id) => router.push(parcelsPath(id))}
        />
        <HealthTickets
          earnings={
            q.earnings.data
              ? {
                  total: peso(q.earnings.data.total),
                  parcels: q.earnings.data.completed_parcels,
                }
              : undefined
          }
          earningsFailed={!!q.earnings.error}
          available={availability.available_credits}
          reserved={availability.reserved_credits}
          onEarnings={pages.earnings}
          onCredits={pages.credits}
        />
        <View style={{ height: clearance }} />
      </View>
    </AppScreen>
  );
}

function LeadCard({
  lead,
  now,
  availability,
  ready,
}: {
  lead: Lead;
  now: number;
  availability: Availability;
  ready: number;
}) {
  switch (lead.kind) {
    case 'urgent': {
      const b = lead.booking;
      const shopper = b.shopper
        ? `${b.shopper.first_name} ${b.shopper.last_initial}`
        : copy('A shopper');
      const parcels = b.parcels ?? [];
      const advance = parcels.reduce(
        (sum, p) => sum + Number(p.deferred_cod?.cod_amount ?? 0),
        0,
      );
      return (
        <UrgentLead
          name={shopper}
          clock={remainingTime(Date.parse(lead.deadline) - now)}
          count={
            parcels.length === 1
              ? copy('1 parcel')
              : copy('{{count}} parcels', { count: parcels.length })
          }
          deferred={parcels.some((p) => p.deferred_cod)}
          advance={advance > 0 ? peso(advance) : null}
          onReview={() =>
            router.push({
              pathname: '/store-owner/booking/[booking]',
              params: { booking: b.id, urgent: '1' },
            })
          }
        />
      );
    }
    case 'requests':
      return (
        <RequestsLead
          count={lead.count}
          onReview={() => router.push('/store-owner/bookings')}
        />
      );
    case 'full':
      return (
        <FullLead
          availability={availability}
          ready={ready}
          onManage={openParcels}
        />
      );
    case 'no-credits':
      return (
        <NoCreditsLead
          available={lead.available}
          reserved={lead.reserved}
          onBuy={pages.buy}
        />
      );
    case 'paused':
      return (
        <PausedLead
          reasons={lead.reasons.map((reason) => copy(reasonText(reason)))}
        />
      );
    case 'clear':
      return <ClearLead />;
  }
}

const Bone = ({ className }: { className: string }) => (
  <View className={`rounded-panel bg-booking-muted ${className}`} />
);

/**
 * Home's own placeholder, drawn in Home's shape (the counter, the shelf card, the two tickets) under
 * the awning, so nothing jumps when the store lands. Static, so nothing to reduce.
 */
function HomeSkeleton() {
  const { width, fontScale } = useWindowDimensions();
  const stacked = talliesPerRow(width, fontScale) === 1;
  return (
    <View
      accessible
      accessibilityLabel={copy('Loading your store')}
      accessibilityState={{ busy: true }}
      className="gap-5"
    >
      <View className="gap-2">
        <Bone className="h-6 w-1/2 rounded-control" />
        <View
          className={`rounded-panel bg-booking-muted p-3 pt-10 ${stacked ? 'gap-3' : 'flex-row gap-2'}`}
        >
          {[0, 1, 2].map((i) => (
            <Bone
              key={i}
              className={`h-24 bg-surface ${stacked ? '' : 'flex-1'}`}
            />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <Bone className="h-6 w-1/3 rounded-control" />
        <Bone className="h-48" />
      </View>
      <View className="flex-row gap-3">
        <Bone className="h-36 flex-1" />
        <Bone className="h-36 flex-1" />
      </View>
    </View>
  );
}

/** The parcel space card. On Home it opens Parcels; on a receipt result it is a plain record. */
export function SpaceTile({
  availability,
  onPress,
}: {
  availability: Availability;
  onPress?: () => void;
}) {
  const { max, held, reserved, free } = capacity(availability);
  // One look per kind of space: its bar segment and its legend swatch are drawn alike.
  const parts: Part[] = [
    {
      key: 'held',
      count: held,
      label: copy('{{count}} held', { count: held }),
      className: 'bg-action-owner',
    },
    {
      key: 'reserved',
      count: reserved,
      label: copy('{{count}} reserved', { count: reserved }),
      className: 'bg-capacity-reservedSurface border-booking-scheduled',
      outlined: true,
    },
    {
      key: 'free',
      count: free,
      label: copy('{{count}} free', { count: free }),
      className: 'bg-surface border-capacity-freeBorder',
      outlined: true,
    },
  ];
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={copy(
        'Your parcel space: {{free}} free of {{max}}. {{held}} held, {{reserved}} reserved.',
        { free, max, held, reserved },
      )}
      disabled={!onPress}
      onPress={onPress}
      className="gap-3 rounded-panel border border-border bg-surface p-4 active:bg-canvas"
    >
      <View className="flex-row items-start justify-between">
        <DecorIcon
          icon={Storefront}
          size={theme.icon.standard}
          color={theme.color.text.ownerAccent}
        />
        {onPress && (
          <DecorIcon
            icon={CaretRight}
            size={theme.icon.medium}
            color={theme.color.text.secondary}
          />
        )}
      </View>
      <View className="flex-row flex-wrap items-end gap-x-3 gap-y-1">
        <Text
          translate={false}
          className={`type-tally-count ${free > 0 ? 'text-ink-primary' : 'text-ink-secondary'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {String(free)}
        </Text>
        <View className="min-w-0 shrink">
          <Text
            translate={false}
            className="font-jakarta-semibold text-caption text-ink-secondary"
          >
            {copy('free of {{max}}', { max })}
          </Text>
          <Text className="text-ink-secondary type-caption">
            Your parcel space
          </Text>
        </View>
      </View>
      {/* Decorative: the numbers below carry every value, and the segments differ by fill and edge, not hue alone. */}
      {max > 0 && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="h-3 flex-row gap-1"
        >
          {parts
            .filter((part) => part.count > 0)
            .map((part) => (
              <View
                key={part.key}
                className={`rounded-control ${part.className}`}
                style={{
                  flex: part.count,
                  borderWidth: part.outlined ? theme.border.focus : 0,
                }}
              />
            ))}
        </View>
      )}
      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        {parts.map((part) => (
          <Legend key={part.key} part={part} />
        ))}
      </View>
    </Pressable>
  );
}

type Part = {
  key: string;
  count: number;
  label: string;
  className: string;
  outlined?: boolean;
};

/** A count with the swatch of its bar segment beside it; the words carry the value. */
const Legend = ({ part }: { part: Part }) => (
  <View className="flex-row items-center gap-2">
    <View
      className={`h-3 w-3 rounded-control ${part.className}`}
      style={{ borderWidth: part.outlined ? theme.border.focus : 0 }}
    />
    <Text translate={false} className="text-ink-secondary type-caption">
      {part.label}
    </Text>
  </View>
);
