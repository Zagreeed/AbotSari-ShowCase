import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Info, WarningCircle, WifiSlash } from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { Valance } from '@/components/ui/valance';
import { useBleed } from '@/features/auth/components/auth-sign';
import { BookingApiError } from '@/features/booking/booking-api';
import { useOnline } from '@/features/booking/booking-ui';
import { peso } from '@/features/booking/draft';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { backTo, OwnerOnly } from '../application-ui';
import {
  unknownResult,
  useAccessStatus,
  useCancelTopUp,
  useCreditPlans,
  useCreditPurchase,
  type CreditPurchase,
} from '../my-store-api';
import { Problem } from '../owner-chrome';
import { openCheckout, openerNavigates } from './checkout';
import { CREDITS, planPath } from './credits-screens';
import {
  BackBar,
  BalanceTicket,
  Facts,
  HookedCard,
  packOfPurchase,
  SecureLine,
  TopUpSlip,
} from './credits-ui';

/**
 * What one top-up's page shows, from the server's answer and nothing else. `via` says how the owner
 * got here: `return` (the payment page sent them back), `dismissed` (they closed it), or nothing
 * (the waiting tag, a history row). A waiting top-up after `return` might be mid-payment, so it is
 * "still checking"; otherwise it is "not finished", with Continue paying and Cancel.
 */
export type Phase =
  | 'checking'
  | 'still'
  | 'offline'
  | 'closed'
  | 'not-finished'
  | 'busy'
  | 'success'
  | 'failed'
  | 'other';

export function phaseOf({
  purchase,
  fetching,
  online,
  via,
  busy,
}: {
  purchase: CreditPurchase | undefined;
  fetching: boolean;
  online: boolean;
  via: string | undefined;
  busy: boolean;
}): Phase {
  if (!purchase) return online ? 'checking' : 'offline';
  switch (purchase.status) {
    case 'confirmed':
      return 'success';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'closed';
    case 'pending':
      if (!online) return 'offline';
      if (fetching) return 'checking';
      if (busy) return 'busy';
      return via === 'return' ? 'still' : 'not-finished';
    default:
      return 'other';
  }
}

const ANNOUNCE: Partial<Record<Phase, string>> = {
  checking: 'Checking your payment',
  still: 'We’re still checking this payment',
  offline: 'You’re offline. Nothing has failed.',
  closed: 'This top-up closed. No credits were added.',
  'not-finished': 'Payment not finished. No credits were added.',
  busy: 'A payment is still going through',
  success: 'Your credits are here',
  failed: 'Checkout didn’t start. No credits were added.',
};

function Lead({ title, sub }: { title: string; sub: string }) {
  return (
    <View className="gap-1">
      <Text
        accessibilityRole="header"
        className="font-jakarta-extrabold text-screen-title text-ink-primary"
      >
        {title}
      </Text>
      <Text translate={false} className="text-ink-secondary type-body-owner">
        {sub}
      </Text>
    </View>
  );
}

function Box({
  tone,
  title,
  body,
  offline = false,
}: {
  tone: 'warning' | 'danger' | 'neutral';
  title: string;
  body: string;
  offline?: boolean;
}) {
  const Icon = offline ? WifiSlash : tone === 'neutral' ? Info : WarningCircle;
  return (
    <View
      accessibilityRole="alert"
      className={`flex-row items-start gap-3 rounded-panel px-4 py-3 ${tone === 'danger' ? 'bg-danger-surface' : tone === 'warning' ? 'bg-warning-surface' : 'border border-border bg-surface'}`}
    >
      <Icon
        size={theme.icon.standard}
        color={
          tone === 'danger'
            ? theme.color.status.danger.foreground
            : tone === 'warning'
              ? theme.booking.color.scheduled
              : theme.color.text.secondary
        }
      />
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-ink-primary type-label">{title}</Text>
        <Text translate={false} className="text-ink-secondary type-caption">
          {body}
        </Text>
      </View>
    </View>
  );
}

/** "Checking your payment…" with three waiting dots. The words carry it; the dots stay still. */
function Checking() {
  return (
    <View
      accessible
      accessibilityLabel={copy('Checking your payment')}
      accessibilityState={{ busy: true }}
      className="flex-row items-center justify-center gap-3 rounded-panel bg-sand-well p-4"
      testID="checking"
    >
      <View className="flex-row gap-1">
        {[0, 1, 2].map((i) => (
          <View key={i} className="h-2 w-2 rounded-pill bg-booking-scheduled" />
        ))}
      </View>
      <Text className="font-jakarta-bold text-body-owner text-ink-primary">
        Checking your payment…
      </Text>
    </View>
  );
}

/** One top-up's page: Confirming, Payment not finished, Success or Failed, chosen by the server. */
export function PurchaseScreen() {
  const params = useLocalSearchParams<{ id: string; via?: string }>();
  const id = Number(params.id);
  const purchase = useCreditPurchase(id);
  const access = useAccessStatus();
  const plans = useCreditPlans();
  const cancel = useCancelTopUp(id);
  const online = useOnline();
  const bleed = useBleed();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();
  const [opening, setOpening] = useState(false);
  const data = purchase.data;
  const phase = phaseOf({
    purchase: data,
    fetching: purchase.isFetching && !cancel.isPending,
    online,
    via: params.via,
    busy,
  });

  useEffect(() => {
    const line = ANNOUNCE[phase];
    if (line) AccessibilityInfo.announceForAccessibility(copy(line));
  }, [phase]);

  const checkAgain = () => {
    setBusy(false);
    setNote(undefined);
    void purchase.refetch();
  };

  async function continuePaying(url: string) {
    setNote(undefined);
    setOpening(true);
    try {
      const exit = await openCheckout(url);
      // On Android a return arrives as its own link and opens this top-up afresh.
      if (!openerNavigates(exit)) return;
      router.setParams({ via: exit === 'returned' ? 'return' : 'dismissed' });
      void purchase.refetch();
    } catch (error) {
      setNote((error as Error).message);
    } finally {
      setOpening(false);
    }
  }

  function cancelTopUp() {
    setNote(undefined);
    cancel.mutate(undefined, {
      onSuccess: (result) => {
        if (result.status === 'cancelled') router.replace(CREDITS);
      },
      onError: (caught) => {
        const error = caught as BookingApiError;
        if (error.code === 'CREDIT_PAYMENT_IN_PROGRESS') setBusy(true);
        else if (unknownResult(error))
          setNote(
            copy(
              'We couldn’t confirm the cancel. This top-up is being checked again.',
            ),
          );
        else setNote(error.message);
      },
    });
  }

  const tryAgain = () => {
    const plan = plans.data?.find((p) => p.code === data?.plan_code);
    router.replace(plan ? planPath(plan.id) : CREDITS);
  };
  const history = () => router.push('/store-owner/credits/history');
  const back = backTo(CREDITS);

  if (!data) {
    const failed = purchase.error && !purchase.isFetching;
    return (
      <OwnerOnly>
        <AppScreen
          testID="credit-purchase"
          header={<BackBar onBack={back} brand />}
        >
          <View className="gap-6 pb-4">
            <Lead
              title={copy('Confirming your payment')}
              sub={copy('Purchase #{{id}}', { id })}
            />
            {!online ? (
              <Box
                tone="neutral"
                offline
                title={copy('You’re offline')}
                body={copy(
                  'We’ll check this payment when your connection is back. Nothing has failed.',
                )}
              />
            ) : failed ? (
              <Problem
                title={copy('We couldn’t check this top-up')}
                body={purchase.error!.message}
                retry={checkAgain}
                retryLabel={copy('Check again')}
              >
                <AppButton
                  label="View purchase history"
                  actor="store-owner"
                  variant="secondary"
                  onPress={history}
                />
              </Problem>
            ) : (
              <Checking />
            )}
          </View>
        </AppScreen>
      </OwnerOnly>
    );
  }

  const pack = packOfPurchase(data);
  const ready = access.data?.available_credits;
  const readyText =
    ready === undefined
      ? '–'
      : copy('{{count}} credits, unchanged', { count: ready });
  const sub = copy('Purchase #{{id}}, {{plan}}', {
    id: data.id,
    plan: data.plan_name,
  });
  const valance = (
    <View className={bleed}>
      <Valance className="bg-action-owner" size={theme.space[6]} />
    </View>
  );
  const notice = note ? <InlineNotice tone="danger" message={note} /> : null;

  let body: ReactNode;
  // The page's buttons end the scroll; they are never pinned over the slip.
  let footer: ReactNode;

  if (phase === 'success') {
    body = (
      <>
        <View className={`h-16 ${bleed}`}>
          <Bunting compact still />
        </View>
        <Lead title={copy('Your credits are here')} sub={sub} />
        <HookedCard
          pack={pack}
          hooked={false}
          stamp={{ label: copy('Added'), tone: 'ok' }}
        />
        <TopUpSlip purchase={data} />
        {access.data ? (
          <BalanceTicket
            ready={access.data.available_credits}
            title={copy('Ready for new parcels')}
            body={copy(
              '{{reserved}} more are set aside for accepted bookings. Balance {{balance}}.',
              {
                reserved: access.data.reserved_credits,
                balance: access.data.credit_balance,
              },
            )}
          />
        ) : null}
        <Text className="text-center text-ink-secondary type-caption">
          {copy(
            'A top-up doesn’t open or pause your store. Check it on My store.',
          )}
        </Text>
      </>
    );
    footer = (
      <AppButton
        label="Back to my store"
        actor="store-owner"
        onPress={() => router.dismissTo('/store-owner/store')}
        testID="back-to-store"
      />
    );
  } else if (phase === 'failed') {
    body = (
      <>
        {valance}
        <Lead title={copy('Checkout didn’t start')} sub={sub} />
        <HookedCard
          pack={pack}
          stamp={{ label: copy('Not started'), tone: 'bad' }}
        />
        <Box
          tone="danger"
          title={copy('No credits were added')}
          body={copy(
            'You weren’t charged. The payment page couldn’t be opened, so nothing was paid.',
          )}
        />
        <Facts
          rows={[
            [
              copy('Reason'),
              data.rejection_reason || copy('Checkout could not be started.'),
            ],
            [copy('Amount'), peso(data.amount)],
            [
              copy('Ready credits'),
              ready === undefined
                ? '–'
                : copy('{{count}}, unchanged', { count: ready }),
            ],
          ]}
        />
      </>
    );
    footer = (
      <View className="gap-2">
        <AppButton
          label="Try again"
          actor="store-owner"
          onPress={tryAgain}
          testID="try-again"
        />
        <AppButton
          label="View purchase history"
          actor="store-owner"
          variant="secondary"
          onPress={history}
        />
      </View>
    );
  } else if (phase === 'not-finished' || phase === 'busy') {
    body = (
      <>
        {valance}
        <Lead title={copy('Payment not finished')} sub={sub} />
        <HookedCard
          pack={pack}
          stamp={{ label: copy('Not paid yet'), tone: 'hold' }}
        />
        <Box
          tone="neutral"
          title={copy('No credits were added')}
          body={copy(
            'We haven’t received a payment for this top-up yet. Pick up where you left off, or cancel it.',
          )}
        />
        <Facts
          rows={[
            [copy('Amount to pay'), peso(data.amount)],
            [copy('Ready now'), readyText],
          ]}
        />
        {phase === 'busy' ? (
          <Box
            tone="warning"
            title={copy('A payment is still going through')}
            body={copy('Check again in a moment.')}
          />
        ) : null}
        {purchase.error && !purchase.isFetching ? (
          <InlineNotice
            tone="warning"
            message={copy('The last check didn’t go through.')}
            detail={purchase.error.message}
          />
        ) : null}
      </>
    );
    footer = (
      <View className="gap-2">
        {notice}
        {phase === 'busy' || !data.checkout_url ? (
          <AppButton
            label="Check payment"
            actor="store-owner"
            onPress={checkAgain}
            testID="check-payment"
          />
        ) : (
          <>
            <AppButton
              label="Continue paying"
              actor="store-owner"
              loading={opening}
              disabled={opening || cancel.isPending}
              onPress={() => void continuePaying(data.checkout_url!)}
              testID="continue-paying"
            />
            <SecureLine />
          </>
        )}
        <AppButton
          label="Cancel this top-up"
          actor="store-owner"
          variant="ghost"
          tone="danger"
          loading={cancel.isPending}
          disabled={cancel.isPending || opening}
          onPress={cancelTopUp}
          testID="cancel-topup"
        />
      </View>
    );
  } else {
    // Confirming: checking, still checking, offline, closed, or a status the app has no page for.
    const stamp =
      phase === 'checking'
        ? copy('Checking')
        : phase === 'still'
          ? copy('Still checking')
          : phase === 'offline'
            ? copy('Offline')
            : phase === 'closed'
              ? copy('Closed')
              : copy('On record');
    body = (
      <>
        {valance}
        <Lead title={copy('Confirming your payment')} sub={sub} />
        <HookedCard
          pack={pack}
          stamp={{ label: stamp, tone: phase === 'closed' ? 'off' : 'hold' }}
        />
        <Facts
          rows={[
            [copy('Amount'), peso(data.amount)],
            [
              copy('Ready now'),
              ready === undefined
                ? '–'
                : copy('{{count}} credits', { count: ready }),
            ],
            ...(phase === 'closed'
              ? []
              : ([
                  [
                    copy('Will be added'),
                    copy('{{count}} credits', { count: data.parcel_credits }),
                  ],
                ] as [string, string][])),
          ]}
        />
        {phase === 'checking' ? (
          <Checking />
        ) : phase === 'still' ? (
          <Box
            tone="warning"
            title={copy('We’re still checking')}
            body={copy(
              'We haven’t heard from the payment provider about this payment yet. If you paid, your credits appear here. Don’t pay again.',
            )}
          />
        ) : phase === 'offline' ? (
          <Box
            tone="neutral"
            offline
            title={copy('You’re offline')}
            body={copy(
              'We’ll check this payment when your connection is back. Nothing has failed.',
            )}
          />
        ) : phase === 'closed' ? (
          <Box
            tone="neutral"
            title={copy('This top-up closed')}
            body={copy(
              'No payment was received, so no credits were added. Pick a card to start a new top-up.',
            )}
          />
        ) : (
          <Box
            tone="neutral"
            title={copy('This top-up is on record')}
            body={copy('See its status in your purchase history.')}
          />
        )}
        {purchase.error && phase === 'still' ? (
          <InlineNotice
            tone="warning"
            message={copy('The last check didn’t go through.')}
            detail={purchase.error.message}
          />
        ) : null}
      </>
    );
    footer =
      phase === 'checking' ? undefined : (
        <View className="gap-2">
          {phase === 'still' ? (
            <AppButton
              label="Check again"
              actor="store-owner"
              onPress={checkAgain}
              testID="check-again"
            />
          ) : phase === 'closed' ? (
            <AppButton
              label="Pick a card"
              actor="store-owner"
              onPress={() => router.replace(CREDITS)}
              testID="pick-card"
            />
          ) : null}
          <AppButton
            label="View purchase history"
            actor="store-owner"
            variant="secondary"
            onPress={history}
          />
        </View>
      );
  }

  return (
    <OwnerOnly>
      <AppScreen
        testID={`credit-purchase-${phase}`}
        header={<BackBar onBack={back} brand />}
      >
        <View className="gap-6 pb-4">
          {body}
          {footer ? <View className="pt-2">{footer}</View> : null}
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}
