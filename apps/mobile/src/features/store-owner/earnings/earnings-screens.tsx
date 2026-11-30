import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowRight,
  CalendarBlank,
  Coins,
  HandCoins,
  Truck,
} from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { Stamp } from '@/features/booking/booking-line';
import { loadBookingDateTimePicker } from '@/features/booking/booking-native';
import { wholePeso } from '@/features/booking/booking-setup';
import { daysBetween, manilaToday, peso } from '@/features/booking/draft';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { backTo, OfflineLine, OwnerOnly } from '../application-ui';
import { useOwnerSettings } from '../application-api';
import { useAccessStatus, useLatestRating } from '../my-store-api';
import { Problem, Skeleton } from '../owner-chrome';
import { useOwnerBooking } from '../scan/scan-api';
import {
  BackBar,
  CreditSign,
  HangingDoor,
  SlipRow,
} from '../credits/credits-ui';
import {
  MAX_DAY_BARS,
  MAX_RANGE_DAYS,
  previousName,
  shortRange,
  useDashboard,
  useEarningsWindow,
  useLedger,
  usePaymentsToConfirm,
  windowsFor,
  type Period,
  type Range,
} from './earnings-api';
import {
  Alkansya,
  AlkansyaArt,
  CareLine,
  DayChart,
  Medal,
  MethodColumns,
  Resibo,
  ResiboLine,
  roundPeso,
  SectionHead,
  sizesOf,
  STICKER_ICONS,
  Stickers,
  TapedNote,
  Towers,
  TypeChip,
  PeriodTabs,
  WallCalendar,
} from './earnings-ui';

const EARNINGS = '/store-owner/earnings' as const;
type Earnings = NonNullable<ReturnType<typeof useEarningsWindow>['data']>;

const TITLE: Record<Period, string> = {
  day: 'Today',
  week: 'This week',
  month: 'This month',
  custom: 'Your dates',
};
const SPAN: Record<Period, string> = {
  day: 'today',
  week: 'this week',
  month: 'this month',
  custom: 'in these dates',
};

/** The window a sub-page was opened for: `?from&to`, or this week when opened cold. */
function useWindowParam(): Range {
  const { from, to } = useLocalSearchParams<{ from?: string; to?: string }>();
  return from && to ? { from, to } : windowsFor('week').range;
}
const withRange = (
  pathname:
    | '/store-owner/earnings/ledger'
    | '/store-owner/earnings/breakdown'
    | '/store-owner/earnings/methods'
    | '/store-owner/earnings/example',
  range: Range,
) => router.push({ pathname, params: range });
const openRecord = (id: number) =>
  router.push({
    pathname: '/store-owner/earnings/records/[id]',
    params: { id: String(id) },
  });

/** A page after the overview: Back and the AbotSari mark on cream, as on the mock. */
function SubPage({
  testID,
  title,
  sub,
  onRefresh,
  children,
}: {
  testID: string;
  title: string;
  sub?: string;
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}) {
  return (
    <OwnerOnly>
      <AppScreen
        testID={testID}
        onRefresh={onRefresh}
        header={<BackBar onBack={backTo(EARNINGS)} brand />}
      >
        <View className="gap-5 pb-6 pt-2">
          <View className="gap-1">
            <Text
              accessibilityRole="header"
              className="font-jakarta-extrabold text-ink-primary type-screen-title"
            >
              {title}
            </Text>
            {sub ? (
              <Text
                translate={false}
                className="text-ink-secondary type-caption"
              >
                {sub}
              </Text>
            ) : null}
          </View>
          <OfflineLine
            consequence={copy('These figures may be out of date.')}
          />
          {children}
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}

/** The window's figures failed or are still coming: one shape for every earnings page. */
function Waiting({ error, retry }: { error: Error | null; retry: () => void }) {
  return error ? (
    <Problem
      title={copy('Your earnings didn’t load')}
      body={error.message}
      retry={retry}
      retryLabel={copy('Reload earnings')}
    >
      <AppButton
        label="Back to my store"
        actor="store-owner"
        variant="secondary"
        onPress={() => router.dismissTo('/store-owner/store')}
      />
    </Problem>
  ) : (
    <Skeleton />
  );
}

function stickersOf(data: Earnings) {
  const parcels = data.completed_parcels;
  return [
    {
      icon: STICKER_ICONS.bookings,
      value: String(data.completed_bookings),
      label: data.completed_bookings === 1 ? copy('booking') : copy('bookings'),
    },
    {
      icon: STICKER_ICONS.parcels,
      value: String(parcels),
      label: copy('parcels handed over'),
    },
    // Derived: the total over parcels, whole pesos. No parcels, no average.
    ...(parcels > 0
      ? [
          {
            icon: STICKER_ICONS.average,
            value: roundPeso(Number(data.total) / parcels),
            label: copy('per parcel, average'),
          },
        ]
      : []),
  ];
}

/** The taped note: coins per day, how shoppers paid, and the premiums beside the total. */
function CloserLook({ data, range }: { data: Earnings; range: Range }) {
  const length = daysBetween(range.from, range.to) + 1;
  const premiums = data.deferred_cod_premium_bookings;
  return (
    <TapedNote title={copy('Coins per day')} testID="closer-look">
      {length < 2 ? (
        <Text className="text-ink-secondary type-caption">
          {copy('One day: it’s all in the alkansya above.')}
        </Text>
      ) : length > MAX_DAY_BARS ? (
        <Text className="text-ink-secondary type-caption">
          {copy('Pick 31 days or fewer to see coins per day.')}
        </Text>
      ) : (
        <DayChart days={data.days} />
      )}
      <Text
        accessibilityRole="header"
        className="mt-3 font-jakarta-bold text-ink-primary type-caption"
      >
        {copy('By how shoppers paid')}
      </Text>
      <MethodColumns methods={data.by_method} />
      {premiums > 0 ? (
        <>
          <Text
            accessibilityRole="header"
            className="mt-3 font-jakarta-bold text-ink-primary type-caption"
          >
            {copy('Deferred COD premiums')}
          </Text>
          <Text className="text-ink-secondary type-caption">
            {premiums === 1
              ? copy(
                  'Paid on 1 booking in this period ({{amount}}). Not counted in earnings yet.',
                  { amount: peso(data.deferred_cod_premium_total) },
                )
              : copy(
                  'Paid on {{count}} bookings in this period ({{amount}}). Not counted in earnings yet.',
                  {
                    count: premiums,
                    amount: peso(data.deferred_cod_premium_total),
                  },
                )}
          </Text>
        </>
      ) : null}
    </TapedNote>
  );
}

/** Parcel credits as a ticket: ready on the stub, set aside on the body, and Top up. */
function CreditsTicket({ onTopUp }: { onTopUp: () => void }) {
  const access = useAccessStatus();
  if (!access.data)
    return (
      <View className="min-w-0 flex-1 gap-1 rounded-panel bg-tint-owner px-3 py-3">
        <Text className="font-jakarta-semibold text-ink-primary type-caption">
          {access.error
            ? copy('Your credit counts didn’t load.')
            : copy('Loading your credits…')}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={onTopUp}
          testID="earnings-top-up"
          className="min-h-target flex-row items-center gap-1 self-start"
        >
          <Text className="font-jakarta-bold text-ink-owner underline type-label">
            {copy('Parcel credits')}
          </Text>
          <ArrowRight
            size={theme.icon.small}
            color={theme.color.text.ownerAccent}
          />
        </Pressable>
      </View>
    );
  const { available_credits: ready, reserved_credits: reserved } = access.data;
  return (
    <View
      testID="earnings-credits"
      className="min-w-0 flex-1 flex-row rounded-panel bg-tint-owner"
    >
      <View
        accessible
        accessibilityLabel={copy('{{count}} credits ready', { count: ready })}
        className="items-center justify-center border-r-2 border-dashed border-border-add-edge px-1 py-3"
        style={{ minWidth: theme.space[16] + theme.space[5] }}
      >
        <Text
          className="font-jakarta-extrabold text-ink-owner type-tally-count"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {String(ready)}
        </Text>
        <Text className="text-center font-jakarta-bold text-ink-on-owner-tint type-metadata">
          {copy('credits ready')}
        </Text>
      </View>
      <View className="min-w-0 flex-1 gap-1 px-3 pt-3">
        <Text className="font-jakarta-semibold text-ink-primary type-caption">
          {copy('Next {{count}} parcels covered', { count: ready })}
        </Text>
        <Text className="text-ink-on-owner-tint type-metadata">
          {copy('{{count}} set aside for accepted bookings', {
            count: reserved,
          })}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={onTopUp}
          testID="earnings-top-up"
          className="min-h-target flex-row items-center gap-1 self-start"
        >
          <Text className="font-jakarta-bold text-ink-owner underline type-label">
            {copy('Top up')}
          </Text>
          <ArrowRight
            size={theme.icon.small}
            color={theme.color.text.ownerAccent}
          />
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Earnings: the awning names the window, the door compares it with the one before, and the
 * alkansya holds what it earned. Every figure is the server's or a labelled sum of the server's.
 */
export function EarningsScreen() {
  const params = useLocalSearchParams<{
    period?: string;
    from?: string;
    to?: string;
  }>();
  const period: Period =
    params.period === 'day' ||
    params.period === 'month' ||
    (params.period === 'custom' && params.from && params.to)
      ? (params.period as Period)
      : 'week';
  const { range, previous } = windowsFor(
    period,
    params.from && params.to ? { from: params.from, to: params.to } : undefined,
  );
  const now = useEarningsWindow(range);
  const before = useEarningsWindow(previous);
  const latest = useLedger(range, 3);
  const dashboard = useDashboard();
  const payments = usePaymentsToConfirm();
  const rating = useLatestRating();
  const compared = previousName(period, previous);
  const refresh = () =>
    Promise.all([
      now.refetch(),
      before.refetch(),
      latest.refetch(),
      dashboard.refetch(),
      payments.refetch(),
      rating.refetch(),
    ]);
  const choose = (next: Period) =>
    next === 'custom'
      ? router.push({
          pathname: '/store-owner/earnings/calendar',
          params: range,
        })
      : router.setParams({ period: next, from: undefined, to: undefined });

  const data = now.data;
  const total = Number(data?.total ?? 0);
  const prior = before.data ? Number(before.data.total) : undefined;
  const empty = !!data && total === 0;
  const delta = prior === undefined ? undefined : total - prior;
  const door = !data ? undefined : empty ? (
    <HangingDoor big={copy('₱0 yet')} small={SPAN[period]} tone="dashed" />
  ) : delta !== undefined ? (
    <HangingDoor
      big={`${delta >= 0 ? '+' : '−'}${roundPeso(Math.abs(delta))}`}
      small={copy('vs {{name}}', { name: compared.toLowerCase() })}
      label={copy('{{amount}} {{direction}} than {{name}}', {
        amount: roundPeso(Math.abs(delta)),
        direction: delta >= 0 ? copy('more') : copy('less'),
        name: compared.toLowerCase(),
      })}
      tone="ok"
    />
  ) : undefined;
  // Banderitas only when this window beat the one before.
  const beat = !!data && prior !== undefined && total > prior;
  const held = dashboard.data?.held_parcels;
  const onTheWay = dashboard.data?.pending_parcels;
  const rows = latest.data?.pages[0]?.data ?? [];
  const count = latest.data?.pages[0]?.meta.total ?? 0;

  return (
    <OwnerOnly>
      <AppScreen
        testID="earnings"
        onRefresh={refresh}
        inset={{ className: 'bg-action-owner', statusBar: 'light' }}
      >
        <View className="gap-5 pb-4">
          <CreditSign
            title={copy(TITLE[period])}
            sub={copy('{{dates}}, Philippine time', {
              dates: shortRange(range),
            })}
            facts={copy('Earned fees from completed parcels')}
            door={door}
            under={
              beat ? (
                <View className="h-11" testID="earnings-bunting">
                  <Bunting compact />
                </View>
              ) : null
            }
            onBack={backTo('/store-owner/store')}
          />
          <OfflineLine
            consequence={copy('These figures may be out of date.')}
          />
          <PeriodTabs value={period} onChange={choose} />
          {!data ? (
            <Waiting error={now.error} retry={() => void now.refetch()} />
          ) : (
            <>
              <Alkansya
                service={data.service_fee_total}
                conversion={data.cod_conversion_fee_total}
                total={data.total}
                previous={before.data?.total}
                previousName={compared}
                note={
                  empty
                    ? copy(
                        'No coins yet {{span}}. A booking’s fees drop in when it is completed.',
                        { span: SPAN[period] },
                      )
                    : undefined
                }
                label={copy(
                  '{{total}} earned {{span}}: {{service}} service fees and {{conversion}} COD conversion. {{name}} {{previous}}.',
                  {
                    total: peso(data.total),
                    span: SPAN[period],
                    service: peso(data.service_fee_total),
                    conversion: peso(data.cod_conversion_fee_total),
                    name: compared,
                    previous: before.data ? peso(before.data.total) : '–',
                  },
                )}
              />
              {empty ? (
                <AppButton
                  label="Choose another period"
                  actor="store-owner"
                  variant="secondary"
                  icon={CalendarBlank}
                  onPress={() => choose('custom')}
                  testID="choose-period"
                />
              ) : (
                <Stickers items={stickersOf(data)} />
              )}
            </>
          )}
          <SectionHead title={copy('Still in your care')} />
          {dashboard.error && !dashboard.data ? (
            <InlineNotice
              tone="warning"
              message={copy('Your parcel counts didn’t load.')}
              detail={copy('Pull down to check again.')}
            />
          ) : (
            <CareLine
              tags={[
                {
                  value: held === undefined ? '–' : String(held),
                  label: copy('parcels held'),
                  onPress: () => router.push('/store-owner/parcels'),
                  testID: 'care-held',
                },
                {
                  value: onTheWay === undefined ? '–' : String(onTheWay),
                  label: copy('on the way'),
                  onPress: () => router.push('/store-owner/parcels'),
                  testID: 'care-on-the-way',
                },
                {
                  value:
                    payments.data === undefined ? '–' : String(payments.data),
                  label: copy('payments to confirm'),
                  onPress: () =>
                    router.push({
                      pathname: '/store-owner/bookings',
                      params: { tab: 'payments' },
                    }),
                  testID: 'care-payments',
                },
              ]}
            />
          )}
          <Text className="text-ink-secondary type-caption">
            {copy('Their fees drop in when each booking is completed.')}
          </Text>
          {data && !empty ? (
            <>
              <SectionHead
                title={copy('Latest completed')}
                action={{
                  label: copy('See all'),
                  onPress: () =>
                    withRange('/store-owner/earnings/ledger', range),
                  testID: 'see-all',
                }}
              />
              {latest.error && !latest.data ? (
                <InlineNotice
                  tone="warning"
                  message={copy('The latest bookings didn’t load.')}
                  detail={copy('Pull down to check again.')}
                />
              ) : (
                <Resibo
                  title={copy('Earnings slip')}
                  sub={shortRange(range)}
                  testID="latest-slip"
                >
                  {rows.map((row, i) => (
                    <ResiboLine
                      key={row.id}
                      booking={row}
                      last={i === rows.length - 1}
                      onPress={() => openRecord(row.id)}
                    />
                  ))}
                  <View className="mt-1 flex-row items-center justify-between gap-2 border-t-2 border-dashed border-border-progress-idle">
                    <Text className="text-ink-secondary type-caption">
                      {copy('Showing {{shown}} of {{count}}', {
                        shown: rows.length,
                        count,
                      })}
                    </Text>
                    <Pressable
                      accessibilityRole="link"
                      onPress={() =>
                        withRange('/store-owner/earnings/ledger', range)
                      }
                      testID="open-ledger"
                      className="min-h-target justify-center active:opacity-80"
                    >
                      <Text className="font-jakarta-bold text-ink-owner type-label">
                        {copy('Open the ledger')}
                      </Text>
                    </Pressable>
                  </View>
                </Resibo>
              )}
            </>
          ) : null}
          <View className="flex-row items-start gap-3">
            <Medal
              average={rating.data?.aggregate.average}
              count={rating.data?.aggregate.count}
              onPress={() => router.push('/store-owner/reviews')}
            />
            <CreditsTicket
              onTopUp={() => router.push('/store-owner/credits')}
            />
          </View>
          {data && !empty ? <CloserLook data={data} range={range} /> : null}
          <Text className="text-ink-secondary type-metadata">
            {copy(
              'Completed, paid bookings only. The COD amount goes to the courier and is never earnings.',
            )}
          </Text>
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}

/** Every completed booking of the window, newest first, under the window's earned total. */
export function LedgerScreen() {
  const range = useWindowParam();
  const now = useEarningsWindow(range);
  const ledger = useLedger(range);
  const rows = ledger.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <SubPage
      testID="earnings-ledger"
      title={copy('Earnings ledger')}
      sub={copy('{{dates}}, newest first', { dates: shortRange(range) })}
      onRefresh={() => Promise.all([now.refetch(), ledger.refetch()])}
    >
      {!now.data || (!ledger.data && !ledger.error) ? (
        <Waiting
          error={now.error ?? ledger.error}
          retry={() => {
            void now.refetch();
            void ledger.refetch();
          }}
        />
      ) : (
        <>
          <Stickers items={stickersOf(now.data)} />
          {ledger.error && !ledger.data ? (
            <InlineNotice
              tone="warning"
              message={copy('The bookings didn’t load.')}
              detail={copy('Pull down to check again.')}
            />
          ) : (
            <Resibo
              title={copy('Earnings slip')}
              sub={shortRange(range)}
              testID="ledger-slip"
            >
              {rows.length === 0 ? (
                <Text className="py-3 text-ink-secondary type-caption">
                  {copy('No completed bookings in these dates.')}
                </Text>
              ) : (
                rows.map((row, i) => (
                  <ResiboLine
                    key={row.id}
                    booking={row}
                    last={i === rows.length - 1}
                    onPress={() => openRecord(row.id)}
                  />
                ))
              )}
              {ledger.isFetchNextPageError ? (
                <InlineNotice
                  tone="warning"
                  message={copy('More bookings didn’t load.')}
                  detail={copy('Tap Load more to try again.')}
                />
              ) : null}
              {ledger.hasNextPage ? (
                <AppButton
                  label="Load more"
                  actor="store-owner"
                  variant="sand"
                  size="compact"
                  loading={ledger.isFetchingNextPage}
                  onPress={() => void ledger.fetchNextPage()}
                  testID="load-more"
                />
              ) : null}
              <View className="mt-1 flex-row items-baseline justify-between border-t-2 border-dashed border-border-progress-idle pt-3">
                <Text className="font-jakarta-bold text-ink-primary type-caption">
                  {copy('Earned fees')}
                </Text>
                <Text
                  className="font-jakarta-extrabold text-money-tabular text-ink-primary"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {peso(now.data.total)}
                </Text>
              </View>
              <Text className="mt-2 text-ink-secondary type-metadata">
                {copy(
                  'Listed by the day each booking completed. COD amounts are not included.',
                )}
              </Text>
            </Resibo>
          )}
          <View className="gap-2">
            <AppButton
              label="View fee breakdown"
              actor="store-owner"
              onPress={() =>
                withRange('/store-owner/earnings/breakdown', range)
              }
              testID="view-breakdown"
            />
            <AppButton
              label="How shoppers paid"
              actor="store-owner"
              variant="secondary"
              onPress={() => withRange('/store-owner/earnings/methods', range)}
              testID="view-methods"
            />
            <AppButton
              label="What your store keeps"
              actor="store-owner"
              variant="ghost"
              onPress={() => withRange('/store-owner/earnings/example', range)}
              testID="view-example"
            />
          </View>
        </>
      )}
    </SubPage>
  );
}

/** Where the coins came from: service fees against COD conversion, and the premiums beside them. */
export function BreakdownScreen() {
  const range = useWindowParam();
  const now = useEarningsWindow(range);
  const data = now.data;
  return (
    <SubPage
      testID="earnings-breakdown"
      title={copy('Where your coins came from')}
      sub={
        data
          ? copy('{{dates}}, {{count}} completed bookings', {
              dates: shortRange(range),
              count: data.completed_bookings,
            })
          : shortRange(range)
      }
      onRefresh={() => now.refetch()}
    >
      {!data ? (
        <Waiting error={now.error} retry={() => void now.refetch()} />
      ) : (
        <>
          <Towers
            service={data.service_fee_total}
            conversion={data.cod_conversion_fee_total}
            total={data.total}
            note={copy(
              'Your parcel fees, plus the conversion fee you keep on digital COD once the courier is paid.',
            )}
          />
          {data.deferred_cod_premium_bookings > 0 ? (
            <View
              testID="premiums-apart"
              className="gap-2 rounded-panel border border-border-sand-edge bg-surface px-4 py-3"
            >
              <Stamp label={copy('Not counted yet')} tone="hold" small still />
              <Text className="text-ink-primary type-label">
                {copy('Deferred COD premiums are separate')}
              </Text>
              <Text className="text-ink-secondary type-caption">
                {copy(
                  '{{amount}} in premiums on {{count}} booking(s). The earnings total doesn’t count premiums yet.',
                  {
                    amount: peso(data.deferred_cod_premium_total),
                    count: data.deferred_cod_premium_bookings,
                  },
                )}
              </Text>
            </View>
          ) : null}
          <CloserLook data={data} range={range} />
        </>
      )}
    </SubPage>
  );
}

/** The same total, split by how each booking was paid. */
export function MethodsScreen() {
  const range = useWindowParam();
  const now = useEarningsWindow(range);
  const data = now.data;
  return (
    <SubPage
      testID="earnings-methods"
      title={copy('How shoppers paid')}
      sub={
        data
          ? copy('{{dates}}. Another view of the same {{total}}', {
              dates: shortRange(range),
              total: peso(data.total),
            })
          : shortRange(range)
      }
      onRefresh={() => now.refetch()}
    >
      {!data ? (
        <Waiting error={now.error} retry={() => void now.refetch()} />
      ) : (
        <>
          <TapedNote title={copy('By how shoppers paid')}>
            <MethodColumns methods={data.by_method} />
            <Text className="mt-2 text-center text-ink-secondary type-caption">
              {copy('All three add up to the same {{total}}', {
                total: peso(data.total),
              })}
            </Text>
          </TapedNote>
          <AppButton
            label="View ledger"
            actor="store-owner"
            onPress={() => withRange('/store-owner/earnings/ledger', range)}
          />
        </>
      )}
    </SubPage>
  );
}

/** The example's one COD parcel, paid online. */
const EXAMPLE_COD = 650;

/**
 * Where one booking's money goes, worked out from the store's own fees and conversion rate (rounded
 * up to the whole peso, as the server does). Labelled as an example, never as a record.
 */
export function ExampleScreen() {
  const range = useWindowParam();
  const settings = useOwnerSettings();
  if (!settings.data)
    return (
      <SubPage
        testID="earnings-example"
        title={copy('What your store keeps')}
        sub={copy('Example: 3 small parcels, ₱650 COD online')}
      >
        {settings.error ? (
          <Problem
            title={copy('Your fees didn’t load')}
            body={settings.error.message}
            retry={() => void settings.refetch()}
            retryLabel={copy('Reload')}
          />
        ) : (
          <Skeleton />
        )}
      </SubPage>
    );
  const fees = 3 * Number(settings.data.small_parcel_fee);
  const conversion = settings.data.cod_conversion_enabled
    ? Math.ceil((EXAMPLE_COD * Number(settings.data.cod_conversion_rate)) / 100)
    : 0;
  const kept = fees + conversion;
  const panels = [
    {
      icon: HandCoins,
      amount: peso(kept + EXAMPLE_COD),
      text: copy(
        'The shopper pays you: parcel fees plus the COD for the courier.',
      ),
      tone: 'bg-surface',
    },
    {
      icon: Truck,
      amount: `- ${peso(EXAMPLE_COD)}`,
      text: copy(
        'The COD amount goes back to the courier. It passes through your hands, it isn’t yours.',
      ),
      tone: 'border-2 border-dashed border-border-progress-idle',
    },
    {
      icon: Coins,
      amount: peso(kept),
      text: conversion
        ? copy(
            'Drops into your alkansya: {{fees}} parcel fees and {{conversion}} conversion.',
            { fees: wholePeso(fees), conversion: wholePeso(conversion) },
          )
        : copy('Drops into your alkansya: {{fees}} parcel fees.', {
            fees: wholePeso(fees),
          }),
      tone: 'bg-tint-owner',
    },
  ];
  return (
    <SubPage
      testID="earnings-example"
      title={copy('What your store keeps')}
      sub={copy('Example: 3 small parcels, ₱650 COD online')}
    >
      <View className="gap-6">
        {panels.map((panel, i) => {
          const Icon = panel.icon;
          return (
            <View
              key={i}
              accessible
              accessibilityLabel={`${i + 1}. ${panel.amount}. ${panel.text}`}
              className={`flex-row items-center gap-3 rounded-panel px-4 py-4 ${panel.tone}`}
              style={
                i === 1 ? undefined : { boxShadow: theme.shadow.hangingTag }
              }
            >
              <View className="absolute -left-2 -top-2 h-7 w-7 items-center justify-center rounded-pill bg-ink-primary">
                <Text className="font-jakarta-extrabold text-ink-action type-metadata">
                  {String(i + 1)}
                </Text>
              </View>
              <View className="w-14 items-center">
                {i === 2 ? (
                  <AlkansyaArt
                    service={fees}
                    conversion={conversion}
                    previous={0}
                    label=""
                    width={theme.space[10] + theme.space[1]}
                  />
                ) : (
                  <Icon
                    size={theme.icon.large + theme.space[2]}
                    color={
                      i === 0
                        ? theme.color.text.ownerAccent
                        : theme.color.text.secondary
                    }
                  />
                )}
              </View>
              <View className="min-w-0 flex-1 gap-1">
                <Text
                  translate={false}
                  className="font-jakarta-extrabold text-money-tabular text-ink-primary"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {panel.amount}
                </Text>
                <Text
                  className={`type-caption ${i === 2 ? 'text-ink-on-owner-tint' : 'text-ink-secondary'}`}
                >
                  {panel.text}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      <AppButton
        label="Back to ledger"
        actor="store-owner"
        onPress={() =>
          router.canGoBack()
            ? router.back()
            : withRange('/store-owner/earnings/ledger', range)
        }
      />
    </SubPage>
  );
}

const nextMonth = (month: string, step: -1 | 1) => {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + step;
  const date = new Date(Date.UTC(y, m, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Choose a custom window: the grid or the two date fields, never a day after today. */
export function CalendarScreen() {
  const today = manilaToday();
  const params = useLocalSearchParams<{ from?: string; to?: string }>();
  const [from, setFrom] = useState(params.from);
  const [to, setTo] = useState(params.to);
  const [month, setMonth] = useState((params.to ?? today).slice(0, 7));
  const [pickerError, setPickerError] = useState<string>();
  const backwards = !!from && !!to && to < from;
  const tooLong =
    !!from && !!to && !backwards && daysBetween(from, to) > MAX_RANGE_DAYS;
  const error = backwards
    ? copy('“To” is before “From”. Pick a later end date.')
    : tooLong
      ? copy('Pick 366 days or fewer.')
      : undefined;
  const ready = !!from && !!to && !error;

  const pick = (date: string) => {
    // First tap starts a range, the second ends it; a third starts again.
    if (!from || (from && to)) {
      setFrom(date);
      setTo(undefined);
    } else setTo(date);
  };
  async function field(end: 'from' | 'to') {
    setPickerError(undefined);
    try {
      const DateTimePickerAndroid = await loadBookingDateTimePicker();
      const noon = (date: string) => new Date(`${date}T12:00:00+08:00`);
      DateTimePickerAndroid.open({
        value: noon((end === 'from' ? from : to) ?? today),
        mode: 'date',
        timeZoneName: 'Asia/Manila',
        maximumDate: noon(today),
        onError: (e) => setPickerError(e.message),
        onValueChange: (_event, date) => {
          const picked = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Manila',
          }).format(date);
          if (end === 'from') setFrom(picked);
          else setTo(picked);
          setMonth(picked.slice(0, 7));
        },
      });
    } catch (e) {
      setPickerError((e as Error).message);
    }
  }
  const dateField = (end: 'from' | 'to', value: string | undefined) => (
    <View className="min-w-0 flex-1 gap-1">
      <Text className="font-jakarta-bold text-ink-primary type-caption">
        {end === 'from' ? copy('From') : copy('To')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy('{{end}}: {{date}}', {
          end: end === 'from' ? copy('From') : copy('To'),
          date: value
            ? shortRange({ from: value, to: value })
            : copy('not picked'),
        })}
        accessibilityState={{ invalid: end === 'to' && !!error } as object}
        onPress={() => void field(end)}
        testID={`field-${end}`}
        className={`min-h-target justify-center rounded-control border-2 bg-surface px-3 ${end === 'to' && error ? 'border-danger-foreground' : backwards && end === 'from' ? 'border-danger-foreground' : 'border-border-field'}`}
      >
        <Text
          translate={false}
          className={`type-body-owner ${value ? 'text-ink-primary' : 'text-ink-secondary'}`}
        >
          {value ? shortRange({ from: value, to: value }) : copy('Pick a date')}
        </Text>
      </Pressable>
    </View>
  );
  return (
    <SubPage
      testID="earnings-calendar"
      title={copy('Choose your dates')}
      sub={copy('Dates include both ends, Philippine time.')}
    >
      <WallCalendar
        month={month}
        from={from}
        to={to}
        today={today}
        invalid={!!error}
        onPick={pick}
        onMonth={(step) => setMonth(nextMonth(month, step))}
      />
      <View className="flex-row gap-3">
        {dateField('from', from)}
        {dateField('to', to)}
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          className="text-danger-foreground type-caption"
          testID="range-error"
        >
          {error}
        </Text>
      ) : null}
      {pickerError ? (
        <InlineNotice tone="danger" message={pickerError} />
      ) : null}
      <View className="gap-2">
        <AppButton
          label="Apply date range"
          actor="store-owner"
          disabled={!ready}
          onPress={() =>
            router.dismissTo({
              pathname: EARNINGS,
              params: { period: 'custom', from: from!, to: to! },
            })
          }
          testID="apply-range"
        />
        <AppButton
          label="Cancel"
          actor="store-owner"
          variant="ghost"
          onPress={backTo(EARNINGS)}
        />
      </View>
    </SubPage>
  );
}

/** One completed booking's earnings record: what dropped in, and what only passed through. */
export function RecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useOwnerBooking(Number(id));
  const b = booking.data;
  if (!b)
    return (
      <SubPage testID="earnings-record" title={copy('Earnings record')}>
        <Waiting error={booking.error} retry={() => void booking.refetch()} />
      </SubPage>
    );
  const who = b.shopper
    ? `${b.shopper.first_name} ${b.shopper.last_initial}.`
    : copy('Shopper');
  const parcels = b.parcels ?? [];
  const deferred = parcels
    .map((p) => p.deferred_cod)
    .filter((d): d is NonNullable<typeof d> => !!d && d.status !== 'cancelled');
  const premium = deferred.reduce(
    (sum, d) =>
      sum + Number(d.reimbursement_breakdown.options[0]?.premium_fee ?? 0),
    0,
  );
  // Per size, from the fee lines: "3 small parcels × ₱25", or the size's sum when fees differ.
  const sizes = new Map<string, number[]>();
  for (const line of b.fee_breakdown?.line_items ?? [])
    sizes.set(line.size_category, [
      ...(sizes.get(line.size_category) ?? []),
      Number(line.allocated_fee),
    ]);
  const conversion = Number(b.earned?.cod_conversion_fee ?? 0);
  const rates = [
    ...new Set(
      (b.payment_breakdown?.parcels ?? [])
        .map((p) => p.cod_conversion_rate)
        .filter((r): r is string => !!r && Number(r) > 0),
    ),
  ];
  const codAmount = b.payment_breakdown?.totals.cod_amount;
  const shopperTotal = b.payment_breakdown?.totals.grand_total;
  return (
    <SubPage
      testID="earnings-record"
      title={copy('Earnings record')}
      sub={`${who} #${b.id}`}
      onRefresh={() => booking.refetch()}
    >
      <Resibo
        title={`${who} #${b.id}`}
        sub={sizesOf(parcels)}
        testID="record-slip"
      >
        <View className="flex-row flex-wrap items-center justify-between gap-2 pt-3">
          <View className="gap-1">
            <TypeChip type={b.booking_type} />
            <Text className="text-ink-secondary type-metadata">
              {deferred.length > 0
                ? copy('{{count}} parcels, Deferred COD', {
                    count: parcels.length,
                  })
                : copy('{{count}} parcels', { count: parcels.length })}
            </Text>
          </View>
          {b.status === 'completed' ? (
            <Stamp label={copy('Completed')} tone="ok" small still />
          ) : null}
        </View>
        {b.earned ? (
          <>
            <View className="mb-1 mt-3 gap-1">
              <Text className="font-jakarta-bold text-ink-secondary type-caption">
                {copy('Into your alkansya')}
              </Text>
              <Text
                className="font-jakarta-extrabold text-display text-ink-primary"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {peso(b.earned.total)}
              </Text>
            </View>
            {[...sizes].map(([size, fees]) => {
              const each = fees[0]!;
              const same = fees.every((f) => f === each);
              const sum = fees.reduce((a, f) => a + f, 0);
              return (
                <SlipRow
                  key={size}
                  label={
                    same
                      ? copy('{{count}} {{size}} parcels × {{each}}', {
                          count: fees.length,
                          size,
                          each: roundPeso(each),
                        })
                      : copy('{{count}} {{size}} parcels', {
                          count: fees.length,
                          size,
                        })
                  }
                  value={peso(sum)}
                />
              );
            })}
            {conversion > 0 ? (
              <SlipRow
                label={
                  rates.length === 1 && codAmount
                    ? copy('Conversion: {{cod}} × {{rate}}%', {
                        cod: roundPeso(Number(codAmount)),
                        rate: Number(rates[0]),
                      })
                    : copy('COD conversion fee')
                }
                value={peso(conversion)}
              />
            ) : null}
          </>
        ) : (
          <View className="py-3">
            <InlineNotice
              tone="warning"
              message={copy('This booking isn’t counted as earnings yet.')}
              detail={copy(
                'Its fee counts once the booking is completed and its payment confirmed.',
              )}
            />
          </View>
        )}
        {codAmount && Number(codAmount) > 0 ? (
          <View className="-mx-4 mt-3 gap-1 border-t-2 border-dashed border-border-progress-idle px-4 pt-3">
            <Text className="font-jakarta-extrabold text-ink-secondary type-caption">
              {copy('Passed through, not income')}
            </Text>
            <SlipRow
              label={copy('COD amount to courier')}
              value={peso(codAmount)}
            />
            {shopperTotal ? (
              <SlipRow
                label={copy('Total the shopper paid')}
                value={peso(shopperTotal)}
                strong
              />
            ) : null}
          </View>
        ) : null}
      </Resibo>
      {premium > 0 ? (
        <TapedNote title={copy('Not counted yet')} testID="record-premium">
          <Text className="font-jakarta-extrabold text-ink-primary type-section-title">
            {copy('{{amount}} Deferred COD premium', { amount: peso(premium) })}
          </Text>
          <Text className="text-ink-secondary type-caption">
            {copy(
              'The shopper paid it, but the earnings total doesn’t count premiums yet.',
            )}
          </Text>
        </TapedNote>
      ) : null}
      <Text className="text-ink-secondary type-metadata">
        {copy('Fees before your costs and credit purchases.')}
      </Text>
      <AppButton
        label="Back to ledger"
        actor="store-owner"
        variant="secondary"
        onPress={() =>
          router.canGoBack()
            ? router.back()
            : router.replace('/store-owner/earnings/ledger')
        }
      />
    </SubPage>
  );
}
