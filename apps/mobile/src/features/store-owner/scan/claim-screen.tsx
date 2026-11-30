import { useMutation, type UseQueryResult } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowClockwise,
  ArrowDownLeft,
  Clock,
  HandArrowUp,
  Money,
  Package,
  Prohibit,
  QrCode,
} from 'phosphor-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import type { BookingApiError } from '@/features/booking/booking-api';
import { DecorIcon, useOnline } from '@/features/booking/booking-ui';
import { peso } from '@/features/booking/draft';
import { OfflineNotice } from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { privateImage, useAuthToken } from '@/lib/private-image';
import { theme } from '@/theme/tokens';
import { newKey } from '../application-api';
import { backTo, OwnerOnly } from '../application-ui';
import { FeeLines } from '../booking-flow/booking-screen';
import {
  Callout,
  GateReason,
  JourneyPage,
  LookBanner,
} from '../booking-flow/flow-ui';
import { counterDue, type CounterDue } from '../booking-flow/money';
import { parcelTurn, verifyClock } from '../booking-flow/turns';
import { useFlowMutation } from '../booking-flow/use-flow-mutation';
import { Resibo } from '../earnings/earnings-ui';
import {
  Clipboard,
  OwedTag,
  ResiboGroup,
  ResiboTotal,
  ShelfStrip,
  type Turn,
} from '../journey/journey-kit';
import {
  ClaimTicket,
  FactsRow,
  FestiveHero,
  ReceiptShot,
  ThumbRow,
  TicketRow,
} from '../journey/parcel-kit';
import { parcelsPath, receiptPhotoPath, timeOfDay } from '../parcels/parcels';
import {
  scanApi,
  useOwnerBooking,
  useRefreshOwner,
  type OwnerBooking,
  type OwnerParcel,
  type Verification,
} from './scan-api';
import { useScanSession } from './scan-session';
import {
  Actions,
  CentredResult,
  clock,
  codeReasons,
  CustodyLine,
  LoadingCard,
  ownerStatus,
  parcelsOf,
  reasonText,
  shopperName,
  statusPill,
  TickRow,
  type PillKind,
} from './scan-ui';

const releaseKeys = new Map<number, string>();
const releaseKey = (verification: number) => {
  const key = releaseKeys.get(verification) ?? newKey('release');
  releaseKeys.set(verification, key);
  return key;
};
/** Where a handover is followed up: the Parcels tab (dismissing back to it when it is underneath). */
const toParcels = {
  label: 'Back to parcels',
  onPress: () => router.dismissTo('/store-owner/parcels'),
};
const rescan = () =>
  router.replace({
    pathname: '/store-owner/scan/camera',
    params: { mode: 'claim' },
  });
/** Blocks that are only cash the shopper hands over at the counter, which this screen collects. */
const COUNTER_REASONS = [
  'deferred_cod_reimbursement_required',
  'outstanding_payment_obligation',
];
const back = backTo('/store-owner/scan');

/**
 * Every claim page: the booking's sign and stage line when the booking is known, otherwise the
 * "Scan result" sign. Offline, the strip under the awning says how old the page is.
 */
function Page({
  booking,
  turn,
  title,
  onBack = back,
  footer,
  offline,
  children,
}: {
  booking?: OwnerBooking;
  turn?: Turn;
  title: string;
  onBack?: () => void;
  footer?: ReactNode;
  offline?: { updatedAt?: number; consequence: string };
  children: ReactNode;
}) {
  const online = useOnline();
  return (
    <JourneyPage
      testID="scan-page"
      booking={booking}
      turn={turn}
      title={booking ? undefined : title}
      sub={booking ? undefined : 'Pickup scan'}
      offline={online ? undefined : offline}
      onBack={onBack}
      online={online}
      footer={footer}
    >
      {children}
    </JourneyPage>
  );
}

export function ClaimScreen() {
  const { verification: raw } = useLocalSearchParams<{
    verification: string;
  }>();
  const verification = useScanSession((s) => s.verifications[Number(raw)]);
  return (
    <OwnerOnly>
      {verification?.booking_id ? (
        <Claim verification={verification} booking={verification.booking_id} />
      ) : (
        // A restarted app has lost the check, and it only lived two minutes anyway.
        <Page
          title="Scan again"
          footer={
            <Actions
              primary={{ label: 'Scan pickup QR', onPress: rescan }}
              secondary={toParcels}
            />
          }
        >
          <CentredResult
            disc="waiting"
            title="This check is no longer open"
            body="Scan the shopper’s pickup QR again to release the parcel."
          >
            <CustodyLine />
          </CentredResult>
        </Page>
      )}
    </OwnerOnly>
  );
}

type Problem =
  | { kind: 'expired' }
  | { kind: 'invalid' }
  | { kind: 'blocked'; reasons: string[] }
  | { kind: 'unknown' }
  | { kind: 'notReleased' }
  | { kind: 'error'; message: string };

/**
 * One ticket row per parcel: the verified one (while the server still has it held), the others
 * as the server has them. A status this build does not know never reads as held or released.
 */
const pillFor = (p: OwnerParcel, current: OwnerParcel): PillKind =>
  p.status !== 'received'
    ? statusPill(p)
    : p.id === current.id
      ? 'verified'
      : 'scanNext';

function Claim({
  verification,
  booking: bookingId,
}: {
  verification: Verification;
  booking: number;
}) {
  const query = useOwnerBooking(bookingId);
  const online = useOnline();
  const token = useAuthToken();
  const refreshOwner = useRefreshOwner();
  const markReleased = useScanSession((s) => s.markReleased);
  const freed = useScanSession((s) => s.released[bookingId]?.length ?? 0);
  const [step, setStep] = useState<'verified' | 'confirm' | 'released'>(
    verification.result === 'completed' ? 'released' : 'verified',
  );
  const [ticks, setTicks] = useState({ here: false, label: false });
  const [problem, setProblem] = useState<Problem | null>(null);
  const [checking, setChecking] = useState(false);
  // The cash just recorded at the counter, said again on the handover step.
  const [collected, setCollected] = useState<string | null>(null);
  // One key for this one release, kept per verification for the life of the app: confirming again
  // after an unknown result, even from a reopened screen, replays the same request.
  const key = releaseKey(verification.id);

  // The booking is re-read before the handover page shows: the cached one still has this parcel at
  // the store, which reads as "0 down, 1 to go" on a single-parcel booking.
  const released = async () => {
    markReleased(bookingId, verification.parcel_id);
    await refreshOwner();
    setProblem(null);
    setStep('released');
  };
  const complete = useMutation({
    mutationFn: () => scanApi.complete(verification.id, key),
    retry: false,
    onSuccess: released,
    onError: (error) => {
      const e = error as BookingApiError;
      // Unknown is never failure: the next move is a status read, not another release. A release
      // still running under this key, or a rate limit, has not answered either.
      if (
        e.uncertain ||
        e.code === 'IDEMPOTENCY_IN_PROGRESS' ||
        e.status === 429
      )
        setProblem({ kind: 'unknown' });
      else if (e.code === 'CLAIM_VERIFICATION_EXPIRED')
        setProblem({ kind: 'expired' });
      else if (e.code === 'CLAIM_VERIFICATION_INVALID')
        setProblem({ kind: 'invalid' });
      else if (e.code && codeReasons[e.code])
        setProblem({
          kind: 'blocked',
          reasons: [codeReasons[e.code] as string],
        });
      else setProblem({ kind: 'error', message: e.message });
    },
  });
  const refreshStatus = async () => {
    setChecking(true);
    const fresh = await query.refetch();
    setChecking(false);
    const parcel = fresh.data?.parcels?.find(
      (p) => p.id === verification.parcel_id,
    );
    // A failed read hands back the cached booking, which proves nothing: stay on the unknown page.
    if (fresh.isError) return;
    if (parcel?.status === 'claimed') await released();
    else if (fresh.data) setProblem({ kind: 'notReleased' });
  };

  const b = query.data;
  if (!b)
    return (
      <Page
        title="Pickup verified"
        footer={
          query.error ? (
            <Actions
              primary={{
                label: 'Reload booking',
                onPress: () => void query.refetch(),
              }}
              secondary={toParcels}
            />
          ) : undefined
        }
      >
        {query.error ? (
          <CentredResult
            disc="blocked"
            title="This booking could not load"
            body={(query.error as BookingApiError).message}
          >
            <CustodyLine />
          </CentredResult>
        ) : !online ? (
          <OfflineNotice consequence="Reconnect to load this booking. Keep the parcel at your store." />
        ) : (
          <LoadingCard />
        )}
      </Page>
    );

  const parcels = parcelsOf(b);
  const parcel = parcels.find((p) => p.id === verification.parcel_id);
  const ended = (title: string): Turn => ({ tone: 'ended', title });
  if (!parcel)
    return (
      <Page
        booking={b}
        turn={ended('Parcel not on this booking')}
        title="Pickup verified"
        footer={
          <Actions
            primary={{ label: 'Scan pickup QR again', onPress: rescan }}
            secondary={toParcels}
          />
        }
      >
        <CentredResult
          disc="blocked"
          title="This parcel is not on the booking"
          body="The booking no longer lists the parcel this check was for. Scan the shopper’s pickup QR again."
        >
          <CustodyLine />
        </CentredResult>
      </Page>
    );
  // A background refresh that failed leaves the last good copy on screen; say so beside it.
  const stale =
    online && query.isRefetchError ? (
      <InlineNotice
        tone="warning"
        message={copy(
          'This booking didn’t refresh. What you see may be out of date.',
        )}
      />
    ) : null;
  const offline = (consequence: string) => ({
    updatedAt: query.dataUpdatedAt,
    consequence,
  });
  const single = parcels.length === 1;
  const total = parcels.length;
  const clockTurn: Turn = {
    tone: 'act',
    title: 'Hand over after checking',
    line: 'then scan again',
    clock: verifyClock(verification),
  };
  const photo =
    parcel.receipt_photo_available && token
      ? privateImage(receiptPhotoPath(b.id, parcel.id), token, 'default')
      : undefined;
  const saved = parcel.received_at
    ? copy('Receipt photo saved {{time}}', { time: clock(parcel.received_at) })
    : undefined;
  // With a photo, it hangs large under the ticket so the parcel can be matched; without one, the
  // ticket keeps its one-line note.
  const thumb =
    saved && !photo ? <ThumbRow source={photo} text={saved} /> : undefined;
  const shot =
    saved && photo ? (
      <ReceiptShot
        source={photo}
        caption={saved}
        alt={copy('Receipt photo of parcel {{n}}', { n: parcel.position })}
      />
    ) : null;

  if (problem?.kind === 'expired' || problem?.kind === 'invalid')
    return (
      <Page
        booking={b}
        turn={ended(
          problem.kind === 'expired' ? 'This scan expired' : 'Release refused',
        )}
        title={problem.kind === 'expired' ? 'Check expired' : 'Release refused'}
        footer={
          <Actions
            primary={{ label: 'Scan pickup QR again', onPress: rescan }}
            secondary={toParcels}
          />
        }
      >
        <CentredResult
          disc={problem.kind === 'expired' ? 'waiting' : 'invalid'}
          title={
            problem.kind === 'expired'
              ? 'This check has expired'
              : 'This parcel can’t be released'
          }
          body={
            problem.kind === 'expired'
              ? 'A verification lasts two minutes. Scan the shopper’s pickup QR again to release the parcel.'
              : 'The pickup QR is no longer valid for this parcel. Ask the shopper to refresh it and scan again.'
          }
        >
          <CustodyLine />
        </CentredResult>
      </Page>
    );
  if (problem?.kind === 'unknown')
    return (
      <Page
        booking={b}
        turn={{
          tone: 'neutral',
          title: 'Release not confirmed',
          line: 'Refresh before anything else',
        }}
        title="Release not confirmed"
        footer={
          <AppButton
            label="Refresh status"
            actor="store-owner"
            icon={ArrowClockwise}
            loading={checking}
            disabled={!online}
            onPress={() => void refreshStatus()}
          />
        }
      >
        <CentredResult
          disc="waiting"
          title="We don’t know yet if it was released"
          body="The connection dropped before AbotSari answered. Keep the parcel and refresh its status before doing anything else."
        >
          {query.error && !checking ? (
            <InlineNotice
              tone="danger"
              message={(query.error as BookingApiError).message}
            />
          ) : null}
          {!online ? (
            <OfflineNotice consequence="Reconnect, then refresh the parcel’s status." />
          ) : null}
        </CentredResult>
      </Page>
    );

  const blockedBy =
    problem?.kind === 'blocked'
      ? problem.reasons
      : !verification.release_eligibility.is_eligible && step === 'verified'
        ? (verification.release_eligibility.blocking_reasons as string[])
        : null;
  // Cash owed at the counter is collected here rather than turned away: once it is recorded, the
  // same verification releases the parcel, and the release call checks everything again.
  const atCounter =
    !!blockedBy && blockedBy.every((r) => COUNTER_REASONS.includes(r));
  const due = counterDue(b, parcel);
  if (atCounter && due)
    return (
      <Collect
        booking={b}
        parcel={parcel}
        due={due}
        query={query}
        stale={stale}
        onCollected={(amount) => {
          setProblem(null);
          setCollected(amount);
          setStep('confirm');
        }}
      />
    );
  // The cash was recorded here, so the verification's own "blocked" is stale: carry on. Anything
  // else that blocks (or a block this screen did not just clear) stays the server's word.
  if (blockedBy && !(atCounter && collected !== null && problem === null))
    return (
      <Page
        booking={b}
        turn={{
          tone: 'neutral',
          title: 'Not ready to release',
          line: 'Verified, but held',
        }}
        title="Not ready to release"
        footer={
          <Actions
            primary={{ label: 'Scan again', onPress: rescan }}
            secondary={toParcels}
          />
        }
      >
        <ClaimTicket booking={b} stamp={{ label: 'Verified', tone: 'hold' }}>
          <TicketRow parcel={parcel} total={total} current pill="verified" />
        </ClaimTicket>
        <View
          accessibilityRole="alert"
          className="gap-2 rounded-panel bg-danger-surface p-4"
        >
          <Text className="font-jakarta-bold text-body-owner text-danger-foreground">
            Verified, but not releasable yet
          </Text>
          <Text className="text-ink-primary type-caption">
            {
              'The pickup QR is valid, but this parcel can’t leave your store until this is settled:'
            }
          </Text>
          {blockedBy.map((reason) => (
            <View key={reason} className="flex-row gap-2">
              <DecorIcon
                icon={Prohibit}
                color={theme.color.status.danger.foreground}
              />
              <Text className="min-w-0 flex-1 text-danger-foreground type-caption">
                {reasonText(reason)}
              </Text>
            </View>
          ))}
        </View>
        <CustodyLine />
      </Page>
    );

  if (step === 'released')
    // Opened on a release the cache hasn't caught up with yet: wait for the re-read, not a wrong count.
    return parcel.status !== 'claimed' && query.isFetching ? (
      <Page booking={b} turn={parcelTurn(b)} title="Pickup verified">
        <LoadingCard />
      </Page>
    ) : (
      <Released booking={b} parcel={parcel} freed={freed} />
    );

  if (step === 'confirm') {
    const ready = ticks.here && ticks.label;
    const reason = !online
      ? 'Reconnect to release this parcel.'
      : ready
        ? null
        : 'Tick both after checking.';
    return (
      <Page
        booking={b}
        turn={clockTurn}
        title="Confirm the handover"
        onBack={() => setStep('verified')}
        offline={offline('Releasing needs a connection.')}
        footer={
          <View className="gap-3">
            <GateReason text={reason} />
            <AppButton
              label={
                complete.isPending
                  ? 'Releasing parcel…'
                  : 'Confirm parcel release'
              }
              actor="store-owner"
              icon={HandArrowUp}
              loading={complete.isPending}
              disabled={!ready || !online}
              onPress={() => complete.mutate()}
            />
            <AppButton
              label="Back to verification"
              actor="store-owner"
              variant="sand"
              disabled={complete.isPending}
              onPress={() => setStep('verified')}
            />
          </View>
        }
      >
        {stale}
        {collected ? (
          <InlineNotice
            tone="info"
            message={copy(
              'Cash recorded: {{amount}}. You can release the parcel now.',
              { amount: peso(collected) },
            )}
          />
        ) : null}
        {problem?.kind === 'notReleased' ? (
          <InlineNotice
            tone="warning"
            message="AbotSari has no record of this release. The parcel is still held at your store. You can confirm again."
          />
        ) : problem?.kind === 'error' ? (
          <InlineNotice tone="danger" message={problem.message} />
        ) : null}
        <ClaimTicket booking={b} foot={thumb}>
          <TicketRow parcel={parcel} total={total} current pill="verified" />
        </ClaimTicket>
        {shot}
        <Clipboard head="Before you hand it over" all={ready}>
          <TickRow
            lead={copy('{{name}} is at your counter.', {
              name: shopperName(b),
            })}
            checked={ticks.here}
            disabled={complete.isPending}
            onToggle={() => setTicks((t) => ({ ...t, here: !t.here }))}
          />
          <View className="border-t border-border" />
          <TickRow
            lead={copy('The label matches {{tracking}}.', {
              tracking:
                parcel.tracking_number ??
                copy('parcel {{n}}', { n: parcel.position }),
            })}
            checked={ticks.label}
            disabled={complete.isPending}
            onToggle={() => setTicks((t) => ({ ...t, label: !t.label }))}
          />
        </Clipboard>
      </Page>
    );
  }

  // Verified: provisional (a Hold stamp, never green), and it leads with the ticket so the label
  // can be matched.
  const others = parcels.filter(
    (p) => p.id !== parcel.id && p.status === 'received',
  );
  const label =
    parcel.tracking_number ?? copy('Parcel {{n}}', { n: parcel.position });
  return (
    <Page
      booking={b}
      turn={clockTurn}
      title={
        single
          ? 'Pickup verified'
          : copy('Parcel {{n}} verified', { n: parcel.position })
      }
      offline={offline('Releasing needs a connection.')}
      footer={
        <Actions
          primary={{
            label: single
              ? 'Continue to hand over'
              : copy('Continue to hand over parcel {{n}}', {
                  n: parcel.position,
                }),
            onPress: () => setStep('confirm'),
          }}
        />
      }
    >
      {stale}
      <ClaimTicket
        booking={b}
        stamp={{ label: 'Verified', tone: 'hold' }}
        foot={single ? thumb : undefined}
      >
        {single ? (
          <TicketRow
            parcel={parcel}
            total={total}
            current
            pill={pillFor(parcel, parcel)}
          />
        ) : (
          parcels.map((p) => (
            <TicketRow
              key={p.id}
              parcel={p}
              total={total}
              current={p.id === parcel.id}
              pill={pillFor(p, parcel)}
            />
          ))
        )}
      </ClaimTicket>
      {single ? shot : null}
      <Text className="text-ink-secondary type-caption">
        {
          // "No outstanding obligations" is only said when the server's eligibility says so. An
          // ineligible verification reaches here only once its counter cash has been recorded.
          verification.release_eligibility.is_eligible
            ? 'The QR is valid and nothing is left to pay for this parcel.'
            : 'The QR is valid and the cash due at the counter is recorded.'
        }
      </Text>
      <Callout
        tone="warning"
        icon={Package}
        title={
          single
            ? 'Match the box before you hand it over'
            : copy('Hand over parcel {{n}} only', { n: parcel.position })
        }
        body={
          others.length === 0
            ? copy('The label should read {{label}}.', { label })
            : others.length === 1
              ? copy(
                  'The label should read {{label}}. The other parcel needs its own pickup scan.',
                  { label },
                )
              : copy(
                  'The label should read {{label}}. The other {{count}} parcels need their own pickup scans.',
                  { label, count: others.length },
                )
        }
      />
    </Page>
  );
}

/**
 * Cash the shopper hands over before this parcel may leave: a Deferred COD repayment (carrying the
 * booking fee while no claim has paid it), or the booking fee alone. The server prices both; the
 * owner only confirms the cash is in hand.
 */
function Collect({
  booking: b,
  parcel,
  due,
  query,
  stale,
  onCollected,
}: {
  booking: OwnerBooking;
  parcel: OwnerParcel;
  due: CounterDue;
  query: UseQueryResult<OwnerBooking, Error>;
  stale: ReactNode;
  onCollected: (amount: string) => void;
}) {
  const online = useOnline();
  const [ticked, setTicked] = useState(false);
  const amount = peso(due.total);
  const collect = useFlowMutation<unknown>({
    scope: due.kind === 'repay' ? 'reimburse' : 'claim-fee',
    run: (key) =>
      due.kind === 'repay'
        ? scanApi.confirmReimbursement(b.id, parcel.id, key)
        : scanApi.collectClaimFee(b.id, key),
    // It landed once the booking no longer has this parcel's cash owed at the counter.
    recheck: {
      snapshot: () => null,
      check: async () => {
        const fresh = await query.refetch();
        if (!fresh.data || fresh.isError) return 'failed';
        const p = fresh.data.parcels?.find((x) => x.id === parcel.id);
        return p && !counterDue(fresh.data, p) ? 'changed' : 'same';
      },
    },
    onLanded: () => onCollected(due.total),
  });
  const reason = !online
    ? 'Reconnect to record the cash.'
    : ticked
      ? null
      : 'Tick the box after counting the cash.';

  return (
    <Page
      booking={b}
      turn={{
        tone: 'act',
        title: copy('Collect {{amount}} in cash', { amount }),
        line: 'Before the handover',
      }}
      title="Collect before release"
      offline={{
        updatedAt: query.dataUpdatedAt,
        consequence:
          'Reconnect before you record the cash. Keep the parcel at your store.',
      }}
    >
      {stale}
      <LookBanner
        look={collect.look}
        refusedTitle="The cash wasn’t recorded"
        onRefresh={() => {
          collect.clear();
          void query.refetch();
        }}
        unchangedMessage="AbotSari has no record of the cash. Nothing changed, so you can confirm it again."
      />
      <OwedTag
        cash
        label={copy('Collect {{amount}} in cash', { amount })}
        amount={amount}
        sub={
          due.kind === 'repay'
            ? copy(
                '{{name}}’s pickup QR is valid. Your store paid this parcel’s COD, so record their cash before the handover.',
                { name: shopperName(b) },
              )
            : copy(
                '{{name}}’s pickup QR is valid. The parcel fee is paid at pickup, so record it before the handover.',
                { name: shopperName(b) },
              )
        }
      />
      <Resibo
        title="Due at the counter"
        sub={copy('Parcel {{n}} · #{{id}}', { n: parcel.position, id: b.id })}
      >
        <ResiboGroup label="You collect" icon={ArrowDownLeft} first>
          <FeeLines rows={due.rows} />
          {due.rows.length > 1 ? (
            <ResiboTotal label="Cash to collect" value={amount} />
          ) : null}
        </ResiboGroup>
      </Resibo>
      {due.overdue ? (
        <Callout
          tone="warning"
          icon={Clock}
          title="This repayment is overdue"
          body={
            due.dueAt
              ? copy('It was due {{date}}. You can still collect it now.', {
                  date: clock(due.dueAt),
                })
              : 'You can still collect it now.'
          }
        />
      ) : null}
      <CustodyLine />
      <Clipboard head="Count it first" all={ticked}>
        <TickRow
          lead={copy('I received the full {{amount}} in cash.', { amount })}
          checked={ticked}
          disabled={collect.pending}
          onToggle={() => setTicked((t) => !t)}
        />
      </Clipboard>
      {/* Right under the box it waits on, at the end of the page rather than pinned. */}
      <View className="gap-2">
        <GateReason text={reason} />
        <AppButton
          label={collect.pending ? 'Recording cash…' : 'Confirm cash received'}
          actor="store-owner"
          icon={Money}
          loading={collect.pending}
          disabled={!online || !ticked || collect.blocked}
          onPress={collect.submit}
        />
        <AppButton
          label="Back to parcels"
          actor="store-owner"
          variant="sand"
          disabled={collect.pending}
          onPress={toParcels.onPress}
        />
      </View>
    </Page>
  );
}

/** The handover: the only green on the owner's side, and the one place for the full banderitas. */
function Released({
  booking: b,
  parcel,
  freed,
}: {
  booking: OwnerBooking;
  parcel: OwnerParcel;
  freed: number;
}) {
  const parcels = parcelsOf(b);
  const total = parcels.length;
  const held = parcels.filter((p) => p.status === 'received');
  const claimed = parcels.filter((p) => p.status === 'claimed').length;
  const name = b.shopper?.first_name ?? 'The shopper';
  const completed = b.status === 'completed';
  const status = {
    label: 'Booking',
    value: ownerStatus(b.status),
    ok: completed,
  };
  const spaces = {
    label: freed > 1 ? 'Spaces freed' : 'Space freed',
    value: String(Math.max(freed, 1)),
  };

  if (held.length > 0) {
    const next = held[0]!;
    return (
      <Page
        booking={b}
        turn={parcelTurn(b)}
        title={copy('Parcel {{n}} handed over', { n: parcel.position })}
        footer={
          <Actions
            primary={{
              label: copy('Scan parcel {{n}} pickup QR', { n: next.position }),
              icon: QrCode,
              onPress: rescan,
            }}
            secondary={{
              label: 'Back to booking',
              onPress: () => router.dismissTo(parcelsPath(b.id)),
            }}
          />
        }
      >
        <FestiveHero
          full={false}
          done={claimed}
          total={total}
          title={copy('Hand parcel {{n}} over now', { n: parcel.position })}
          body={copy(
            'Claimed {{claimed}} of {{total}}. {{held}} still on your shelf.',
            {
              claimed,
              total,
              held:
                held.length === 1
                  ? 'One is'
                  : copy('{{count}} are', { count: held.length }),
            },
          )}
        />
        <ShelfStrip booking={b} />
        <Callout
          tone="info"
          icon={QrCode}
          title={copy('Next: parcel {{n}}', { n: next.position })}
          body={copy(
            '{{name}} shows parcel {{n}}’s own QR. Each parcel is released separately.',
            { name, n: next.position },
          )}
        />
      </Page>
    );
  }

  const single = total === 1;
  return (
    <Page
      booking={b}
      turn={parcelTurn(b)}
      title="Handover complete"
      footer={
        <Actions
          primary={toParcels}
          secondary={
            single
              ? { label: 'Scan another QR', icon: QrCode, onPress: rescan }
              : undefined
          }
        />
      }
    >
      <FestiveHero
        full={completed}
        done={claimed}
        total={total}
        title={
          single
            ? 'Hand it over now'
            : copy('All {{count}} handed over', { count: claimed })
        }
        body={
          single
            ? parcel.claimed_at
              ? copy('Parcel {{n}} left your shelf at {{time}}.', {
                  n: parcel.position,
                  time: clock(parcel.claimed_at),
                })
              : copy('Parcel {{n}} left your shelf.', { n: parcel.position })
            : 'Each parcel was verified and released on its own.'
        }
      />
      {single ? (
        <ClaimTicket booking={b} stamp={{ label: 'Claimed', tone: 'ok' }}>
          <TicketRow parcel={parcel} total={total} pill="claimed" />
        </ClaimTicket>
      ) : (
        <ShelfStrip booking={b} />
      )}
      <FactsRow
        cells={[
          {
            label: single ? 'Released' : 'Last released',
            value: (() => {
              const at = single
                ? parcel.claimed_at
                : parcels
                    .map((p) => p.claimed_at)
                    .filter((t): t is string => !!t)
                    .sort()
                    .at(-1);
              return at ? timeOfDay(at) : '–';
            })(),
          },
          spaces,
          status,
        ]}
      />
    </Page>
  );
}
