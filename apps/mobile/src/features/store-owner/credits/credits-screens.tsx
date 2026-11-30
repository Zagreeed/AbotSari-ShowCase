import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowClockwise,
  BookOpen,
  CaretRight,
  CheckCircle,
  ClockCounterClockwise,
  Coins,
  Receipt,
} from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { peso } from '@/features/booking/draft';
import { methodName } from '@/features/booking/wallets';
import { shortDate } from '@/features/review/review-ui';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { backTo, OfflineLine, OwnerOnly } from '../application-ui';
import {
  useAccessStatus,
  useCreditLedger,
  useCreditPlans,
  useCreditPurchases,
  WAITING,
  type CreditLedgerEntry,
  type CreditPurchase,
} from '../my-store-api';
import { LinkRow, Notice, Panel } from '../my-store-ui';
import { Problem, Skeleton } from '../owner-chrome';
import {
  BackBar,
  BalanceTicket,
  CreditSign,
  CreditsSkeleton,
  Facts,
  planArt,
  purchaseLook,
  Rack,
  RackSkeleton,
  WaitTag,
  type DoorTone,
} from './credits-ui';
import { Stamp } from '@/features/booking/booking-line';

export const CREDITS = '/store-owner/credits' as const;
export const purchasePath = (id: number) =>
  `/store-owner/credits/purchases/${id}` as const;
export const planPath = (id: number) =>
  `/store-owner/credits/plans/${id}` as const;

/** The waiting top-up, if any: the backend allows one `pending` purchase per store. */
export const waitingOf = (pages: { data: CreditPurchase[] }[] | undefined) =>
  pages?.flatMap((p) => p.data).find((p) => p.status === WAITING);

function Page({
  testID,
  brand = false,
  back = '/store-owner/store',
  awning = false,
  onRefresh,
  children,
}: {
  testID: string;
  brand?: boolean;
  /** Where Back goes when the page was opened cold. */
  back?: '/store-owner/store' | typeof CREDITS;
  /** The page opens on a `CreditSign`, which carries Back up under the status bar. */
  awning?: boolean;
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}) {
  return (
    <OwnerOnly>
      <AppScreen
        testID={testID}
        onRefresh={onRefresh}
        inset={
          awning
            ? { className: 'bg-action-owner', statusBar: 'light' }
            : undefined
        }
        header={
          awning ? undefined : <BackBar onBack={backTo(back)} brand={brand} />
        }
      >
        <View className="gap-6 pb-4">{children}</View>
      </AppScreen>
    </OwnerOnly>
  );
}

/**
 * Parcel credits: the awning with the store's counts, then the rack of packs. Which page shows is
 * the server's: `available_credits` 0 is the empty page, `credits_low` the low page (until the
 * owner asks to browse), anything else the rack.
 */
export function CreditsScreen() {
  const { show } = useLocalSearchParams<{ show?: string }>();
  const access = useAccessStatus();
  const plans = useCreditPlans();
  const purchases = useCreditPurchases();
  const waiting = waitingOf(purchases.data?.pages);
  const refresh = () =>
    Promise.all([access.refetch(), plans.refetch(), purchases.refetch()]);
  const offline = (
    <OfflineLine
      consequence={copy(
        'These counts may be out of date. Buying credits needs a connection.',
      )}
    />
  );

  if (!access.data && !access.error)
    return (
      <Page testID="credits" onRefresh={refresh} awning>
        <CreditsSkeleton onBack={backTo('/store-owner/store')} />
        {offline}
      </Page>
    );
  if (!access.data)
    return (
      <Page testID="credits" onRefresh={refresh}>
        {offline}
        <Problem
          title={copy('Your credits didn’t load')}
          body={access.error?.message ?? ''}
          retry={() => void access.refetch()}
          retryLabel={copy('Reload credits')}
        >
          <AppButton
            label="Back to my store"
            actor="store-owner"
            variant="secondary"
            onPress={() => router.dismissTo('/store-owner/store')}
          />
        </Problem>
      </Page>
    );

  const counts = access.data;
  const tone: DoorTone =
    counts.available_credits <= 0 ? 'zero' : counts.credits_low ? 'low' : 'ok';
  const back = backTo('/store-owner/store');
  const tag = waiting ? (
    <WaitTag
      purchase={waiting}
      onContinue={() => router.push(purchasePath(waiting.id))}
    />
  ) : null;

  if (tone === 'low' && show !== 'packs')
    return (
      <Page testID="credits-low" onRefresh={refresh} awning>
        <CreditSign
          title={copy('Time for a top-up?')}
          sub={copy('{{count}} parcel credits are ready', {
            count: counts.available_credits,
          })}
          onBack={back}
        />
        {offline}
        {tag}
        <BalanceTicket
          ready={counts.available_credits}
          title={copy('{{count}} set aside for accepted bookings', {
            count: counts.reserved_credits,
          })}
          body={copy(
            'Balance {{count}} credits. Set-aside credits are used when each parcel arrives.',
            { count: counts.credit_balance },
          )}
        />
        <Notice
          tone="warning"
          title={copy('You can still serve accepted bookings')}
          body={copy(
            'Each parcel in a new request needs one ready credit. Top up before you run out.',
          )}
        />
        {/* At the end of the page, not pinned: the owner reads the counts first. */}
        <View className="gap-2">
          <AppButton
            label="Browse credit packages"
            actor="store-owner"
            onPress={() => router.setParams({ show: 'packs' })}
            testID="browse-packs"
          />
          <AppButton
            label="View accepted parcels"
            actor="store-owner"
            variant="secondary"
            onPress={() => router.push('/store-owner/parcels')}
          />
        </View>
      </Page>
    );

  return (
    <Page testID="credits" onRefresh={refresh} awning>
      <CreditSign
        title={copy('Parcel credits')}
        sub={
          tone === 'zero'
            ? copy('Top up to take requests again')
            : copy('Pick a card from the rack')
        }
        facts={copy('One credit per parcel you receive. They never expire.')}
        onBack={back}
      />
      {offline}
      {tag}
      {purchases.error && !purchases.data ? (
        <InlineNotice
          tone="warning"
          message={copy('We couldn’t check for a waiting top-up.')}
          detail={copy('Pull down to check again.')}
        />
      ) : null}
      {tone === 'zero' ? (
        <Notice
          tone="danger"
          title={copy('New requests are on hold')}
          body={
            counts.reserved_credits > 0
              ? copy(
                  'Each new request needs one ready credit per parcel. The {{count}} set aside for accepted parcels are safe.',
                  { count: counts.reserved_credits },
                )
              : copy('Each new request needs one ready credit per parcel.')
          }
        />
      ) : null}
      {plans.error && !plans.data ? (
        <Problem
          title={copy('Credit packs didn’t load')}
          body={plans.error.message}
          retry={() => void plans.refetch()}
          retryLabel={copy('Reload credit packs')}
        />
      ) : !plans.data ? (
        <RackSkeleton />
      ) : plans.data.length === 0 ? (
        <Notice
          tone="warning"
          title={copy('No credit packs on sale')}
          body={copy('Check back later. Your current credits keep working.')}
        />
      ) : (
        <View testID="rack">
          <View className="h-12">
            <Bunting compact />
          </View>
          <Rack
            plans={plans.data}
            onOpen={(plan) => router.push(planPath(plan.id))}
          />
        </View>
      )}
      <Panel>
        <LinkRow
          icon={ClockCounterClockwise}
          title={copy('Purchase history')}
          detail={copy('Waiting and confirmed top-ups')}
          onPress={() => router.push('/store-owner/credits/history')}
          testID="history-row"
        />
        <LinkRow
          divided
          icon={BookOpen}
          title={copy('How credits work')}
          detail={copy(
            'Set aside when you accept, used when the parcel arrives',
          )}
          onPress={() => router.push('/store-owner/credits/how')}
          testID="how-row"
        />
      </Panel>
    </Page>
  );
}

/** One line under a top-up: what happened, from the server's own fields. */
function purchaseLine(purchase: CreditPurchase) {
  const id = copy('Purchase #{{id}}.', { id: purchase.id });
  switch (purchase.status) {
    case 'confirmed':
      return `${id} ${
        purchase.payment?.payment_method
          ? copy('Paid {{date}} by {{wallet}}', {
              date: shortDate(purchase.confirmed_at),
              wallet: methodName(purchase.payment.payment_method),
            })
          : copy('Paid {{date}}', { date: shortDate(purchase.confirmed_at) })
      }`;
    case 'failed':
    case 'rejected':
      return `${id} ${purchase.rejection_reason || copy('No credits were added.')}`;
    default:
      return `${id} ${copy('Started {{date}}', { date: shortDate(purchase.submitted_at) })}`;
  }
}

function PurchaseRow({
  purchase,
  divided,
}: {
  purchase: CreditPurchase;
  divided: boolean;
}) {
  const look = purchaseLook(purchase.status);
  const art = planArt(purchase.plan_code);
  const body = (
    <>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className={`h-prominent w-10 items-center justify-center rounded-control ${art.card}`}
        style={{ boxShadow: theme.shadow.hangingTag }}
      >
        <Text
          className={`font-jakarta-extrabold text-body-owner ${art.ink}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {String(purchase.parcel_credits)}
        </Text>
      </View>
      {/* The amount shares only the title's line, so the line and the stamp get the whole column. */}
      <View className="min-w-0 flex-1 items-start gap-1">
        <View className="flex-row items-start gap-2 self-stretch">
          <Text
            translate={false}
            className="min-w-0 flex-1 text-ink-primary type-label"
          >
            {copy('{{plan}}, {{count}} credits', {
              plan: purchase.plan_name,
              count: purchase.parcel_credits,
            })}
          </Text>
          <Text
            translate={false}
            className="font-jakarta-extrabold text-body-owner text-ink-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(purchase.amount)}
          </Text>
          {look.opens ? (
            <CaretRight
              size={theme.icon.medium}
              color={theme.color.text.secondary}
            />
          ) : (
            <View style={{ width: theme.icon.medium }} />
          )}
        </View>
        <Text translate={false} className="text-ink-secondary type-caption">
          {purchaseLine(purchase)}
        </Text>
        <Stamp label={copy(look.word)} tone={look.stamp} small still />
      </View>
    </>
  );
  const row = `min-h-16 flex-row items-start gap-3 py-3 ${divided ? 'border-t border-border' : ''}`;
  return look.opens ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy(
        '{{plan}}, {{count}} credits, {{amount}}. {{status}}. {{line}}',
        {
          plan: purchase.plan_name,
          count: purchase.parcel_credits,
          amount: peso(purchase.amount),
          status: copy(look.word),
          line: purchaseLine(purchase),
        },
      )}
      accessibilityHint={copy('Opens this top-up')}
      onPress={() => router.push(purchasePath(purchase.id))}
      testID={`purchase-${purchase.id}`}
      className={`${row} active:bg-pressed-row`}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible testID={`purchase-${purchase.id}`} className={row}>
      {body}
    </View>
  );
}

const LEDGER: Record<string, string> = {
  purchase_credit: 'Credits bought',
  parcel_debit: 'Parcel received',
  adjustment_credit: 'Adjustment',
  adjustment_debit: 'Adjustment',
  reversal: 'Reversal',
  welcome_credit: 'Welcome credits',
};

function LedgerRow({
  entry,
  divided,
}: {
  entry: CreditLedgerEntry;
  divided: boolean;
}) {
  const label = LEDGER[entry.entry_type];
  if (!label && __DEV__)
    console.warn(`[credits] unmapped ledger entry "${entry.entry_type}"`);
  const plus = entry.delta > 0;
  return (
    <View
      className={`min-h-12 flex-row items-center gap-3 py-3 ${divided ? 'border-t border-border' : ''}`}
    >
      <Text
        translate={false}
        className={`w-12 rounded-control py-1 text-center font-jakarta-extrabold text-body-owner ${plus ? 'bg-success-surface text-success-foreground' : 'bg-sand-well text-ink-primary'}`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {plus ? `+${entry.delta}` : String(entry.delta)}
      </Text>
      <View className="min-w-0 flex-1">
        <Text className="text-ink-primary type-label">
          {label ? copy(label) : copy('Credit change')}
        </Text>
        <Text translate={false} className="text-ink-secondary type-caption">
          {entry.booking_id
            ? copy('#{{id}}, {{date}}', {
                id: entry.booking_id,
                date: shortDate(entry.occurred_at),
              })
            : shortDate(entry.occurred_at)}
        </Text>
      </View>
    </View>
  );
}

function More({
  show,
  loading,
  onPress,
  label,
}: {
  show: boolean;
  loading: boolean;
  onPress: () => void;
  label: string;
}) {
  return show ? (
    <AppButton
      label={label}
      actor="store-owner"
      variant="sand"
      icon={ArrowClockwise}
      loading={loading}
      disabled={loading}
      onPress={onPress}
    />
  ) : null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-section-title text-ink-primary"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

function Empty({ icon: Icon, text }: { icon: typeof Coins; text: string }) {
  return (
    <View className="flex-row items-center gap-3 rounded-panel bg-surface p-4">
      <Icon size={theme.icon.standard} color={theme.color.text.secondary} />
      <Text className="min-w-0 flex-1 text-ink-secondary type-body-owner">
        {text}
      </Text>
    </View>
  );
}

/** Credit purchases: every top-up with its status, then every change to the balance. */
export function CreditHistoryScreen() {
  const purchases = useCreditPurchases();
  const ledger = useCreditLedger();
  const bought = purchases.data?.pages.flatMap((p) => p.data) ?? [];
  const entries = ledger.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <Page
      testID="credit-history"
      brand
      back={CREDITS}
      onRefresh={() => Promise.all([purchases.refetch(), ledger.refetch()])}
    >
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="font-jakarta-extrabold text-screen-title text-ink-primary"
        >
          Credit purchases
        </Text>
        <Text className="text-ink-secondary type-body-owner">
          {copy('Your store’s top-ups and credit changes.')}
        </Text>
      </View>
      <OfflineLine consequence={copy('This history may be out of date.')} />
      <Section title={copy('Top-ups')}>
        {purchases.error && !purchases.data ? (
          <Problem
            title={copy('Top-ups didn’t load')}
            body={purchases.error.message}
            retry={() => void purchases.refetch()}
            retryLabel={copy('Reload top-ups')}
          />
        ) : !purchases.data ? (
          <Skeleton />
        ) : bought.length === 0 ? (
          <Empty
            icon={Coins}
            text={copy('No top-ups yet. Cards you buy show here.')}
          />
        ) : (
          <>
            <Panel>
              {bought.map((p, i) => (
                <PurchaseRow key={p.id} purchase={p} divided={i > 0} />
              ))}
            </Panel>
            <More
              show={purchases.hasNextPage}
              loading={purchases.isFetchingNextPage}
              onPress={() => void purchases.fetchNextPage()}
              label={copy('More top-ups')}
            />
          </>
        )}
      </Section>
      <Section title={copy('Credit activity')}>
        {ledger.error && !ledger.data ? (
          <Problem
            title={copy('Credit activity didn’t load')}
            body={ledger.error.message}
            retry={() => void ledger.refetch()}
            retryLabel={copy('Reload activity')}
          />
        ) : !ledger.data ? (
          <Skeleton />
        ) : entries.length === 0 ? (
          <Empty icon={Receipt} text={copy('No credit changes yet.')} />
        ) : (
          <>
            <Panel>
              {entries.map((e, i) => (
                <LedgerRow key={e.id} entry={e} divided={i > 0} />
              ))}
            </Panel>
            <More
              show={ledger.hasNextPage}
              loading={ledger.isFetchingNextPage}
              onPress={() => void ledger.fetchNextPage()}
              label={copy('More activity')}
            />
          </>
        )}
      </Section>
    </Page>
  );
}

const PATH: [string, string, 'set' | 'used' | 'back'][] = [
  ['You accept a booking', 'One credit per parcel is set aside.', 'set'],
  ['The parcel arrives', 'Its set-aside credit is used, once.', 'used'],
  ['Cancelled before it arrives', 'The credit goes back to ready.', 'back'],
];

/** How credits work: static, and only what the backend actually does with them. */
export function HowCreditsWorkScreen() {
  return (
    <Page testID="credits-how" brand back={CREDITS}>
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="font-jakarta-extrabold text-screen-title text-ink-primary"
        >
          A credit follows each parcel
        </Text>
        <Text className="text-ink-secondary type-body-owner">
          {copy('Small or medium, each parcel uses one credit.')}
        </Text>
      </View>
      <View className="gap-4">
        {PATH.map(([title, body, coin], i) => (
          <View key={title} className="flex-row gap-3">
            <View className="items-center">
              <View
                className={`h-10 w-10 items-center justify-center rounded-pill border-2 ${coin === 'used' ? 'border-booking-scheduled bg-accent-peach' : coin === 'set' ? 'border-booking-scheduled bg-warning-surface' : 'border-border-add-edge bg-surface'}`}
              >
                <Coins
                  size={theme.icon.medium}
                  color={
                    coin === 'used'
                      ? theme.color.decor.onCoin
                      : theme.booking.color.scheduled
                  }
                />
              </View>
              {i < PATH.length - 1 ? (
                <View
                  className="mt-1 flex-1 bg-border-progress-idle"
                  style={{ width: theme.border.focus }}
                />
              ) : null}
            </View>
            <View className="min-w-0 flex-1 gap-1 pb-2">
              <Text className="text-ink-primary type-label">{title}</Text>
              <Text className="text-ink-secondary type-caption">{body}</Text>
            </View>
          </View>
        ))}
      </View>
      <Section title={copy('Example booking, 3 parcels')}>
        <Facts
          rows={[
            [copy('Parcel 1, received'), copy('1 credit used')],
            [copy('Parcel 2, on the way'), copy('1 credit set aside')],
            [copy('Parcel 3, on the way'), copy('1 credit set aside')],
          ]}
        />
      </Section>
      <View className="flex-row items-start gap-3 rounded-panel bg-success-surface px-4 py-3">
        <CheckCircle
          size={theme.icon.standard}
          color={theme.color.status.success.foreground}
        />
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-ink-primary type-label">
            No expiry, no monthly reset
          </Text>
          <Text className="text-ink-on-success-surface type-caption">
            {copy('Unused credits stay ready for future parcels.')}
          </Text>
        </View>
      </View>
    </Page>
  );
}
