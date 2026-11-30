import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  BackHandler,
  Image,
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Animated, {
  FadeInDown,
  useReducedMotion,
} from 'react-native-reanimated';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import QRCode from 'react-native-qrcode-svg';
import { copyText, imageUpload, selectBookingProof } from './booking-native';
import {
  ArrowLeft,
  ArrowsClockwise,
  ArrowUUpLeft,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  Clock,
  Coins,
  Flag,
  Hash,
  HourglassMedium,
  MapPin,
  MagnifyingGlass,
  Money,
  Image as ImageIcon,
  Note,
  Package,
  PaperPlaneTilt,
  PersonSimpleWalk,
  Prohibit,
  QrCode,
  Receipt,
  ShieldCheck,
  Storefront,
  UploadSimple,
  Wallet,
  WifiSlash,
  X,
  XCircle,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { SignFoot } from '@/components/ui/storefront';
import { Swing, useBleed } from '@/features/auth/components/auth-sign';
import { FormField } from '@/components/ui/form-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { useSession } from '@/features/auth/session-provider';
import { privateImage, useAuthToken } from '@/lib/private-image';
import { StorePhoto } from '@/features/discovery/store-photo';
import {
  bookingApi,
  type Booking,
  type Obligation,
  type Payment,
} from './booking-api';
import {
  AmountRow,
  BookingPage,
  backOrReplace,
  DecorIcon,
  IconTile,
  Line,
  Notice,
  Recovery,
  SectionCard,
  StatusChip,
  type ChipTone,
  useLiveScreen,
  useOnline,
  useStacked,
  WalletMark,
} from './booking-ui';
import { CountdownPill } from './countdown-pill';
import {
  AllocationSummary,
  AmountHero,
  CashAtStoreGuide,
  CashDueCard,
  Disclosure,
  EvidenceStatusPanel,
  FieldGutter,
  OfflineNotice,
  OfflineStrip,
  PayToCard,
  PaymentGuide,
  ProofDropzone,
  ProviderTabs,
  evidenceStates,
  unknownEvidenceState,
  type PaymentStep,
  useNow,
  obligationLabels,
} from './payment-ui';
import {
  activationDue,
  bookingTypes,
  cents,
  counterDue,
  decimal,
  methodName,
  parcelStatusNames,
  peso,
  philippineTime,
  dateRangeLabel,
  remainingTime,
  sizeNames,
  statusNames,
  storeAddress,
  varianceNames,
} from './draft';
import {
  readPaymentDraft,
  savePaymentDraft,
  removePaymentDraft,
} from './draft-memory';
import { mutateOnce } from './recovery';
import { warn } from '@/stores/alert-store';
import { decide } from '@/stores/decision-store';
import { RatePrompt } from '@/features/review/review-ui';
import {
  AddressCard,
  BookingHeader,
  BookingSubmittedScreen,
} from './booking-submitted';
import {
  endedCopy,
  HungCard,
  manilaClock,
  ParcelBox,
  Stamp,
  TapedSlip,
  useStageCollapse,
} from './booking-line';
import { BoardNotice, bookingLabels, typeVisuals } from './booking-setup';
import { ClaimQrScreen } from './claim-qr';
import { parcelCategory } from './parcel-category';
import { isWallet, type EWallet } from './wallets';
// The payment screen asks for three different things in turn and the heading is what says which
// one. `verify` is reached only from a server-returned submitted attempt, so it names a wait the
// server has confirmed rather than one this screen decided.
const paymentTitles: Record<PaymentStep, string> = {
  pay: 'Payment required',
  upload: 'Upload receipt',
  verify: 'Waiting for the store',
};
// Cash owes the store nothing digital, so none of the three steps above apply: there is no
// transfer to send, no receipt to upload and no reference for the owner to check. The page says
// what the shopper actually does instead.
const CASH_TITLE = 'Pay at the store';

/**
 * True only when every wallet the booking still owes has a receipt in review. A booking split
 * across GCash and Maya is two transfers: one receipt in review must never read as the whole
 * payment being with the store, or the other wallet's balance goes unpaid until the window closes.
 */
const allInReview = (providers: string[], submitted: Payment[]) =>
  providers.length > 0 &&
  providers.every((p) => submitted.some((s) => s.payment_method === p));

/**
 * On-Demand's server-set response window, counting down while it is open. The client only formats
 * what the server issued: a window that runs out on screen stops counting and says the page is
 * waiting on a decision, because a closed window is not a declined booking and only the server
 * gets to move the status.
 */
function OnDemandResponseWindow({
  deadlineAt,
  startedAt,
}: {
  deadlineAt?: string | null;
  startedAt?: string | null;
}) {
  const now = useNow(!!deadlineAt);
  const left = deadlineAt ? Date.parse(deadlineAt) - now : 0;
  // An absent deadline reads as not provided rather than as a duration this screen made up.
  if (!deadlineAt)
    return (
      <Line label="Response deadline" value={philippineTime(deadlineAt)} />
    );
  return (
    <CountdownPill
      tone={
        left > 0
          ? {
              surface: 'bg-warning-surface',
              text: 'text-warning-foreground',
              icon: Clock,
              label: `Store answers within ${remainingTime(left)}`,
            }
          : {
              surface: 'bg-booking-muted',
              text: 'text-ink-primary',
              icon: HourglassMedium,
              label: 'Waiting for the store’s decision',
            }
      }
      deadlineAt={deadlineAt}
      startedAt={startedAt}
      remaining={left}
      footnote="Response window ends"
      running={left > 0}
      accessibilityLabel={
        left > 0
          ? copy(
              'Store answers within {{left}}. Response window ends {{at}}.',
              {
                left: remainingTime(left),
                at: philippineTime(deadlineAt),
              },
            )
          : copy(
              'The response window has closed. This page updates as soon as the store’s decision reaches us. Response window ended {{at}}.',
              { at: philippineTime(deadlineAt) },
            )
      }
    />
  );
}

export function BookingStatusScreen({
  id,
  submitted: justSubmitted = false,
  initialView,
}: {
  id: number;
  submitted?: boolean;
  /**
   * A quick action on the bookings list opens the QR or the claim sub-view directly; `waiting`
   * reopens a pending request on its waiting page instead of the plain record.
   */
  initialView?: 'qr' | 'claim' | 'waiting';
}) {
  const account = useSession().user?.id ?? 0;
  const online = useOnline();
  const live = useLiveScreen();
  const subView = initialView === 'waiting' ? undefined : initialView;
  // The confirmation is entered once, from the wizard's replace. Leaving it is one-way.
  const [requested, setScreen] = useState<
    'submitted' | 'status' | 'qr' | 'claim'
  >(
    justSubmitted || initialView === 'waiting'
      ? 'submitted'
      : (subView ?? 'status'),
  );
  // A sub-view the shopper was sent straight into from the list. Backing out of it returns to the
  // list they came from, not to a status page they never saw. Opening a sub-view from the status
  // page clears it, so from then on Back behaves as it always has.
  const [entry, setEntry] = useState(subView);
  const closeSubView = (to: 'submitted' | 'status') => {
    if (entry) backOrReplace('/shopper/bookings');
    else setScreen(to);
  };
  // The QR opens from two places — the confirmation and the status page — and backing out of it
  // has to land back on whichever one it was. Sending every exit to 'status' took the shopper off
  // the confirmation they were still reading, celebration hero and all, for pressing Back.
  const [qrFrom, setQrFrom] = useState<'submitted' | 'status'>('status');
  // The confetti is a one-shot for the booking, not for the mount. Coming back from the QR should
  // restore the check that was already there, not set the burst off a second time.
  // A booking reopened from the list was never just made, so it never bursts at all.
  const [burst, setBurst] = useState(justSubmitted);
  const openQr = useCallback((from: 'submitted' | 'status') => {
    setBurst(false);
    setEntry(undefined);
    setQrFrom(from);
    setScreen('qr');
  }, []);
  // Which parcels the claim sub-view is walking. One id from a parcel's own button, several from
  // "Claim all" — the screen is the same either way.
  const [claimQueue, setClaimQueue] = useState<number[]>([]);
  // Submission blocks pointer edits page-wide, so it is owned here rather than inside
  // PaymentRequired: BookingPage is what applies it.
  const [paySubmitting, setPaySubmitting] = useState(false);
  // Which of the payment screen's two states is showing. Presentation only — the booking is in
  // the same server state either way, and closing the form throws nothing away. It lives here
  // because the page heading names it.
  const [payStep, setPayStep] = useState<'guide' | 'form'>('guide');
  const scrollRef = useRef<ScrollView>(null);
  const [provider, setProvider] = useState<EWallet>('gcash');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const client = useQueryClient();
  const { collapsed, onScrollY } = useStageCollapse();
  const query = useQuery({
    queryKey: ['booking', account, id],
    queryFn: () => bookingApi.detail(id),
    // Reopened from the list, the waiting page draws from the card's copy of the booking until
    // the detail lands, so it never opens on the loading hero (a success check) first.
    placeholderData: () =>
      initialView === 'waiting'
        ? client
            .getQueriesData<InfiniteData<{ data: Booking[] }>>({
              queryKey: ['bookings', account],
            })
            .flatMap(([, list]) => list?.pages.flatMap((p) => p.data) ?? [])
            .find((item) => item.id === id)
        : undefined,
    enabled: live,
    networkMode: 'online',
    refetchInterval: live ? 5000 : false,
    refetchOnMount: 'always',
  });
  const payments = useInfiniteQuery({
    queryKey: ['booking-payments', account, id],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => bookingApi.paymentPage(id, pageParam),
    getNextPageParam: (page) =>
      page.meta.current_page < page.meta.last_page
        ? page.meta.current_page + 1
        : undefined,
    enabled: live,
    networkMode: 'online',
    refetchInterval: live ? 5000 : false,
  });
  const b = query.data;
  // Ticks only while a server window is running, to word what is left of it on the stage tag.
  const now = useNow(
    !!b &&
      ((b.status === 'pending' && !!b.response_deadline_at) ||
        (b.status === 'payment_required' && !b.payment_review_paused_at)),
  );
  // The confirmation describes an accepted *request*. Once the server moves the booking past
  // pending, only the status screen renders that outcome correctly, so derive the hand-off rather
  // than storing it: the celebration must never outlive the state it is celebrating.
  const screen =
    requested === 'submitted' && b && b.status !== 'pending'
      ? 'status'
      : requested;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        // Only the QR sub-view and the receipt form sit "inside" the status screen. Back from the
        // confirmation leaves the booking: dropping onto the status page instead showed a plainer
        // near-duplicate of the page the user was already on. Closing the form throws nothing
        // away — every keystroke is already in the draft.
        if (screen === 'qr') closeSubView(qrFrom);
        else if (screen === 'claim') closeSubView('status');
        else if (payStep === 'form') setPayStep('guide');
        else backOrReplace('/shopper/bookings');
        return true;
      });
      return () => sub.remove();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- closeSubView reads only `entry`.
    }, [screen, payStep, qrFrom, entry]),
  );
  const refetchBooking = query.refetch;
  const refetchPayments = payments.refetch;
  const refreshed = useCallback(() => {
    void refetchBooking();
    void refetchPayments();
    setEntry(undefined);
    setScreen('status');
  }, [refetchBooking, refetchPayments]);
  // Pull-to-refresh: the same re-read, held until both answer so the spinner means something.
  const pull = () => Promise.all([refetchBooking(), refetchPayments()]);
  // Entered from the list's "Show claim QR", the queue is every parcel the store holds right now.
  // It is latched on first sight: the claim sub-view advances by each parcel's server status, so
  // a queue re-derived from `received` would drop a parcel the moment it was claimed.
  const held = (b?.parcels ?? [])
    .filter((p) => p.status === 'received')
    .map((p) => p.id);
  if (entry === 'claim' && !claimQueue.length && held.length)
    setClaimQueue(held);
  useEffect(() => {
    if (!live || !b) return;
    const dates = [
      b.response_deadline_at,
      b.payment_correction_due_at ?? b.payment_due_at,
    ].filter((d): d is string => !!d && Date.parse(d) > Date.now());
    if (!dates.length) return;
    const wait = Math.min(...dates.map((d) => Date.parse(d) - Date.now()));
    const timer = setTimeout(
      () => void refetchBooking(),
      Math.min(wait + 250, 2147483647),
    );
    return () => clearTimeout(timer);
  }, [live, b, refetchBooking]);
  // Sent once under one idempotency key and never retried: an unknown result is resolved by
  // <Recovery>, which looks the operation up before anything can be sent again.
  const cancelMutation = useMutation({
    mutationFn: () =>
      mutateOnce(
        account,
        'booking.cancel',
        (key) =>
          bookingApi.cancel(
            id,
            'Shopper cancelled after reviewing booking details.',
            key,
          ),
        id,
      ),
    // Never paused for a connection: a paused financial mutation would send on its own when the
    // phone reconnects. Offline it fails at once and the shopper sees it.
    networkMode: 'always',
    retry: false,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['booking', account, id] });
      void client.invalidateQueries({
        queryKey: ['booking-payments', account, id],
      });
      void client.invalidateQueries({ queryKey: ['bookings', account] });
    },
  });
  const cancelling = cancelMutation.isPending;
  async function cancel() {
    setError('');
    try {
      await cancelMutation.mutateAsync();
      refreshed();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRevision((v) => v + 1);
      // Whatever the outcome: an uncertain cancel has to land where <Recovery> can resolve it.
      setScreen('status');
    }
  }
  // One component, one mount: the confirmation renders its own loading state, so the check
  // animation plays once and the details fill in underneath it.
  // The request-sent page, and the same page reopened (pending-status) with the request's record
  // under it. One component, one mount: the hero plays once and the details fill in underneath.
  const reopened = screen === 'status' && b?.status === 'pending';
  if (screen === 'submitted' || reopened)
    return (
      <BookingSubmittedScreen
        id={id}
        booking={b}
        error={query.error?.message}
        refreshing={query.isFetching}
        checkedAt={query.dataUpdatedAt}
        cancelling={cancelling}
        onRefresh={() => query.refetch()}
        confetti={burst}
        fresh={justSubmitted && !reopened}
        onOpenQr={() => openQr(reopened ? 'status' : 'submitted')}
        onViewStatus={() => setScreen('status')}
        onCancel={() => void cancel()}
      >
        <Recovery
          account={account}
          revision={revision}
          onResolved={refreshed}
        />
        {error ? <Notice>{error}</Notice> : null}
        {/* Reopened (from the list, or after "View booking"), the page carries the record. */}
        {b && (reopened || !justSubmitted) ? (
          <BookingDetails
            booking={b}
            paying={false}
            payments={[]}
            hasMore={false}
            loadingMore={false}
            onLoadMore={() => {}}
          />
        ) : null}
      </BookingSubmittedScreen>
    );
  if (screen === 'qr' && b?.status === 'pending')
    return (
      <BookingQr id={id} booking={b} onBack={() => closeSubView(qrFrom)} />
    );
  // `completed` is allowed through so the last claim lands on the sub-view's own "released"
  // panel instead of yanking the shopper back mid-flow. Every other status — or a list entry
  // with nothing held to claim — drops to the status page, which explains itself.
  if (
    screen === 'claim' &&
    claimQueue.length > 0 &&
    (b?.status === 'active' || b?.status === 'completed')
  )
    return (
      <ClaimQrScreen
        id={id}
        booking={b}
        queue={claimQueue}
        refreshing={query.isFetching}
        // Refreshes in place: leaving for the status page here sent the shopper away a moment
        // before the store's release landed, so the released slip was never seen.
        onRefresh={() => {
          void refetchBooking();
          void refetchPayments();
        }}
        onBack={() => closeSubView('status')}
      />
    );
  // `cashOnly`: every activation obligation is cash, so there is no wallet to pay and nothing to
  // submit — `allowed_actions` carries no `submit_payment` on this path either. A different
  // screen, not a degraded version of the digital one.
  const { due, providers, cashOnly } = b
    ? activationDue(b)
    : { due: [], providers: [], cashOnly: false };
  const allPayments = payments.data?.pages.flatMap((p) => p.data) ?? [];
  const byNewest = [...allPayments].sort(
    (a, z) =>
      Date.parse(z.submitted_at ?? '') - Date.parse(a.submitted_at ?? ''),
  );
  const submitted = allPayments.filter((p) => p.status === 'submitted');
  // The attempts the payment screen reports on — each wallet's receipt in review, or the
  // rejection the shopper has to answer — newest first, so each wallet's first match is current.
  const evidence = byNewest.filter(
    (p) => p.status === 'submitted' || p.status === 'rejected',
  );
  const paying = b?.status === 'payment_required';
  // The hero owns the store card and the rail (a pull refreshes it), so the three plain-status
  // versions of those stand down for it. It outlives activation: a completed booking that loses
  // the rail loses the only place its ending is written down.
  const showsHero = b?.status === 'active' || b?.status === 'completed';
  // Which move the heading names. `verify` needs a server-returned receipt in review for *every*
  // wallet still owed: a GCash receipt says nothing about a Maya balance nobody has sent yet. The
  // other two are which half of the payment screen is showing.
  const paymentStep: PaymentStep = allInReview(providers, submitted)
    ? 'verify'
    : payStep === 'form'
      ? 'upload'
      : 'pay';
  const ended = !!b && ['declined', 'cancelled', 'expired'].includes(b.status);
  const details = b ? (
    <BookingDetails
      booking={b}
      paying={paying}
      charges={showsHero ? <FinalPrices booking={b} /> : undefined}
      onClaim={
        b.status === 'active'
          ? (parcels) => {
              setClaimQueue(parcels);
              setEntry(undefined);
              setScreen('claim');
            }
          : undefined
      }
      payments={allPayments}
      error={payments.error?.message}
      hasMore={Boolean(payments.hasNextPage)}
      loadingMore={payments.isFetchingNextPage}
      onLoadMore={() => void payments.fetchNextPage()}
    />
  ) : null;
  if (b?.status === 'active')
    return (
      <ActiveBookingPage
        booking={b}
        payments={allPayments}
        paymentsComplete={payments.isSuccess && !payments.hasNextPage}
        onClaim={(parcels) => {
          setClaimQueue(parcels);
          setEntry(undefined);
          setScreen('claim');
        }}
        onRefresh={pull}
        onBack={() => backOrReplace('/shopper/bookings')}
      >
        <Recovery
          account={account}
          revision={revision}
          onResolved={refreshed}
        />
        {error ? <Notice>{error}</Notice> : null}
        {query.error ? <Notice>{query.error.message}</Notice> : null}
        {payments.error ? <Notice>{payments.error.message}</Notice> : null}
        {!online ? (
          <OfflineNotice
            updatedAt={query.dataUpdatedAt}
            consequence="Reconnect and refresh to see whether the store has moved this booking on."
          />
        ) : null}
        {(b.payment_obligations ?? [])
          .filter((o) => o.direction === 'outbound')
          .map((o) => (
            <Notice key={o.id}>
              Refund {o.is_satisfied ? 'settled' : 'outstanding'}:{' '}
              {peso(o.outstanding_amount)} via {methodName(o.payment_method)}.
              The store confirms it once they see your payment.
            </Notice>
          ))}
        {payments.hasNextPage ? (
          <AppButton
            label="Load more payment evidence"
            variant="secondary"
            loading={payments.isFetchingNextPage}
            onPress={() => void payments.fetchNextPage()}
          />
        ) : null}
      </ActiveBookingPage>
    );
  return (
    <BookingPage
      title={
        b?.status === 'payment_required'
          ? cashOnly
            ? CASH_TITLE
            : paymentTitles[paymentStep]
          : b
            ? (statusNames[b.status] ?? 'Booking status')
            : 'Booking status'
      }
      scrollRef={scrollRef}
      busy={paySubmitting}
      signTone={b ? 'sign' : 'skeleton'}
      onScroll={(event) => onScrollY(event.nativeEvent.contentOffset.y)}
      onRefresh={pull}
      sign={
        <BookingHeader
          id={id}
          booking={b}
          storeId={b?.store_id}
          now={now}
          collapsed={collapsed}
          onBack={() => backOrReplace('/shopper/bookings')}
        />
      }
      onBack={() => backOrReplace('/shopper/bookings')}
    >
      <Recovery account={account} revision={revision} onResolved={refreshed} />
      {error && <Notice>{error}</Notice>}
      {query.error && <Notice>{query.error.message}</Notice>}
      {!b && (
        <AppButton
          label="Refresh booking"
          loading={query.isFetching}
          onPress={() => void query.refetch()}
        />
      )}
      {b && (
        <>
          {/* PaymentRequired renders its own, with the consequence that screen carries. */}
          {!online && !paying && (
            <OfflineStrip
              updatedAt={query.dataUpdatedAt}
              consequence="Reconnect and refresh to see whether the store has moved this booking on."
            />
          )}
          {b.status === 'pending' && (
            <>
              <Notice>
                {b.booking_type === 'walk_in'
                  ? 'Show your booking QR to the store owner before it expires. This QR is for your booking request, not for picking up a parcel.'
                  : b.booking_type === 'on_demand'
                    ? 'Waiting for the store to accept. Contact your courier yourself to coordinate delivery; AbotSari does not redirect parcels.'
                    : 'The store is reviewing your requested delivery schedules. You will see its decision here.'}
              </Notice>
              {b.booking_type === 'walk_in' && (
                <AppButton
                  label="Show booking QR"
                  onPress={() => openQr('status')}
                />
              )}
              {b.booking_type === 'on_demand' && (
                <OnDemandResponseWindow
                  deadlineAt={b.response_deadline_at}
                  startedAt={b.created_at}
                />
              )}
            </>
          )}
          {b.status === 'payment_required' && (
            <PaymentRequired
              booking={b}
              due={due}
              providers={providers}
              cashOnly={cashOnly}
              provider={provider}
              onProvider={setProvider}
              evidence={evidence}
              blocked={submitted.map((p) => p.payment_method)}
              updatedAt={query.dataUpdatedAt}
              account={account}
              scrollRef={scrollRef}
              onSubmitting={setPaySubmitting}
              onAttempted={() => setRevision((v) => v + 1)}
              onSubmitted={refreshed}
              onRefresh={refreshed}
              step={payStep}
              onStep={setPayStep}
            />
          )}
          {/* Done: rating the store is the next step, so it leads the page, right under the
              line's stage tags, before the record of how the booking went. */}
          {b.status === 'completed' && <RatePrompt booking={b} />}
          {showsHero && <BookingHero booking={b} />}
          {ended && <EndedBookingCard booking={b} payments={allPayments} />}
          {ended ? (
            // An ended request's record is kept, but behind a tap: what the shopper came for is
            // why it ended and what to do next, which the slip above already answers.
            <Disclosure
              title="Request details"
              summary={copy(
                (b.parcel_summary?.total ?? 1) === 1
                  ? '{{n}} parcel, your note and payment records'
                  : '{{n}} parcels, your note and payment records',
                { n: b.parcel_summary?.total ?? b.parcels?.length ?? 1 },
              )}
            >
              {details}
            </Disclosure>
          ) : (
            details
          )}
          {(b.payment_obligations ?? [])
            .filter((o) => o.direction === 'outbound')
            .map((o) => (
              <Notice key={o.id}>
                Refund {o.is_satisfied ? 'settled' : 'outstanding'}:{' '}
                {peso(o.outstanding_amount)} via {methodName(o.payment_method)}.
                The store confirms it once they see your payment.
              </Notice>
            ))}
          {b.allowed_actions.some((action) => action === 'cancel') && (
            <AppButton
              label="Cancel booking"
              variant="secondary"
              tone="danger"
              icon={XCircle}
              loading={cancelling}
              onPress={() =>
                decide({
                  title: 'Cancel this booking?',
                  message:
                    'The request will end. Any paid amount requiring a refund must be settled by the store owner.',
                  record: copy('Booking #{{id}} · {{store}}', {
                    id,
                    store: b.store?.name ?? copy('Assigned store'),
                  }),
                  icon: XCircle,
                  confirmLabel: 'Cancel booking',
                  cancelLabel: 'Keep booking',
                  onConfirm: () => void cancel(),
                })
              }
            />
          )}
          {!showsHero && !ended && (
            <AppButton
              label="Refresh status"
              variant="tonal"
              icon={ArrowsClockwise}
              onPress={refreshed}
            />
          )}
        </>
      )}
    </BookingPage>
  );
}
/**
 * A request that ended before it was completed, told plainly: what happened and when, the store it
 * was with, the reason in the server's words, whether anything was charged, and where to go next.
 *
 * "Nothing was charged" is only said when the record proves it — no payment was ever owed and no
 * payment was ever sent. Otherwise the refund notices below the details speak for the money.
 */
function EndedBookingCard({
  booking: b,
  payments,
}: {
  booking: Booking;
  payments: Payment[];
}) {
  const store = b.store?.name ?? copy('The store');
  const words = endedCopy(b, store);
  const at =
    b.status === 'declined'
      ? b.declined_at
      : b.status === 'expired'
        ? b.expired_at
        : b.cancelled_at;
  const charged =
    (b.payment_obligations ?? []).some((o) => o.direction === 'inbound') ||
    payments.length > 0;
  const count = b.parcel_summary?.total ?? b.parcels?.length ?? 1;
  return (
    <View className="gap-4">
      <Text
        accessibilityRole="header"
        className="text-center font-jakarta-bold text-ink-primary type-screen-title"
      >
        {words.title}
      </Text>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="flex-row justify-center gap-3 border-b-[6px] border-border-sand-edge pb-1 opacity-80"
      >
        {Array.from({ length: Math.min(count, 5) }, (_, i) => (
          <View
            key={i}
            style={{ transform: [{ rotate: i % 2 ? '8deg' : '-10deg' }] }}
          >
            <ParcelBox n={i + 1} />
          </View>
        ))}
      </View>
      <TapedSlip>
        {words.quote ? (
          <>
            <View className="flex-row items-center gap-3">
              <StoreTile store={b.store} />
              <View className="min-w-0 flex-1">
                <Text
                  translate={false}
                  className="font-jakarta-bold text-ink-primary type-label"
                >
                  {store}
                </Text>
                <Text className="text-ink-secondary type-metadata">says</Text>
              </View>
            </View>
            <Text
              selectable
              translate={false}
              className="font-jakarta-semibold text-ink-primary type-section-title"
            >{`“${words.quote}”`}</Text>
          </>
        ) : (
          <Text className="text-ink-primary type-body-shopper">
            {words.reason}
          </Text>
        )}
        <View className="flex-row items-center justify-between gap-2">
          {at ? (
            <Text translate={false} className="text-ink-secondary type-caption">
              {philippineTime(at)}
            </Text>
          ) : (
            <View />
          )}
          <Stamp label={words.stamp} tone="bad" />
        </View>
      </TapedSlip>
      {charged ? (
        <BoardNotice
          tone="tint"
          title="Sent money for this request?"
          body="If you transferred anything, the store settles the refund. Your payment records are under Request details."
        />
      ) : (
        <View className="flex-row items-center gap-2">
          <DecorIcon
            icon={CheckCircle}
            size={theme.icon.small}
            color={theme.color.status.success.foreground}
          />
          <Text className="min-w-0 flex-1 text-ink-primary type-caption">
            Nothing was charged for this request.
          </Text>
        </View>
      )}
      <View className="gap-3">
        <AppButton
          label="Find another store"
          icon={MagnifyingGlass}
          onPress={() => router.dismissTo('/shopper/home')}
        />
        <AppButton
          label={copy('Book {{store}} again', { store })}
          variant="sand"
          icon={Storefront}
          onPress={() =>
            router.push({
              pathname: '/shopper/book/[store]',
              params: { store: b.store_id },
            })
          }
        />
      </View>
    </View>
  );
}

type Milestone = {
  key: string;
  label: string;
  /** The server's own timestamp. Absent means it has not happened, never that it happened quietly. */
  at?: string | null;
  icon: ComponentType<IconProps>;
  /** Evidence hanging off the row, such as the photo taken when a parcel was received. */
  extra?: ReactNode;
  /**
   * `ended` is a milestone that was reached but is not progress — an expired parcel. It has a
   * timestamp, so without this it would fill in the same teal the good outcomes use.
   */
  tone?: 'done' | 'ended';
  /** A heading that opens a run of related rows, drawn above this row's own label. */
  heading?: { title: string; value?: string };
};

/**
 * What has happened to this booking and exactly when, as a vertical rail. It replaced a
 * three-column track: a row per milestone has the whole card width, so a label and a full
 * Philippine-time stamp both hold their line instead of wrapping or running off the screen.
 *
 * Every date is a server field. A milestone with no timestamp reads "Not yet" and stays hollow —
 * nothing here is derived from elapsed time, and nothing is filled in on the server's behalf.
 */
function BookingTimeline({ milestones }: { milestones: Milestone[] }) {
  return (
    <View>
      {milestones.map((milestone, i) => {
        const done = !!milestone.at;
        const ended = done && milestone.tone === 'ended';
        const last = i === milestones.length - 1;
        return (
          <View key={milestone.key}>
            {milestone.heading && (
              // The rows below a heading are a set, not a sequence — parcels arrive in any
              // order. The break it puts in the rule is the point: it says the run that
              // follows is no longer one thing after another.
              <View className="flex-row items-baseline justify-between gap-3 pb-2">
                <Text
                  accessibilityRole="header"
                  className="min-w-0 shrink font-jakarta-semibold text-label text-ink-primary"
                >
                  {milestone.heading.title}
                </Text>
                {!!milestone.heading.value && (
                  <Text
                    translate={false}
                    className="min-w-0 shrink text-right text-ink-secondary type-caption"
                  >
                    {milestone.heading.value}
                  </Text>
                )}
              </View>
            )}
            <View className="flex-row gap-3">
              <View className="items-center">
                <View
                  className={`h-8 w-8 shrink-0 items-center justify-center rounded-pill ${ended ? 'bg-danger-surface' : done ? 'bg-action-shopper' : 'bg-booking-muted'}`}
                >
                  <DecorIcon
                    icon={milestone.icon}
                    size={theme.icon.small}
                    color={
                      ended
                        ? theme.color.status.danger.foreground
                        : done
                          ? theme.color.text.onAction
                          : theme.color.text.secondary
                    }
                  />
                </View>
                {/* The rule runs from this node to the next, so the last row draws none. */}
                {!last && (
                  <View
                    className={`flex-1 border-l ${done ? 'border-action-shopper' : 'border-booking-muted'}`}
                  />
                )}
              </View>
              <View className={`min-w-0 flex-1 gap-1 ${last ? '' : 'pb-4'}`}>
                <Text
                  className={`font-jakarta-semibold text-label ${done ? 'text-ink-primary' : 'text-ink-secondary'}`}
                >
                  {milestone.label}
                </Text>
                <Text
                  selectable
                  translate={false}
                  className="tabular-nums text-ink-secondary type-caption"
                >
                  {milestone.at ? philippineTime(milestone.at) : 'Not yet'}
                </Text>
                {milestone.extra}
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * The photo the store owner took as they accepted custody of the parcel. It is a private backend
 * file: the thumbnail and the enlarged view both fetch it with the bearer token as a header, and
 * the URL is never rendered, shared or logged.
 */
function ReceiptPhoto({
  booking: b,
  parcel,
}: {
  booking: Booking;
  parcel: number;
}) {
  const [open, setOpen] = useState(false);
  const token = useAuthToken();
  const source = token
    ? privateImage(`/bookings/${b.id}/parcels/${parcel}/receipt-photo`, token)
    : undefined;
  if (!source) return null;
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel="Photo taken when the store received this parcel. Open a larger view."
        onPress={() => setOpen(true)}
        className="mt-1 flex-row items-center gap-2 self-start rounded-card bg-booking-muted p-2"
      >
        <Image
          source={source}
          style={{
            width: theme.target.prominent,
            height: theme.target.prominent,
            borderRadius: theme.radius.control,
          }}
          resizeMode="cover"
        />
        <View className="flex-row items-center gap-1 pr-2">
          <DecorIcon
            icon={ImageIcon}
            size={theme.icon.small}
            color={theme.color.action.shopper}
          />
          <Text className="font-jakarta-semibold text-label text-action-shopper">
            View photo
          </Text>
        </View>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View
          className="flex-1 items-center justify-center gap-6 p-6"
          style={{ backgroundColor: theme.color.overlay.scrim }}
        >
          <Image
            source={source}
            accessibilityLabel="Photo taken when the store received this parcel"
            className="w-full flex-1 rounded-panel"
            resizeMode="contain"
          />
          {/* Swipe-back must never be the only way out of an overlay. */}
          <AppButton label="Close" onPress={() => setOpen(false)} />
        </View>
      </Modal>
    </>
  );
}

type Parcel = NonNullable<Booking['parcels']>[number];

/**
 * When a parcel last moved, for ordering. Parcels are a set, not a sequence: the store can
 * receive number three first, so the rail is ordered by what happened rather than by parcel
 * number. One that has not moved sorts last and keeps its own numbering there.
 */
const parcelEventAt = (parcel: Parcel) =>
  Date.parse(
    parcel.claimed_at ?? parcel.expired_at ?? parcel.received_at ?? '',
  ) || Infinity;

/**
 * One rail row per parcel, at the furthest point it has reached. Two rows per parcel — every
 * "received", then every "claimed" — repeated the whole list twice and made a three-parcel
 * booking read as six milestones that had not happened.
 *
 * The stage comes from the server's timestamps, not from `status`, which is the rule the rest
 * of this rail already follows. An earlier stamp is not lost when a parcel moves on: it stays
 * on the row as a labelled line beneath.
 */
function parcelMilestones(
  b: Booking,
  parcels: Parcel[],
  many: boolean,
): Milestone[] {
  const name = (position: number, stage: string) =>
    many ? `Parcel ${position} ${stage}` : `Parcel ${stage}`;
  const summary = b.parcel_summary;
  const rows = [...parcels]
    .sort(
      (a, c) => parcelEventAt(a) - parcelEventAt(c) || a.position - c.position,
    )
    .flatMap((parcel): Milestone[] => {
      const photo =
        parcel.received_at && parcel.receipt_photo_available ? (
          <ReceiptPhoto booking={b} parcel={parcel.id} />
        ) : null;
      const stage: Pick<Milestone, 'label' | 'at' | 'icon' | 'tone'> =
        parcel.claimed_at
          ? {
              label: name(parcel.position, 'claimed'),
              at: parcel.claimed_at,
              icon: Flag,
            }
          : parcel.expired_at
            ? {
                label: name(parcel.position, 'expired'),
                at: parcel.expired_at,
                icon: Prohibit,
                tone: 'ended' as const,
              }
            : parcel.received_at
              ? {
                  label: name(parcel.position, 'received'),
                  at: parcel.received_at,
                  icon: Package,
                }
              : {
                  // The label names the milestone that is awaited, as every other unreached
                  // row on this rail does; "Not yet" under it is what says it has not happened.
                  label: name(parcel.position, 'received'),
                  at: null,
                  icon: Package,
                };
      // The store paying the courier the COD comes before the parcel can be received. It gets
      // its own row only once it happened: a parcel without COD never had this step to wait on.
      const settlement = parcel.courier_settlement;
      const codPaid =
        settlement?.paid_at && settlement.status !== 'reversed'
          ? [
              {
                key: `parcel-${parcel.id}-cod`,
                label: many
                  ? copy('Parcel {{position}} COD paid by store', {
                      position: parcel.position,
                    })
                  : copy('COD paid by store'),
                at: settlement.paid_at,
                icon: Wallet,
              },
            ]
          : [];
      return [
        ...codPaid,
        {
          ...stage,
          key: `parcel-${parcel.id}`,
          extra:
            photo || (parcel.claimed_at && parcel.received_at) ? (
              <View className="gap-2 pt-1">
                {parcel.claimed_at && parcel.received_at && (
                  <Line
                    variant="compact"
                    label="Received"
                    value={philippineTime(parcel.received_at)}
                  />
                )}
                {photo}
              </View>
            ) : undefined,
        },
      ];
    });
  // The heading opens the run, whichever row comes first.
  if (rows[0] && summary) {
    rows[0] = {
      ...rows[0],
      // Not "Parcels": the records section further down already owns that heading,
      // and these rows are where each one has got to, not what is in it.
      heading: {
        title: many ? 'Your parcels' : 'Your parcel',
        value: `${summary.received + summary.claimed} of ${summary.total} received`,
      },
    };
  }
  return rows;
}

/**
 * What the hero says for each status it is drawn for. The chip label, its tone and the sentence
 * under it all come from here rather than from literals in the markup: the card outlives `active`
 * now, and "Active" was hardcoded beside a store name whose booking had already finished.
 *
 * The completed sentence says "final state", not "claimed": a booking completes once every parcel
 * is terminal and at least one was claimed, so some of them may have expired instead.
 */
const heroStates: Record<
  string,
  {
    chip: string;
    tone: ChipTone;
    icon: ComponentType<IconProps>;
    decor: ComponentType<IconProps>;
    heading: string;
    body: string;
  }
> = {
  active: {
    chip: 'Active',
    tone: 'success',
    icon: CheckCircle,
    decor: Package,
    heading: 'Your booking is active.',
    body: 'The store is now expecting your parcels. Coordinate delivery with your courier.',
  },
  completed: {
    chip: 'Completed',
    tone: 'success',
    icon: Check,
    decor: Flag,
    heading: 'Your booking is complete.',
    body: 'Every parcel has reached its final state. Each record is below.',
  },
};

/** A status this build does not know is never dressed up as progress. */
const unknownHeroState = {
  chip: 'Status unavailable',
  tone: 'neutral' as ChipTone,
  icon: Package,
  decor: Package,
  heading: 'We can’t show this booking’s status yet.',
  body: 'Refresh to see its latest status, or update AbotSari.',
};

/**
 * Where the booking stands, as a card. Every node and every value here is a server field: the
 * booking's own status and the parcel tallies the API returns. Nothing is inferred from elapsed
 * time, and a node stays unfilled until a count proves it — a filled node is the whole signal.
 */
function BookingHero({ booking: b }: { booking: Booking }) {
  const stacked = useStacked();
  const hero = heroStates[b.status] ?? unknownHeroState;
  const parcels = b.parcels ?? [];
  // One booking's parcels are numbered only when there is more than one of them to tell apart.
  const many = parcels.length > 1;
  const milestones: Milestone[] = [
    {
      key: 'sent',
      label: 'Request sent',
      at: b.created_at,
      icon: PaperPlaneTilt,
    },
    {
      key: 'accepted',
      label: 'Store accepted',
      at: b.accepted_at,
      icon: Storefront,
    },
    {
      key: 'active',
      label: 'Booking active',
      at: b.activated_at,
      icon: CheckCircle,
    },
    ...parcelMilestones(b, parcels, many),
    // Always drawn, hollow until the server says so. One row per parcel states where each one
    // has got to; this is the row that still says where the whole booking is going.
    {
      key: 'completed',
      label: 'Booking completed',
      at: b.completed_at,
      icon: Check,
    },
  ];
  return (
    <View className="gap-4 rounded-panel bg-surface p-4">
      <View className="flex-row items-start gap-3">
        <StoreTile store={b.store} />
        <View className="min-w-0 flex-1 gap-2">
          <View className="flex-row items-start justify-between gap-2">
            <Text
              translate={false}
              className="min-w-0 flex-1 font-jakarta-bold text-section-title text-ink-primary"
            >
              {b.store?.name ?? 'Assigned store'}
            </Text>
            <StatusChip label={hero.chip} icon={hero.icon} tone={hero.tone} />
          </View>
          <View className="flex-row items-start gap-1">
            <DecorIcon
              icon={MapPin}
              size={theme.icon.small}
              color={theme.color.action.shopper}
            />
            <Text
              translate={false}
              className="min-w-0 flex-1 text-ink-secondary type-caption"
            >
              {`${b.store?.address}, ${b.store?.barangay}, ${b.store?.city}`}
            </Text>
          </View>
        </View>
      </View>
      {/* Success tone, a check and a sentence that names the state: the colour never carries it. */}
      <View className="flex-row items-center gap-3 rounded-card bg-success-surface p-4">
        {/* A filled glyph is reserved for a selected nav state, so the solid disc the design
          asks for is drawn as a surface with a regular check inside it. */}
        <View className="h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-action-shopper">
          <DecorIcon
            icon={Check}
            size={theme.icon.standard}
            color={theme.color.text.onAction}
          />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text className="font-jakarta-bold text-body-shopper text-ink-primary">
            {hero.heading}
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            className="text-ink-secondary type-caption"
          >
            {hero.body}
          </Text>
        </View>
        {/* The second glyph is pure decoration, so it is the first thing to go when the copy
          beside it needs the width. */}
        {!stacked && (
          <DecorIcon
            icon={hero.decor}
            size={theme.icon.large}
            color={theme.color.status.success.foreground}
          />
        )}
      </View>
      <BookingTimeline milestones={milestones} />
    </View>
  );
}

function BookingNotes({ booking: b }: { booking: Booking }) {
  return (
    <SectionCard icon={Note} tone="fee" title="Booking notes">
      <View className="rounded-card bg-booking-muted p-3">
        {b.notes ? (
          <Text
            selectable
            translate={false}
            className="text-ink-primary type-body-shopper"
          >
            {b.notes}
          </Text>
        ) : (
          <Text className="text-ink-secondary type-body-shopper">
            Not provided
          </Text>
        )}
      </View>
    </SectionCard>
  );
}

/**
 * The active booking, in the Welcome→Verify world: the store's teal sign with an "Active" tag
 * hanging from it, then the parcel cells (held first), the focused parcel's tag, the rail, the
 * accepted charges pinned as a note, and the booking notes. Claim stays pinned at the foot. Every
 * status, time and amount is a server field; nothing is derived from elapsed time.
 */
const CELL: Record<
  string,
  { box: string; ink: string; word: string; icon: ComponentType<IconProps> }
> = {
  received: {
    box: 'border-action-shopper bg-action-shopper',
    ink: 'text-ink-action',
    word: 'Held',
    icon: Package,
  },
  pending: {
    box: 'border-2 border-dashed border-border-add-edge bg-surface',
    ink: 'text-ink-secondary',
    word: 'Awaiting',
    icon: Clock,
  },
  claimed: {
    box: 'border-transparent bg-success-surface',
    ink: 'text-ink-on-success-surface',
    word: 'Released',
    icon: Check,
  },
  expired: {
    box: 'border-transparent bg-disabled-surface',
    ink: 'text-ink-secondary',
    word: 'Expired',
    icon: Prohibit,
  },
};
/** A parcel status this build does not know reads as unavailable, never as held or released. */
const unknownCell = {
  box: 'border-border-field bg-surface',
  ink: 'text-ink-secondary',
  word: 'Updating',
  icon: Package,
};
const CELL_ORDER: Record<string, number> = {
  received: 0,
  pending: 1,
  claimed: 2,
  expired: 3,
};

function parcelWhen(p: Parcel) {
  if (p.status === 'claimed' && p.claimed_at)
    return copy('Released to you {{time}}', {
      time: philippineTime(p.claimed_at),
    });
  if (p.status === 'received' && p.received_at)
    return copy('At the store since {{time}}', {
      time: philippineTime(p.received_at),
    });
  if (p.status === 'expired' && p.expired_at)
    return copy('Reservation ended {{time}}', {
      time: philippineTime(p.expired_at),
    });
  if (p.expected_until)
    return copy('Expected {{window}}', {
      window: dateRangeLabel(p.expected_from, p.expected_until),
    });
  return parcelStatusNames[p.status] ?? copy('Status unavailable');
}

/** "₱0.00, no online part" when a COD parcel's principal is all cash. */
/**
 * The online part of a COD parcel. "No online part" only when the server says the digital amount is
 * zero; a missing amount is "Not provided", never a guess from a missing provider.
 */
const digitalPrincipal = (p: Parcel) =>
  p.digital_cod_amount == null
    ? copy('Not provided')
    : cents(p.digital_cod_amount) === 0
      ? copy('{{amount}}, no online part', {
          amount: peso(p.digital_cod_amount),
        })
      : p.digital_payment_provider
        ? `${peso(p.digital_cod_amount)} · ${methodName(p.digital_payment_provider)}`
        : peso(p.digital_cod_amount);

function WaybillGroup({
  title,
  rows,
}: {
  title: string;
  rows: ([string, string] | null | false | undefined)[];
}) {
  return (
    <View className="gap-1 py-2">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-ink-secondary type-caption"
      >
        {title}
      </Text>
      {rows
        .filter((row): row is [string, string] => !!row)
        .map(([label, value]) => (
          <Line key={label} variant="compact" label={label} value={value} />
        ))}
    </View>
  );
}

/** The parcel's own fields, grouped as a waybill: what's inside, money, timing. */
function Waybill({
  booking: b,
  parcel: p,
}: {
  booking: Booking;
  parcel: Parcel;
}) {
  const submitted =
    b.submitted_pricing_snapshot?.service_fee.line_items[p.position - 1]
      ?.allocated_fee;
  return (
    <View className="mx-3 mb-3 rounded-card bg-panel-shopper px-3 py-1">
      <WaybillGroup
        title={copy('What’s inside')}
        rows={[
          [
            copy('Parcel size'),
            sizeNames[p.size_category] ?? copy('Size unavailable'),
          ],
          [copy('Contents'), parcelCategory(p.content_category).label],
          !!p.description && [copy('Parcel description'), p.description],
          [copy('Courier'), p.courier_name || copy('Not provided')],
          [copy('Tracking number'), p.tracking_number || copy('Not provided')],
        ]}
      />
      <View className="border-t border-border" />
      <WaybillGroup
        title={copy('Money')}
        rows={[
          [
            copy('Parcel payment'),
            p.is_cod ? copy('Cash on delivery') : copy('Prepaid'),
          ],
          p.is_cod && [
            copy('COD amount'),
            p.deferred_cod
              ? copy('{{amount}}, deferred, payable later', {
                  amount: peso(p.cod_amount ?? '0'),
                })
              : peso(p.cod_amount ?? '0'),
          ],
          p.is_cod &&
            !p.deferred_cod && [
              copy('COD in cash'),
              peso(p.cash_cod_amount ?? '0'),
            ],
          p.is_cod &&
            !p.deferred_cod && [copy('COD online'), digitalPrincipal(p)],
          p.is_cod &&
            !p.deferred_cod &&
            cents(p.cod_conversion_fee ?? '0') > 0 && [
              copy('Digital conversion'),
              `${p.cod_conversion_rate}% · ${peso(p.cod_conversion_fee ?? '0')}`,
            ],
          [copy('Parcel fee'), peso(p.allocated_fee)],
          submitted !== undefined &&
            cents(submitted) !== cents(p.allocated_fee) && [
              copy('Parcel fee when you booked'),
              peso(submitted),
            ],
        ]}
      />
      <View className="border-t border-border" />
      <WaybillGroup
        title={copy('Timing')}
        rows={[
          !!p.expected_until && [
            copy('Expected arrival'),
            dateRangeLabel(p.expected_from, p.expected_until),
          ],
          !!p.reservation_expires_at && [
            copy('Reservation ends'),
            philippineTime(p.reservation_expires_at),
          ],
          !p.expected_until &&
            !p.reservation_expires_at && [copy('Dates'), copy('Not provided')],
        ]}
      />
    </View>
  );
}

/** The focused parcel as a tag: number and status, courier and tracking, its facts, its claim. */
function ParcelTag({
  booking: b,
  parcel: p,
  onClaim,
}: {
  booking: Booking;
  parcel: Parcel;
  /** Present only when this card offers its own claim (more than one parcel is held). */
  onClaim?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const cell = CELL[p.status] ?? unknownCell;
  const held = p.status === 'received';
  return (
    <View
      testID={`parcel-tag-${p.position}`}
      className={`rounded-panel bg-surface ${held ? 'border-2 border-action-shopper' : 'border border-border'}`}
    >
      <View className="gap-2 p-4">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text
            accessibilityRole="header"
            className="font-jakarta-extrabold text-body-shopper text-ink-primary"
          >
            {copy('Parcel {{position}}', { position: p.position })}
          </Text>
          <View
            className={`flex-row items-center gap-1 rounded-pill px-2 py-1 ${held ? 'bg-action-shopper' : p.status === 'claimed' ? 'bg-success-surface' : p.status === 'expired' ? 'bg-disabled-surface' : 'border border-dashed border-border-add-edge bg-surface'}`}
          >
            <cell.icon
              size={theme.icon.small}
              color={
                held
                  ? theme.color.text.onAction
                  : p.status === 'claimed'
                    ? theme.color.status.success.foreground
                    : theme.color.text.secondary
              }
            />
            <Text
              className={`font-jakarta-bold type-metadata ${held ? 'text-ink-action' : p.status === 'claimed' ? 'text-ink-on-success-surface' : 'text-ink-secondary'}`}
            >
              {parcelStatusNames[p.status] ?? copy('Status unavailable')}
            </Text>
          </View>
        </View>
        <View>
          <Text translate={false} className="text-ink-secondary type-caption">
            {p.courier_name || copy('Courier not provided')}
          </Text>
          {p.tracking_number ? (
            <Text
              selectable
              translate={false}
              className="font-jakarta-bold text-ink-primary type-section-title"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {p.tracking_number}
            </Text>
          ) : (
            <Text className="text-ink-secondary type-body-owner">
              No tracking number
            </Text>
          )}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {[
            sizeNames[p.size_category] ?? copy('Size unavailable'),
            parcelCategory(p.content_category).label,
          ].map((fact) => (
            <Text
              key={fact}
              className="rounded-pill bg-sand-well px-3 py-1 font-jakarta-semibold text-ink-primary type-metadata"
            >
              {fact}
            </Text>
          ))}
          <View
            className={`flex-row items-center gap-1 rounded-pill px-3 py-1 ${p.is_cod ? 'bg-warning-surface' : 'bg-sand-well'}`}
          >
            {p.is_cod ? (
              <Coins
                size={theme.icon.small}
                color={theme.booking.color.scheduled}
              />
            ) : null}
            <Text
              className={`font-jakarta-semibold type-metadata ${p.is_cod ? 'text-booking-scheduled' : 'text-ink-primary'}`}
            >
              {p.is_cod
                ? copy('COD {{amount}}', { amount: peso(p.cod_amount ?? '0') })
                : copy('Prepaid')}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center gap-2">
          <cell.icon
            size={theme.icon.medium}
            color={
              held
                ? theme.color.action.shopper
                : p.status === 'claimed'
                  ? theme.color.status.success.foreground
                  : theme.color.text.secondary
            }
          />
          <Text
            translate={false}
            className={`min-w-0 flex-1 font-jakarta-semibold text-caption ${p.status === 'claimed' ? 'text-success-foreground' : 'text-ink-primary'}`}
          >
            {parcelWhen(p)}
          </Text>
        </View>
        {onClaim ? (
          <View className="gap-1 pt-1">
            <AppButton
              label={copy('Claim parcel {{position}}', {
                position: p.position,
              })}
              variant="secondary"
              icon={QrCode}
              accessibilityHint={copy(
                'Opens the claim QR for the store owner to scan.',
              )}
              onPress={onClaim}
            />
            <Text className="text-ink-secondary type-metadata">
              Only this one. Claim all is below.
            </Text>
          </View>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-target flex-row items-center justify-between border-t border-dashed border-border px-4"
      >
        <Text className="text-action-shopper type-label">
          {open ? copy('Hide parcel details') : copy('Parcel details')}
        </Text>
        {open ? (
          <CaretUp
            size={theme.icon.medium}
            color={theme.color.action.shopper}
          />
        ) : (
          <CaretDown
            size={theme.icon.medium}
            color={theme.color.action.shopper}
          />
        )}
      </Pressable>
      {open ? <Waybill booking={b} parcel={p} /> : null}
    </View>
  );
}

/** The rail: the verify info strip turned on its side. Hollow until the server stamps a row. */
function Rail({ milestones }: { milestones: Milestone[] }) {
  return (
    <View className="gap-3 rounded-panel bg-panel-shopper p-4">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-section-title text-ink-primary"
      >
        Timeline
      </Text>
      <View>
        {milestones.map((m, i) => {
          const done = !!m.at;
          const ended = done && m.tone === 'ended';
          const last = i === milestones.length - 1;
          return (
            <View key={m.key}>
              {m.heading ? (
                <View className="flex-row justify-between gap-2 pb-2 pl-9">
                  <Text className="font-jakarta-extrabold text-ink-primary type-caption">
                    {m.heading.title}
                  </Text>
                  {m.heading.value ? (
                    <Text
                      translate={false}
                      className="text-ink-secondary type-caption"
                    >
                      {m.heading.value}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View className="flex-row gap-3">
                <View className="items-center">
                  <View
                    className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${ended ? 'border-danger-foreground bg-danger-foreground' : done ? 'border-action-shopper bg-action-shopper' : 'border-border-progress-idle bg-surface'}`}
                  >
                    {done ? (
                      ended ? (
                        <XCircle
                          size={theme.icon.small}
                          color={theme.color.text.onAction}
                        />
                      ) : (
                        <Check
                          size={theme.icon.small}
                          weight="bold"
                          color={theme.color.text.onAction}
                        />
                      )
                    ) : null}
                  </View>
                  {!last ? (
                    <View
                      className={`flex-1 ${done ? 'bg-map-mint' : 'bg-border-progress-idle'}`}
                      style={{ width: theme.border.focus }}
                    />
                  ) : null}
                </View>
                <View className={`min-w-0 flex-1 gap-1 ${last ? '' : 'pb-4'}`}>
                  <Text
                    className={`font-jakarta-bold text-body-owner ${done ? 'text-ink-primary' : 'text-ink-secondary'}`}
                  >
                    {m.label}
                  </Text>
                  <Text
                    selectable
                    translate={false}
                    className="text-ink-secondary type-caption"
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {m.at ? philippineTime(m.at) : copy('Not yet')}
                  </Text>
                  {m.extra}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * The cash the shopper hands over at the counter to claim what the store holds: the COD the store
 * fronted, its premium, and the booking fee while no claim has paid it, all priced by the server.
 * Nothing is sent from the app: the store records the cash at the pickup scan, then releases.
 */
function CounterCash({ booking: b }: { booking: Booking }) {
  const [expanded, setExpanded] = useState(false);
  const due = counterDue(b);
  if (due.total === 0) return null;
  const total = decimal(due.total);
  const overdue = due.lines.find((l) => l.overdue);
  const dueBy = due.lines
    .map((l) => l.dueAt)
    .filter((at): at is string => !!at)
    .sort()[0];
  return (
    <View className="gap-3" testID="counter-cash">
      {overdue ? (
        <BoardNotice
          tone="warn"
          icon={Clock}
          title="Your COD repayment is overdue"
          body={
            overdue.dueAt
              ? copy(
                  'It was due {{time}}. Pay it at the counter when you claim.',
                  { time: philippineTime(overdue.dueAt) },
                )
              : 'Pay it at the counter when you claim.'
          }
        />
      ) : null}
      <AmountHero
        eyebrow="Pay in cash"
        lead="at the counter when you claim"
        amount={total}
        meta={copy('{{amount}} in cash at the counter', {
          amount: peso(total),
        })}
        expanded={expanded}
        onToggle={() => setExpanded((show) => !show)}
      >
        {due.lines.map((l) => (
          <View key={l.parcel.id} className="gap-3">
            <AmountRow
              label={copy('COD the store paid')}
              supporting={copy('Parcel {{n}}', { n: l.parcel.position })}
              amount={l.principal}
            />
            {cents(l.premium) > 0 && (
              <AmountRow
                label={
                  l.premiumRate
                    ? copy('Deferred COD premium, {{rate}}%', {
                        rate: Number(l.premiumRate),
                      })
                    : copy('Deferred COD premium')
                }
                supporting={copy('Parcel {{n}}', { n: l.parcel.position })}
                amount={l.premium}
              />
            )}
          </View>
        ))}
        {due.fee ? (
          <AmountRow label={copy('Service fee')} amount={due.fee} />
        ) : null}
        <AmountRow label={copy('Total to pay in cash')} amount={total} strong />
      </AmountHero>
      <BoardNotice
        tone="tint"
        title="No receipt to send"
        body={
          dueBy && !overdue
            ? copy(
                'The store records your cash when they scan your pickup QR, then hands the parcel over. Pay it back by {{time}}.',
                { time: philippineTime(dueBy) },
              )
            : 'The store records your cash when they scan your pickup QR, then hands the parcel over.'
        }
      />
    </View>
  );
}

/** The accepted charges, pinned like reset-sent's note, with the payment the store confirmed. */
/** The purposes that pay the charges this note adds up; refunds and later repayments are not. */
const ACCEPTED_CHARGE_PURPOSES = [
  'service_fee',
  'booking_payment',
  'cod_prefunding',
];

function ChargesNote({
  booking: b,
  payments,
  complete,
}: {
  booking: Booking;
  payments: Payment[];
  /** Every page of payment evidence has loaded, so "none confirmed" is a fact, not a gap. */
  complete: boolean;
}) {
  const totals = b.payment_breakdown?.totals;
  const paid = payments.filter(
    (p) =>
      p.status === 'confirmed' && ACCEPTED_CHARGE_PURPOSES.includes(p.purpose),
  );
  const other = payments.filter((p) => !paid.includes(p));
  return (
    <View className="gap-4 pt-5">
      <View
        className="gap-3 rounded-card bg-surface px-4 pb-4 pt-7"
        style={{
          boxShadow: theme.shadow.pinnedNote,
          transform: [{ rotate: '-0.6deg' }],
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute -top-5 h-10 w-10 items-center justify-center self-center rounded-pill bg-action-shopper"
        >
          <Receipt size={theme.icon.medium} color={theme.color.text.onAction} />
        </View>
        <Text
          accessibilityRole="header"
          className="font-jakarta-bold text-section-title text-ink-primary"
        >
          Accepted charges
        </Text>
        <View className="gap-2">
          <Line label={copy('Service fee')} value={peso(b.service_fee)} />
          <Line
            label={copy('COD conversion fees')}
            value={
              totals?.cod_conversion_fee === null
                ? copy('Unavailable for this older booking')
                : peso(totals?.cod_conversion_fee ?? '0')
            }
          />
        </View>
        <View className="rounded-card bg-success-surface px-3 py-2">
          <Line
            label={copy('Required before activation')}
            value={
              totals?.grand_total === null
                ? copy('See what you owe')
                : peso(totals?.grand_total ?? '0')
            }
          />
        </View>
        <DeferredLines booking={b} />
        {paid.map((payment) => (
          <View key={payment.id} className="flex-row items-center gap-3">
            <View
              className="flex-row items-center gap-1 rounded-control border-2 border-success-foreground px-2 py-1"
              style={{ transform: [{ rotate: '-6deg' }] }}
            >
              <Check
                size={theme.icon.small}
                weight="bold"
                color={theme.color.status.success.foreground}
              />
              <Text className="font-jakarta-extrabold text-caption text-success-foreground">
                {evidenceStates.confirmed?.label ?? copy('Paid')}
              </Text>
            </View>
            <View className="min-w-0 flex-1">
              <Text
                translate={false}
                className="font-jakarta-bold text-body-owner text-ink-primary"
              >
                {`${methodName(payment.payment_method)} · ${peso(payment.submitted_amount)}`}
              </Text>
              <Text
                translate={false}
                className="text-ink-secondary type-caption"
              >
                {payment.external_reference
                  ? copy('Reference {{ref}}', {
                      ref: payment.external_reference,
                    })
                  : payment.proof_available
                    ? copy('Image proof submitted')
                    : copy('No reference')}
              </Text>
            </View>
          </View>
        ))}
        {paid.length || complete ? (
          <Text className="border-t border-border pt-3 text-ink-secondary type-caption">
            {paid.length
              ? copy(
                  'Payment evidence the store confirmed. Each parcel’s own money is in its details.',
                )
              : copy('No confirmed payment is recorded on this booking yet.')}
          </Text>
        ) : null}
      </View>
      {other.map((payment) => (
        <EvidenceStrip key={payment.id} payment={payment} />
      ))}
    </View>
  );
}

/** A booking-type chip in its booking-flow colours: the label carries the meaning. */
function TypeChip({ type }: { type: string }) {
  const visual = typeVisuals[type as keyof typeof typeVisuals];
  if (!visual) return null;
  const TypeIcon = visual.icon;
  return (
    <View
      className={`flex-row items-center gap-2 self-start rounded-pill border py-1 pl-1 pr-3 ${visual.selected}`}
    >
      <View
        className={`items-center justify-center rounded-pill p-1 ${visual.iconFill}`}
      >
        <TypeIcon
          size={theme.icon.small}
          weight="fill"
          color={theme.color.text.onAction}
        />
      </View>
      <Text className="font-jakarta-bold text-ink-primary type-metadata">
        {bookingLabels[type as keyof typeof bookingLabels] ?? type}
      </Text>
    </View>
  );
}

function ActiveBookingPage({
  booking: b,
  payments,
  paymentsComplete,
  onClaim,
  onRefresh,
  onBack,
  children,
}: {
  booking: Booking;
  payments: Payment[];
  paymentsComplete: boolean;
  onClaim: (parcels: number[]) => void;
  /** Pull-to-refresh: re-reads the booking and its payments. */
  onRefresh: () => Promise<unknown>;
  onBack: () => void;
  /** Recovery, notices, refunds: what the page must still say beneath its own sections. */
  children: ReactNode;
}) {
  const bleed = useBleed();
  const parcels = b.parcels ?? [];
  const sorted = [...parcels].sort(
    (a, z) =>
      (CELL_ORDER[a.status] ?? 9) - (CELL_ORDER[z.status] ?? 9) ||
      a.position - z.position,
  );
  const [focusId, setFocusId] = useState<number | undefined>();
  const focus = sorted.find((p) => p.id === focusId) ?? sorted[0];
  const held = parcels.filter((p) => p.status === 'received');
  const got = parcels.filter(
    (p) => p.status === 'received' || p.status === 'claimed',
  ).length;
  const many = parcels.length > 1;
  const milestones: Milestone[] = [
    {
      key: 'sent',
      label: copy('Request sent'),
      at: b.created_at,
      icon: PaperPlaneTilt,
    },
    {
      key: 'accepted',
      label: copy('Store accepted'),
      at: b.accepted_at,
      icon: Storefront,
    },
    {
      key: 'active',
      label: copy('Booking active'),
      at: b.activated_at,
      icon: CheckCircle,
    },
    ...parcelMilestones(b, parcels, many),
    {
      key: 'completed',
      label: copy('Booking completed'),
      at: b.completed_at,
      icon: Check,
    },
  ];
  const ready = held.length
    ? copy('{{count}} ready to claim', { count: held.length })
    : copy('Arriving soon');
  return (
    <AppScreen
      testID="active-booking"
      inset={{ className: 'bg-action-shopper', statusBar: 'light' }}
      onRefresh={onRefresh}
      footer={
        held.length ? (
          <View className="gap-2">
            {held.length > 1 ? (
              <>
                <AppButton
                  label={copy('Claim all {{count}} parcels', {
                    count: held.length,
                  })}
                  icon={QrCode}
                  accessibilityHint={copy(
                    'Opens the claim QR for each held parcel in turn.',
                  )}
                  onPress={() => onClaim(held.map((p) => p.id))}
                  testID="claim-all"
                />
                <Text className="text-center text-ink-secondary type-caption">
                  Shows each parcel’s own claim QR, one after another.
                </Text>
              </>
            ) : (
              <AppButton
                label={copy('Claim parcel {{position}}', {
                  position: held[0]!.position,
                })}
                icon={QrCode}
                accessibilityHint={copy(
                  'Opens the claim QR for the store owner to scan.',
                )}
                onPress={() => onClaim([held[0]!.id])}
                testID="claim-one"
              />
            )}
          </View>
        ) : undefined
      }
    >
      <View className={`${bleed} mb-2`}>
        <View className="gap-3 bg-action-shopper px-4 pb-4 pt-1">
          <View className="min-h-target flex-row items-center justify-between gap-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy('Back to bookings')}
              onPress={onBack}
              className="h-target w-target items-center justify-center rounded-pill bg-canvas active:opacity-80"
            >
              <ArrowLeft
                size={theme.icon.standard}
                color={theme.color.text.primary}
              />
            </Pressable>
            <View
              className="h-12 w-12 overflow-hidden rounded-pill border-2 border-accent-peach bg-photo-well"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {b.store ? (
                <StorePhoto
                  storeId={b.store.id}
                  name={b.store.name}
                  style={{ width: '100%', height: '100%' }}
                  fallback={null}
                />
              ) : null}
            </View>
          </View>
          <View className="gap-1">
            <Text
              accessibilityRole="header"
              translate={false}
              className="font-jakarta-extrabold text-display text-canvas"
            >
              {b.store?.name ?? copy('Assigned store')}
            </Text>
            <Text
              translate={false}
              className="font-jakarta-semibold text-caption text-accent-peach"
            >
              {storeAddress(b.store?.address, b.store?.barangay, b.store?.city)}
            </Text>
          </View>
        </View>
        <SignFoot
          actor="shopper"
          door={
            <View className="items-center">
              <View
                className="h-4 bg-decor-string"
                style={{ width: theme.border.focus }}
              />
              <Swing>
                <View
                  accessible
                  accessibilityLabel={copy('Active, booking {{id}}', {
                    id: b.id,
                  })}
                  className="items-center rounded-card border-2 border-action-shopper bg-canvas px-3 pb-2 pt-4"
                  style={{
                    boxShadow: theme.shadow.hangingTag,
                    minWidth: theme.space[12] * 2,
                  }}
                >
                  <View className="absolute top-1 h-2 w-2 rounded-pill border-2 border-accent-peach bg-canvas" />
                  <Text className="font-jakarta-extrabold text-action-shopper type-section-title">
                    Active
                  </Text>
                  <Text
                    translate={false}
                    className="text-ink-secondary type-metadata"
                  >
                    {copy('Booking {{id}}', { id: b.id })}
                  </Text>
                </View>
              </Swing>
            </View>
          }
        >
          <View className="items-start gap-2">
            <TypeChip type={b.booking_type} />
            <View className="flex-row items-center gap-1">
              <Package
                size={theme.icon.medium}
                color={theme.color.action.shopper}
              />
              <Text className="font-jakarta-bold text-caption text-ink-primary">
                {ready}
              </Text>
            </View>
          </View>
        </SignFoot>
      </View>
      <View className="gap-6 pb-4">
        <View className="gap-2">
          <Text className="font-jakarta-extrabold text-ink-primary type-display">
            Your booking is active.
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            className="text-ink-secondary type-body-shopper"
          >
            The store is now expecting your parcels. Coordinate delivery with
            your courier.
          </Text>
        </View>
        {children}
        <CounterCash booking={b} />
        <View className="gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <Text
              accessibilityRole="header"
              className="font-jakarta-bold text-section-title text-ink-primary"
            >
              {many ? copy('Your parcels') : copy('Your parcel')}
            </Text>
            <Text className="text-ink-secondary type-caption">
              {copy('{{got}} of {{total}} received', {
                got,
                total: parcels.length,
              })}
            </Text>
          </View>
          {many ? (
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={copy('Choose a parcel')}
              className="flex-row gap-2"
            >
              {sorted.map((p) => {
                const cell = CELL[p.status] ?? unknownCell;
                const on = p.id === focus?.id;
                // The focused cell keeps its own edge and gains the board's outer ring (a canvas
                // gap, then ink) and a caret pointing down at its tag. Every cell reserves the
                // ring's room, so focusing one never shifts the row.
                return (
                  <View
                    key={p.id}
                    className="flex-1 rounded-panel"
                    style={{
                      padding: theme.border.focus,
                      borderWidth: theme.border.focus,
                      borderColor: on
                        ? theme.color.text.primary
                        : 'transparent',
                    }}
                  >
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={copy(
                        'Parcel {{position}}, {{status}}',
                        {
                          position: p.position,
                          status:
                            parcelStatusNames[p.status] ??
                            copy('Status unavailable'),
                        },
                      )}
                      onPress={() => setFocusId(p.id)}
                      testID={`parcel-cell-${p.position}`}
                      className={`min-h-16 flex-1 items-center justify-center gap-1 rounded-card border px-1 py-2 ${cell.box}`}
                    >
                      <cell.icon
                        size={theme.icon.medium}
                        color={
                          p.status === 'received'
                            ? theme.color.text.onAction
                            : p.status === 'claimed'
                              ? theme.color.status.success.foreground
                              : theme.color.text.secondary
                        }
                      />
                      <Text
                        className={`font-jakarta-extrabold text-body-owner ${cell.ink}`}
                      >
                        {`P${p.position}`}
                      </Text>
                      <Text
                        className={`font-jakarta-bold type-metadata ${cell.ink} ${p.status === 'expired' ? 'line-through' : ''}`}
                      >
                        {copy(cell.word)}
                      </Text>
                    </Pressable>
                    {on ? (
                      <View
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        pointerEvents="none"
                        className="absolute"
                        style={{
                          bottom: -(theme.space[2] - theme.border.focus),
                          left: '50%',
                          marginLeft: -(theme.space[2] - theme.border.focus),
                          borderLeftWidth: theme.space[2] - theme.border.focus,
                          borderRightWidth: theme.space[2] - theme.border.focus,
                          borderTopWidth: theme.space[2] - theme.border.focus,
                          borderLeftColor: 'transparent',
                          borderRightColor: 'transparent',
                          borderTopColor: theme.color.text.primary,
                        }}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
          {focus ? (
            <ParcelTag
              booking={b}
              parcel={focus}
              onClaim={
                focus.status === 'received' && held.length > 1
                  ? () => onClaim([focus.id])
                  : undefined
              }
            />
          ) : (
            <Text className="text-ink-secondary type-caption">
              No parcel has been recorded on this booking.
            </Text>
          )}
        </View>
        <Rail milestones={milestones} />
        <ChargesNote
          booking={b}
          payments={payments}
          complete={paymentsComplete}
        />
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-jakarta-bold text-section-title text-ink-primary"
          >
            Booking notes
          </Text>
          {b.notes ? (
            <Text
              selectable
              translate={false}
              className="text-ink-primary type-body-shopper"
            >
              {`“${b.notes}”`}
            </Text>
          ) : (
            <Text className="text-ink-secondary type-body-shopper">
              Not provided
            </Text>
          )}
        </View>
      </View>
    </AppScreen>
  );
}

function ParcelCard({
  booking: b,
  parcel: p,
  onClaim,
}: {
  booking: Booking;
  parcel: Parcel;
  /** Absent while the booking cannot be claimed against at all. */
  onClaim?: (parcels: number[]) => void;
}) {
  const submittedAllocation =
    b.submitted_pricing_snapshot?.service_fee.line_items[p.position - 1]
      ?.allocated_fee;
  // Both facts are server fields. A parcel is claimable exactly when the store is holding it and
  // the booking is still running; nothing here decides that on the server's behalf, and the
  // endpoint answers CLAIM_QR_NOT_READY to anyone who asks anyway.
  const claimable = b.status === 'active' && p.status === 'received';
  return (
    // The record folds away because five parcels of ten rows each buried everything under them,
    // and the claim action sits outside the fold: it is the reason the shopper opened this
    // screen, and it must not be behind a tap that looks like it only reveals detail.
    <View className="gap-3">
      <Disclosure
        title={copy('Parcel {{position}}', { position: p.position })}
        summary={parcelStatusNames[p.status] ?? 'Status unavailable'}
      >
        <ParcelRecord
          booking={b}
          parcel={p}
          submittedAllocation={submittedAllocation}
        />
      </Disclosure>
      {claimable && onClaim ? (
        <AppButton
          label={copy('Claim parcel {{position}}', { position: p.position })}
          icon={QrCode}
          accessibilityHint="Opens the claim QR for the store owner to scan."
          onPress={() => onClaim([p.id])}
        />
      ) : null}
    </View>
  );
}

/** The parcel's own fields, as a waybill: one label/value row each, no invented grouping. */
function ParcelRecord({
  booking: b,
  parcel: p,
  submittedAllocation,
}: {
  booking: Booking;
  parcel: Parcel;
  submittedAllocation?: string;
}) {
  return (
    <View className="gap-3 rounded-card bg-booking-muted p-3">
      {/* No parcel name or custody state here: the Disclosure above this is already both, and
        repeating them cost a row and read as two different records. Size is a backend enum, so
        it is mapped and an unknown value stays safe. */}
      <Line
        label="Parcel size"
        value={sizeNames[p.size_category] ?? 'Size unavailable'}
      />
      {/* The shopper's own note about the parcel — prose, not a status, and the server accepts a
        thousand characters of it. It takes the full width and wraps; a pill that runs to eight
        lines has stopped being a badge, and free text was never a state to begin with. */}
      {p.description ? (
        <View className="gap-1">
          <Text className="text-ink-secondary type-caption">
            Parcel description
          </Text>
          <Text
            selectable
            translate={false}
            className="text-ink-primary type-body-shopper"
          >
            {p.description}
          </Text>
        </View>
      ) : null}
      <Line label="Courier" value={p.courier_name || 'Not provided'} />
      <Line
        label="Tracking number"
        value={p.tracking_number || 'Not provided'}
      />
      <Line label="Contents" value={parcelCategory(p.content_category).label} />
      {p.expected_until && (
        <Line
          label="Expected arrival"
          value={dateRangeLabel(p.expected_from, p.expected_until)}
        />
      )}
      {/* How the parcel is paid for, the amount, and when it is due are three separate facts.
        Welding them into one string cost the row its width and was never translatable. */}
      <Line
        label="Parcel payment"
        value={p.is_cod ? 'Cash on delivery' : 'Prepaid'}
      />
      {p.is_cod && (
        <AmountRow
          label="COD amount"
          amount={p.cod_amount ?? '0'}
          supporting={p.deferred_cod ? 'Deferred — payable later' : undefined}
        />
      )}
      {/* The parcel's own fee. On a booking accepted under the retired base-fee model this is
        still the share that parcel paid, so old records read correctly without a caption. */}
      <AmountRow label="Parcel fee" amount={p.allocated_fee} />
      {p.is_cod && !p.deferred_cod && (
        <>
          <Line label="COD in cash" value={peso(p.cash_cod_amount ?? '0')} />
          <Line label="COD online" value={digitalPrincipal(p)} />
          <Line
            label="Digital conversion"
            value={`${p.cod_conversion_rate}% - ${peso(p.cod_conversion_fee ?? '0')}`}
          />
        </>
      )}
      {submittedAllocation !== undefined &&
        submittedAllocation !== p.allocated_fee && (
          <Line
            label="Parcel fee when you booked"
            value={peso(submittedAllocation)}
          />
        )}
      {p.reservation_expires_at && (
        <Line
          label="Reservation ends"
          value={philippineTime(p.reservation_expires_at)}
        />
      )}
    </View>
  );
}

/**
 * One payment attempt as a compact strip: who it went to, where it stands, how much, its ref.
 * The status label is the one the evidence panel uses, so a raw backend enum never reaches the
 * shopper and an unrecognised one reads as "unavailable" rather than as success.
 */
function EvidenceStrip({ payment }: { payment: Payment }) {
  const state = evidenceStates[payment.status] ?? unknownEvidenceState;
  const wallet = isWallet(payment.payment_method)
    ? payment.payment_method
    : null;
  return (
    <View className="gap-3 rounded-card bg-booking-muted p-3">
      {/* The status rides with the method rather than taking a third column: its labels are the
        longest text in the strip and a chip that wraps to three lines stops reading as a badge. */}
      <View className="flex-row items-center gap-2">
        {wallet ? (
          <WalletMark provider={wallet} size={theme.icon.large} />
        ) : (
          <DecorIcon
            icon={Money}
            size={theme.icon.standard}
            color={theme.color.action.shopper}
          />
        )}
        <Text
          translate={false}
          className="min-w-0 flex-1 font-jakarta-semibold text-body-shopper text-ink-primary"
        >
          {methodName(payment.payment_method)}
        </Text>
        <StatusChip label={state.label} icon={state.icon} tone={state.chip} />
      </View>
      <Line label="Amount" value={peso(payment.submitted_amount)} />
      <Line
        label="Reference"
        value={
          payment.external_reference ||
          (payment.proof_available ? 'Image proof submitted' : 'Not provided')
        }
      />
      {payment.rejection_reason && <Notice>{payment.rejection_reason}</Notice>}
      {payment.variance_classification !== 'exact' && (
        <Line
          label={varianceNames[payment.variance_classification] ?? 'Difference'}
          value={peso(String(Math.abs(Number(payment.variance_amount))))}
        />
      )}
    </View>
  );
}

/**
 * The store, charge, parcel and evidence record for a booking. One copy, used by every status:
 * while there is money to send it collapses behind a disclosure so it cannot compete with the
 * amount, and everywhere else it is the body of the page.
 */
function BookingDetails({
  booking: b,
  charges,
  paying,
  payments,
  error,
  hasMore,
  loadingMore,
  onLoadMore,
  onClaim,
}: {
  booking: Booking;
  /** Rendered beside the notes card. Only the accepted-charges panel uses it today. */
  charges?: ReactNode;
  paying: boolean;
  payments: Payment[];
  error?: string;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  /** Opens the claim sub-view for the given parcels. Absent when none can be claimed. */
  onClaim?: (parcels: number[]) => void;
}) {
  // The parcels the store is holding right now, in position order — the ones a claim can act on.
  const held = (b.parcels ?? []).filter((p) => p.status === 'received');
  const evidence = (
    <SectionCard icon={Wallet} title="Payment evidence">
      {error && <Notice>{error}</Notice>}
      {payments.length === 0 && !error && (
        <Text className="text-ink-secondary type-caption">
          No payment has been recorded for this booking yet.
        </Text>
      )}
      {payments.map((payment) => (
        <EvidenceStrip key={payment.id} payment={payment} />
      ))}
      {hasMore && (
        <AppButton
          label="Load more payment evidence"
          loading={loadingMore}
          onPress={onLoadMore}
          variant="secondary"
        />
      )}
    </SectionCard>
  );
  const body = (
    <View className="gap-4">
      {/* The design pairs these two side by side. At phone widths they cannot hold their own
        titles in half a screen — "Accepted charges" alone needs 161pt and 430pt leaves 91 — so
        they keep the card treatment and stack, rather than wrapping every heading to three
        lines. */}
      {charges}
      <BookingNotes booking={b} />
      <SectionCard
        icon={Package}
        title="Parcels"
        count={b.parcel_summary?.total}
      >
        {b.parcels?.length ? (
          b.parcels.map((p) => (
            <ParcelCard key={p.id} booking={b} parcel={p} onClaim={onClaim} />
          ))
        ) : (
          <Text className="text-ink-secondary type-caption">
            No parcel has been recorded on this booking.
          </Text>
        )}
        {/* Below every card, because it acts on all of them. It appears only once there is more
          than one parcel to collect: with a single held parcel the card's own button already is
          this button. The server has no booking-wide credential, so this walks the parcels and
          shows each one's real code — the sub-view says so in as many words. */}
        {onClaim && held.length > 1 ? (
          <AppButton
            label={copy('Claim all {{count}} parcels', { count: held.length })}
            icon={QrCode}
            accessibilityHint="Opens the claim QR for each held parcel in turn."
            onPress={() => onClaim(held.map((p) => p.id))}
          />
        ) : null}
      </SectionCard>
      {evidence}
    </View>
  );
  // While there is money to send, the charge breakdown above is the detail that matters, so the
  // store, notes and parcels leave the screen entirely. Earlier attempts stay one tap away, and
  // only once there is an earlier one to read: the latest is already the panel above.
  if (paying)
    return payments.length > 1 || hasMore || error ? (
      <Disclosure
        title="Past payment attempts"
        summary={`${payments.length} recorded on this booking`}
      >
        {evidence}
      </Disclosure>
    ) : null;
  return body;
}

/** The store's photo in the tile the storefront icon fills when there is none. */
function StoreTile({ store }: { store: Booking['store'] }) {
  const icon = <IconTile icon={Storefront} tone="mint" />;
  if (!store) return icon;
  return (
    <View
      className="shrink-0 overflow-hidden rounded-control"
      style={{ width: theme.target.minimum, height: theme.target.minimum }}
    >
      <StorePhoto
        storeId={store.id}
        name={store.name}
        style={{ width: '100%', height: '100%' }}
        fallback={icon}
      />
    </View>
  );
}
/**
 * SH-15. One task: send this amount to this account before this deadline. Everything the
 * shopper does not need in order to do that sits behind the details disclosure.
 */
function PaymentRequired({
  booking: b,
  due,
  providers,
  cashOnly,
  provider,
  onProvider,
  evidence,
  blocked,
  updatedAt,
  account,
  scrollRef,
  onSubmitting,
  onAttempted,
  onSubmitted,
  onRefresh,
  step,
  onStep,
}: {
  booking: Booking;
  due: Obligation[];
  providers: EWallet[];
  /** No digital activation obligation exists: the whole balance is cash owed at the counter. */
  cashOnly: boolean;
  provider: EWallet;
  onProvider: (provider: EWallet) => void;
  /** Submitted or rejected attempts, newest first, across every wallet. */
  evidence: Payment[];
  blocked: (string | null)[];
  updatedAt?: number;
  account: number;
  scrollRef: RefObject<ScrollView | null>;
  onSubmitting: (busy: boolean) => void;
  onAttempted: () => void;
  onSubmitted: () => void;
  onRefresh: () => void;
  step: 'guide' | 'form';
  onStep: (step: 'guide' | 'form') => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState('');
  const [formTop, setFormTop] = useState(0);
  // Only runs while there is an open window to run down; DeadlinePill shares the same hook.
  const now = useNow(
    !b.payment_review_paused_at &&
      Boolean(b.payment_correction_due_at ?? b.payment_due_at),
  );
  const reduced = useReducedMotion();
  const token = useAuthToken();
  const online = useOnline();
  // The provider tabs default to a wallet the booking actually owes.
  const active = providers.includes(provider)
    ? provider
    : (providers[0] ?? provider);
  const forProvider = due.filter((o) => o.payment_method === active);
  const digitalDue = forProvider.length
    ? decimal(
        forProvider.reduce((sum, o) => sum + cents(o.outstanding_amount), 0),
      )
    : null;
  // "Booking 21 · 1 parcels" was on both halves of this screen.
  const parcelCount = b.parcel_summary?.total ?? 0;
  const meta = `Booking ${b.id} · ${parcelCount} ${parcelCount === 1 ? 'parcel' : 'parcels'}`;
  // Past the server's deadline the booking is cancellable at any moment, so "hand the cash over"
  // stops being advice and becomes a way to lose money to a booking that is about to expire. The
  // window closing is not itself a failure — only the server can say the booking ended — so this
  // states what is known and sends them to an authoritative refresh rather than guessing.
  const dueAt = b.payment_correction_due_at ?? b.payment_due_at;
  const windowClosed =
    !b.payment_review_paused_at && !!dueAt && Date.parse(dueAt) <= now;
  const address = storeAddress(
    b.store?.address,
    b.store?.barangay,
    b.store?.city,
  );
  const changed = chargesChanged(b);
  const quotedTotal = b.submitted_pricing_snapshot?.totals.grand_total ?? null;
  const acceptedTotal = b.payment_breakdown?.totals.grand_total ?? null;
  const whyChanged = changed ? (
    <BoardNotice
      tone="warn"
      title="Why it changed"
      body={
        quotedTotal && acceptedTotal
          ? copy(
              'The store’s accepted charges came to {{accepted}}; your estimate was {{quoted}}. Pay the accepted amount, or cancel if it no longer works for you.',
              { accepted: peso(acceptedTotal), quoted: peso(quotedTotal) },
            )
          : 'The store’s accepted charges differ from your estimate. Open what’s in the amount to compare. You can still cancel.'
      }
    />
  ) : null;
  const cashDue = due.filter((o) => o.payment_method === 'cash');
  const cashTotal = cashDue.length
    ? decimal(cashDue.reduce((sum, o) => sum + cents(o.outstanding_amount), 0))
    : null;
  const receiver = b.payment_receiver_instructions?.find(
    (r) => r.provider === active,
  );
  // Wallets still owed that nobody has sent a receipt for, and the ones already in review.
  const unpaid = providers.filter((p) => !blocked.includes(p));
  const sent = providers.filter((p) => blocked.includes(p));
  // The wait belongs to the store owner only once every owed wallet has a receipt in review.
  const awaiting = allInReview(
    providers,
    evidence.filter((p) => p.status === 'submitted'),
  );
  // This wallet's own current attempt: its receipt in review, or the rejection to answer.
  const activeEvidence = evidence.find((p) => p.payment_method === active);
  const activeSent = blocked.includes(active);
  // Where "still owed" points from a wallet that is already in review.
  const nextUnpaid = unpaid.find((p) => p !== active);
  const owedVia = (p: EWallet) =>
    decimal(
      due
        .filter((o) => o.payment_method === p)
        .reduce((sum, o) => sum + cents(o.outstanding_amount), 0),
    );
  // Land on a wallet that still needs paying rather than one already in review — once, so a
  // shopper who taps back to the sent tab to reread it is not bounced away again.
  const choseTab = useRef(false);
  useEffect(() => {
    if (!choseTab.current && activeSent && nextUnpaid) onProvider(nextUnpaid);
  }, [activeSent, nextUnpaid, onProvider]);
  const chooseTab = useCallback(
    (p: EWallet) => {
      choseTab.current = true;
      onProvider(p);
    },
    [onProvider],
  );
  // The receipt the shopper sent, streamed through the authorised proof route only.
  const proofUri = (payment: Payment) =>
    payment.proof_available && token
      ? privateImage(
          `/bookings/${b.id}/payment-references/${payment.id}/proof`,
          token,
        )
      : undefined;
  const canPay =
    b.allowed_actions.some((action) => action === 'submit_payment') &&
    !blocked.includes(active) &&
    forProvider.length > 0;
  // The form can only be open while the server still allows a submission. Derived rather than
  // stored, so a window closing underneath it takes the form with it instead of leaving a
  // button that cannot work. A landed attempt closes it explicitly, below: reopening it on the
  // shopper's behalf after a rejection would put them in the form before they had read why.
  const open = step === 'form' && canPay && !awaiting;
  const openForm = useCallback(() => {
    onStep('form');
    setNotice('');
  }, [onStep]);
  // A payment window that closes underneath an open form takes the form with it, so the page's
  // heading and its Back gesture never keep pointing at a state that is no longer on screen.
  useEffect(() => {
    if (step === 'form' && !open) onStep('guide');
  }, [step, open, onStep]);
  // SH-15, cash. Nothing on this path is a transfer, so nothing on it borrows the transfer
  // screen's furniture: no wallet tabs, no receiving account, no Send/Upload/Check track and no
  // upload button. The server grants no `submit_payment` here — the owner's cash confirmation is
  // the only thing that can move the booking on, and saying so is the whole screen.
  if (cashOnly)
    return (
      <>
        {!online && (
          <OfflineStrip
            updatedAt={updatedAt}
            consequence="Reconnect before you pay."
          />
        )}
        {windowClosed ? (
          <BoardNotice
            tone="danger"
            title="Don’t hand cash over yet"
            body={copy(
              'The payment window closed at {{time}}. The store may no longer accept it. Refresh to see where your booking stands.',
              { time: manilaClock(dueAt!) },
            )}
          />
        ) : null}
        {whyChanged}
        <AmountHero
          eyebrow={windowClosed ? 'Was due' : 'Pay in cash'}
          lead={windowClosed ? undefined : 'at the counter'}
          closed={windowClosed}
          quoted={changed ? quotedTotal : null}
          amount={cashTotal}
          meta={meta}
          expanded={expanded}
          onToggle={() => setExpanded((show) => !show)}
          onRefresh={onRefresh}
        >
          {cashDue.map((o) => (
            <AmountRow
              key={o.id}
              label={obligationLabels[o.type] ?? 'Other charge'}
              supporting={
                o.parcel_id
                  ? `Parcel ${b.parcels?.find((p) => p.id === o.parcel_id)?.position ?? ''}`
                  : undefined
              }
              amount={o.outstanding_amount}
            />
          ))}
          {cashTotal && (
            <AmountRow label="Total to pay in cash" amount={cashTotal} strong />
          )}
        </AmountHero>
        {windowClosed ? null : (
          <>
            <CashAtStoreGuide store={b.store?.name} amount={cashTotal} />
            <BoardNotice
              tone="tint"
              title="No receipt to send"
              body="Cash is confirmed by the store owner in person. There’s nothing to upload."
            />
            {address ? (
              <AddressCard
                title="Find the store"
                body="Pay at the counter."
                address={address}
              />
            ) : null}
          </>
        )}
        <AppButton
          label="Refresh status"
          variant={windowClosed ? 'primary' : 'secondary'}
          icon={ArrowsClockwise}
          onPress={onRefresh}
        />
      </>
    );
  return (
    <>
      {!online && <OfflineStrip updatedAt={updatedAt} />}
      {windowClosed && !awaiting ? (
        <BoardNotice
          tone="danger"
          title="Don’t send money yet"
          body={copy(
            'The payment window closed at {{time}}. The store may no longer accept a payment. It was {{amount}} by {{wallet}}; refresh to see where your booking stands.',
            {
              time: manilaClock(dueAt!),
              amount: digitalDue ? peso(digitalDue) : copy('the amount above'),
              wallet: methodName(active),
            },
          )}
        />
      ) : null}
      {whyChanged}
      {/* Every wallet is in review: one panel per receipt, since each is checked on its own. */}
      {awaiting ? (
        <View className="items-center gap-1">
          <Text
            accessibilityRole="header"
            className="text-center font-jakarta-bold text-ink-primary type-screen-title"
          >
            The store is checking
          </Text>
          <Text className="text-center text-ink-secondary type-body-shopper">
            Your payment timer is paused while they look.
          </Text>
        </View>
      ) : null}
      {awaiting &&
        providers.map((p) => {
          const payment = evidence.find(
            (e) => e.payment_method === p && e.status === 'submitted',
          );
          return payment ? (
            <EvidenceStatusPanel
              key={payment.id}
              payment={payment}
              store={b.store?.name}
              proofUri={proofUri(payment)}
            />
          ) : null;
        })}
      {!awaiting && (
        <>
          <ProviderTabs
            providers={providers}
            value={active}
            sent={sent}
            amounts={Object.fromEntries(providers.map((p) => [p, owedVia(p)]))}
            onChange={chooseTab}
          />
          {activeEvidence?.status === 'rejected' && !open ? (
            <View className="items-center gap-1">
              <Text
                accessibilityRole="header"
                className="text-center font-jakarta-bold text-ink-primary type-screen-title"
              >
                Send a new receipt
              </Text>
              <Text className="text-center text-ink-secondary type-body-shopper">
                {
                  'The store couldn’t match your first one. Fix it before the window ends.'
                }
              </Text>
            </View>
          ) : null}
          {activeEvidence && (
            <EvidenceStatusPanel
              payment={activeEvidence}
              stillDue={digitalDue ?? undefined}
              store={b.store?.name}
              proofUri={proofUri(activeEvidence)}
              onResubmit={canPay ? openForm : undefined}
            />
          )}
        </>
      )}
      {/* This wallet's receipt is with the store, but another wallet has had nothing sent. The
          booking cannot activate — and the payment window keeps running — until it is. */}
      {!awaiting && activeSent && nextUnpaid && (
        <>
          <BoardNotice
            tone="warn"
            title={copy('Your {{wallet}} transfer is still owed', {
              wallet: methodName(nextUnpaid),
            })}
            body={copy(
              'The store has your {{sent}} receipt. The booking can’t start, and the window keeps running, until you send {{amount}} by {{wallet}} too.',
              {
                sent: methodName(active),
                amount: peso(owedVia(nextUnpaid)),
                wallet: methodName(nextUnpaid),
              },
            )}
          />
          <AppButton
            label={`Pay ${methodName(nextUnpaid)} balance`}
            onPress={() => chooseTab(nextUnpaid)}
          />
        </>
      )}
      {!awaiting && !activeSent && (
        <>
          {sent.length > 0 && (
            <BoardNotice
              tone="warn"
              title={copy('Your {{wallet}} transfer is still owed', {
                wallet: methodName(active),
              })}
              body={copy(
                'The store has your {{sent}} receipt. The booking can’t start, and the window keeps running, until you send {{amount}} by {{wallet}} too.',
                {
                  sent: sent.map(methodName).join(' and '),
                  amount: digitalDue ? peso(digitalDue) : copy('the balance'),
                  wallet: methodName(active),
                },
              )}
            />
          )}
          <AmountHero
            eyebrow={
              windowClosed ? 'Was due' : open ? 'You sent' : 'Send exactly'
            }
            lead={windowClosed || open ? undefined : 'to the store’s account'}
            closed={windowClosed}
            quoted={
              changed && providers.length === 1 && !cashTotal
                ? quotedTotal
                : null
            }
            amount={digitalDue}
            meta={meta}
            expanded={expanded}
            onToggle={() => setExpanded((show) => !show)}
            onRefresh={onRefresh}
            compact={open}
            provider={active}
          >
            {forProvider.map((o) => (
              <AmountRow
                key={o.id}
                label={obligationLabels[o.type] ?? 'Other charge'}
                supporting={
                  o.parcel_id
                    ? `Parcel ${b.parcels?.find((p) => p.id === o.parcel_id)?.position ?? ''}`
                    : undefined
                }
                amount={o.outstanding_amount}
              />
            ))}
            {digitalDue && (
              <AmountRow
                label={`Total to send via ${methodName(active)}`}
                amount={digitalDue}
                strong
              />
            )}
          </AmountHero>
          {windowClosed ? (
            <AppButton
              label="Refresh status"
              icon={ArrowsClockwise}
              onPress={onRefresh}
            />
          ) : null}
          {cashTotal && !windowClosed && <CashDueCard amount={cashTotal} />}
          {/* A snapshot exists for every wallet the acceptance froze, which is not the same as
              money being owed on this one — the deferred-COD branch of snapshotReceivers() freezes
              a wallet for the later claim-stage reimbursement even on an otherwise cash booking.
              The obligations decide whether an account is shown, never the snapshot list. */}
          {windowClosed ? null : receiver && forProvider.length > 0 ? (
            <PayToCard
              booking={b}
              provider={active}
              offline={!online}
              receiver={receiver}
              qrUri={
                receiver.has_private_qr && token
                  ? privateImage(
                      `/bookings/${b.id}/payment-qr/${active}`,
                      token,
                    )
                  : undefined
              }
              onCopy={(identifier) =>
                void copyText(identifier).catch((e: Error) =>
                  setNotice(e.message),
                )
              }
              onQrError={() =>
                setNotice(
                  'The payment QR could not load. Send to the account number above instead.',
                )
              }
            />
          ) : (
            <Notice>
              The store has not shared a receiving account for this booking yet.
              Refresh the status before transferring anything.
            </Notice>
          )}
          {notice ? <Notice>{notice}</Notice> : null}
          {/* The instructions and the receipt form are one slot in two states, so only one of
              them is ever mounted. The form is keyed by provider because switching wallets
              means a different set of charges and a different saved draft. */}
          {windowClosed ? null : open ? (
            <Animated.View
              key="form"
              entering={
                reduced ? undefined : FadeInDown.duration(theme.motion.sheet)
              }
              onLayout={(e) => setFormTop(e.nativeEvent.layout.y)}
            >
              <ReceiptForm
                key={`${b.id}:${active}`}
                booking={b}
                provider={active}
                account={account}
                obligations={forProvider}
                mountedAt={formTop}
                scrollRef={scrollRef}
                onSubmitting={onSubmitting}
                onAttempted={onAttempted}
                onSubmitted={() => {
                  onStep('guide');
                  // A split booking is not paid by one receipt: carry on to the wallet still owed.
                  if (nextUnpaid) chooseTab(nextUnpaid);
                  onSubmitted();
                }}
                onClose={() => onStep('guide')}
              />
            </Animated.View>
          ) : (
            <Animated.View
              key="guide"
              entering={
                reduced ? undefined : FadeInDown.duration(theme.motion.sheet)
              }
              className="gap-6"
            >
              {/* Step-by-step transfer instructions under a closed window would be telling the
                  shopper to send money the server will not accept. The server decides whether a
                  submission is still allowed, and when it says no the recovery is to re-read it
                  rather than to guess which of the several reasons applied. */}
              {canPay ? (
                <PaymentGuide amount={digitalDue} provider={active} />
              ) : (
                <Notice>
                  {`This booking is not accepting a ${methodName(active)} payment right now. Refresh the status to see where it stands before you transfer anything.`}
                </Notice>
              )}
              <AppButton
                label="I’ve sent it · add receipt"
                icon={UploadSimple}
                disabled={!canPay}
                onPress={openForm}
              />
            </Animated.View>
          )}
        </>
      )}
    </>
  );
}

/**
 * Something the shopper has to fix before this form can be sent. It raises the app-wide notice as
 * well as returning the message the form keeps inline, because the submit button sits below a
 * scroll and an inline-only message can land off-screen.
 *
 * A server result never comes through here: an unresolved mutation needs a message that stays put.
 */
const invalid = (message: string) => {
  warn(message);
  return new Error(message);
};

/**
 * The receipt submission (SH-16). It used to be a screen of its own; it is now the second state
 * of the payment screen's guidance slot, which is why it still owns all of its own draft, upload
 * and idempotency handling — only its chrome changed.
 *
 * Keyed by booking and provider at the call site: switching wallets means different charges and a
 * different saved draft, so the whole form is rebuilt rather than patched.
 */
function ReceiptForm({
  booking,
  provider,
  account,
  obligations,
  mountedAt,
  scrollRef,
  onSubmitting,
  onAttempted,
  onSubmitted,
  onClose,
}: {
  booking: Booking;
  provider: EWallet;
  account: number;
  obligations: Obligation[];
  /** Offset of this card inside the page scroll, so opening it can bring it into view. */
  mountedAt: number;
  scrollRef: RefObject<ScrollView | null>;
  onSubmitting: (busy: boolean) => void;
  onAttempted: () => void;
  onSubmitted: () => void;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const [saved] = useState(() =>
    readPaymentDraft(account, booking.id, provider),
  );
  const [allocations, setAllocations] = useState<Record<number, string>>(
    () =>
      saved?.allocations ??
      Object.fromEntries(obligations.map((o) => [o.id, o.outstanding_amount])),
  );
  const [amount, setAmount] = useState(
    saved?.amount ??
      decimal(
        obligations.reduce((sum, o) => sum + cents(o.outstanding_amount), 0),
      ),
  );
  const [reference, setReference] = useState(saved?.reference ?? '');
  const [proof, setProof] = useState<
    | {
        uri: string;
        name: string;
        type: string;
      }
    | undefined
  >(saved?.proof);
  useEffect(() => {
    savePaymentDraft(account, booking.id, provider, {
      amount,
      reference,
      allocations,
      proof,
    });
  }, [account, booking.id, provider, amount, reference, allocations, proof]);
  const client = useQueryClient();
  const send = useMutation({
    // Once, under one idempotency key, never retried: an unknown result is looked up by
    // <Recovery> and the booking and its receipts are re-read before anything is sent again.
    mutationFn: ({
      body,
      file,
    }: {
      body: Parameters<typeof bookingApi.pay>[1];
      file?: { uri: string; name: string; type: string };
    }) =>
      mutateOnce(
        account,
        'payment.booking.submit',
        (key) => bookingApi.pay(booking.id, body, key, file),
        booking.id,
      ),
    // Never paused for a connection: a paused financial mutation would send on its own when the
    // phone reconnects. Offline it fails at once and the shopper sees it.
    networkMode: 'always',
    retry: false,
    onSettled: () => {
      void client.invalidateQueries({
        queryKey: ['booking', account, booking.id],
      });
      void client.invalidateQueries({
        queryKey: ['booking-payments', account, booking.id],
      });
    },
  });
  const busy = send.isPending;
  const online = useOnline();
  const [notice, setNotice] = useState('');
  // Opening the form below the fold is the same as not opening it. The scroll waits for the
  // measured offset, so `mountedAt` is a real position rather than the initial zero.
  useEffect(() => {
    if (!mountedAt) return;
    const timer = setTimeout(
      () => scrollRef.current?.scrollTo({ y: mountedAt, animated: !reduced }),
      theme.motion.feedback,
    );
    return () => clearTimeout(timer);
  }, [mountedAt, scrollRef, reduced]);
  // A successful submission closes this form, so the page-wide busy flag has to be released on
  // the way out too. Without the cleanup the whole screen stays pointer-blocked after the one
  // path that matters most — every control below, including Refresh status, would stop working.
  useEffect(() => {
    onSubmitting(busy);
    return () => onSubmitting(false);
  }, [busy, onSubmitting]);
  async function chooseProof() {
    try {
      const selected = await selectBookingProof();
      if (selected.canceled) return;
      const asset = selected.assets[0];
      if (!asset) return;
      const upload = imageUpload(asset, 'payment.jpg');
      if (!upload)
        throw invalid('Choose a JPG, PNG or WebP image no larger than 5 MB.');
      setProof(upload);
      setNotice('');
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  async function submitPayment() {
    if (busy) return;
    setNotice('');
    try {
      if (!reference.trim() && !proof)
        throw invalid('Add a transfer reference, an image proof, or both.');
      const actual = cents(amount);
      if (actual <= 0) throw invalid('Enter the actual amount transferred.');
      // A single charge has no split to decide, so a short transfer allocates itself against it
      // instead of failing a validation the shopper is given no control to answer.
      const allocationPayload = obligations
        .map((o) => ({
          payment_obligation_id: o.id,
          amount: decimal(
            obligations.length === 1
              ? Math.min(actual, cents(o.outstanding_amount))
              : cents(allocations[o.id] || '0'),
          ),
        }))
        .filter((a) => cents(a.amount) > 0);
      const total = allocationPayload.reduce(
        (sum, a) => sum + cents(a.amount),
        0,
      );
      if (
        !total ||
        total > actual ||
        allocationPayload.some(
          (a) =>
            cents(a.amount) >
            cents(
              obligations.find((o) => o.id === a.payment_obligation_id)!
                .outstanding_amount,
            ),
        )
      )
        throw invalid(
          'Put an amount above ₱0 toward each charge, no more than it still needs and no more than you sent in total.',
        );
      const body = {
        payment_method: provider,
        submitted_amount: decimal(actual),
        external_reference: reference.trim() || null,
        allocations: allocationPayload,
      };
      await send.mutateAsync({ body, file: proof ? { ...proof } : undefined });
      removePaymentDraft(account, booking.id, provider);
      onSubmitted();
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      onAttempted();
    }
  }
  const expected = obligations.reduce(
    (sum, o) => sum + cents(o.outstanding_amount),
    0,
  );
  return (
    <View className="gap-6">
      <View className="gap-4 rounded-panel border border-border bg-surface p-4">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text
            accessibilityRole="header"
            className="font-jakarta-semibold text-section-title text-ink-primary"
          >
            Your receipt
          </Text>
          {/* The figure the receipt has to match, kept beside the heading: this form is filled
              in after switching to another app and back. */}
          <Text
            selectable
            translate={false}
            className="font-jakarta-semibold text-label tabular-nums text-ink-secondary"
          >
            {`${methodName(provider)} · ${peso(decimal(expected))}`}
          </Text>
        </View>
        <ProofDropzone
          proof={proof}
          onChoose={() => void chooseProof()}
          onRemove={() => setProof(undefined)}
        />
        <FieldGutter icon={Hash}>
          <FormField
            label="Reference number"
            placeholder={copy('The Ref. No. on your {{wallet}} receipt', {
              wallet: methodName(provider),
            })}
            helper="Not a phone number. Optional if you add the screenshot."
            value={reference}
            maxLength={150}
            onChangeText={setReference}
          />
        </FieldGutter>
        <FieldGutter icon={Money}>
          <FormField
            label="Amount you sent"
            helper="Change this only if you sent a different amount."
            value={amount}
            keyboardType="decimal-pad"
            onChangeText={setAmount}
          />
        </FieldGutter>
        <AllocationSummary
          booking={booking}
          obligations={obligations}
          allocations={allocations}
          amount={amount}
          onChange={(id, value) =>
            setAllocations((current) => ({ ...current, [id]: value }))
          }
        />
      </View>
      {notice ? <InlineNotice tone="warning" message={notice} /> : null}
      <View className="gap-3">
        {!online ? (
          <Text className="text-center text-ink-secondary type-caption">
            Reconnect to send it. Your receipt is kept.
          </Text>
        ) : !reference.trim() && !proof ? (
          <Text className="text-center text-ink-secondary type-caption">
            Add a screenshot or the reference number to send.
          </Text>
        ) : null}
        <AppButton
          label="Send for checking"
          icon={PaperPlaneTilt}
          loading={busy}
          disabled={!online || (!reference.trim() && !proof)}
          onPress={() => void submitPayment()}
        />
        <View className="flex-row items-start gap-2">
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <ShieldCheck
              size={theme.icon.medium}
              color={theme.color.text.secondary}
            />
          </View>
          <Text className="min-w-0 flex-1 text-ink-secondary type-caption">
            {copy(
              'The store checks this against their own {{wallet}}. Sending it doesn’t start your booking yet.',
              { wallet: methodName(provider) },
            )}
          </Text>
        </View>
        {/* Going back to the instructions is not a way to abandon the transfer: every keystroke
            is already in the draft, so the label promises the return trip rather than warning. */}
        <AppButton
          label="Back to payment instructions"
          variant="ghost"
          size="compact"
          icon={ArrowUUpLeft}
          disabled={busy}
          onPress={onClose}
        />
      </View>
    </View>
  );
}
// Shared so the payment screen and the accepted-charges section agree on what "changed" means.
function chargesChanged(b: Booking) {
  const totals = b.payment_breakdown?.totals;
  const snapshot = b.submitted_pricing_snapshot;
  const before = snapshot?.totals;
  const parcelChargesChanged = b.parcels?.some((p, index) => {
    const submitted = snapshot?.cod.parcels[index];
    return (
      submitted &&
      (submitted.cod_conversion_fee !== p.cod_conversion_fee ||
        submitted.cod_conversion_rate !== p.cod_conversion_rate ||
        snapshot?.service_fee.line_items[index]?.allocated_fee !==
          p.allocated_fee)
    );
  });
  const deferredChargesChanged =
    snapshot?.deferred_reimbursement_estimates?.some((estimate) => {
      const options =
        b.parcels?.[estimate.parcel_index]?.deferred_cod
          ?.reimbursement_breakdown.options;
      return options?.some((option) => {
        const quoted =
          option.payment_method === 'cash'
            ? estimate.cash.total_due
            : estimate.digital?.total_due;
        // A method the quote never priced is not a method whose price changed.
        if (!quoted) return false;
        // The accepted cash option also carries the booking service fee when that fee is collected
        // at the counter. The estimate priced the reimbursement alone, so compare like with like
        // rather than reporting a change the store never made.
        return (
          cents(option.total_due) - cents(option.service_fee) !== cents(quoted)
        );
      });
    });
  return Boolean(
    before &&
    totals &&
    (before.grand_total !== totals.grand_total ||
      before.service_fee !== totals.service_fee ||
      before.cod_conversion_fee !== totals.cod_conversion_fee ||
      parcelChargesChanged ||
      deferredChargesChanged),
  );
}
function FinalPrices({ booking: b }: { booking: Booking }) {
  const totals = b.payment_breakdown?.totals;
  const before = b.submitted_pricing_snapshot?.totals;
  return (
    <SectionCard icon={Coins} tone="fee" title="Accepted charges">
      {before && totals && chargesChanged(b) && (
        <Notice>
          The charges changed after you booked. Check each parcel’s charges and
          any later COD repayment below. To pay now: you were quoted{' '}
          {peso(before.grand_total)}; the store accepted{' '}
          {peso(totals.grand_total ?? '0')}. You can still cancel before you
          pay.
        </Notice>
      )}
      <View className="gap-2">
        <Line label="Service fee" value={peso(b.service_fee)} />
        <Line
          label="COD conversion fees"
          value={
            totals?.cod_conversion_fee === null
              ? 'Unavailable for this older booking'
              : peso(totals?.cod_conversion_fee ?? '0')
          }
        />
      </View>
      {/* The amount that had to clear before the store would activate: the line the rest of
        the card adds up to, so it sits on its own surface rather than in the run. */}
      <View className="rounded-card bg-success-surface p-3">
        <Line
          label="Required before activation"
          value={
            totals?.grand_total === null
              ? 'See what you owe'
              : peso(totals?.grand_total ?? '0')
          }
        />
      </View>
      <DeferredLines booking={b} />
    </SectionCard>
  );
}
/** Where a Deferred COD's repayment stands, from the record's own status. Unknown says nothing. */
function repaymentNote(d: NonNullable<Parcel['deferred_cod']>) {
  switch (d.status) {
    case 'pending':
      return copy('Repaid in cash at the counter when you claim.');
    case 'paid_by_store':
    case 'defaulted':
      return d.reimbursement_due_at
        ? copy(
            'The store paid the courier. Repay it in cash when you claim, by {{time}}.',
            { time: philippineTime(d.reimbursement_due_at) },
          )
        : copy('The store paid the courier. Repay it in cash when you claim.');
    case 'cancelled':
      return copy('No longer owed.');
    default:
      return null;
  }
}
/**
 * Each Deferred COD parcel's principal and the repayment it carries. Repayment is cash at the
 * counter, so only the cash option is drawn.
 */
function DeferredLines({ booking: b }: { booking: Booking }) {
  return (
    <>
      {b.parcels
        ?.filter((p) => p.deferred_cod)
        .map((p) => (
          <View key={p.id} className="gap-2">
            <Line
              label={`Parcel ${p.position} · COD amount you pay later`}
              value={peso(p.cod_amount)}
            />
            {p.deferred_cod?.reimbursement_breakdown.options
              .filter((option) => option.payment_method === 'cash')
              .map((option) => (
                <View key={option.payment_method} className="gap-2">
                  <Line
                    label={`${methodName(option.payment_method)} later`}
                    value={peso(option.total_due)}
                  />
                  {cents(option.conversion_fee) > 0 && (
                    <Line
                      variant="compact"
                      label="Cash-conversion fee"
                      value={peso(option.conversion_fee)}
                    />
                  )}
                  {cents(option.premium_fee ?? '0') > 0 && (
                    <Line
                      variant="compact"
                      label="Deferred COD premium"
                      value={peso(option.premium_fee)}
                    />
                  )}
                  {/* Non-zero only when the booking settles at the counter, where this one cash
                    payment also carries the booking service fee. Without the line the total
                    above it is simply larger than the COD amount with no explanation. */}
                  {cents(option.service_fee ?? '0') > 0 && (
                    <Line
                      variant="compact"
                      label="Service fee"
                      value={peso(option.service_fee)}
                    />
                  )}
                </View>
              ))}
            {p.deferred_cod?.status === 'reimbursed' ? (
              <View className="flex-row flex-wrap items-center gap-3">
                <Stamp label={copy('Paid back')} tone="ok" small still />
                {p.deferred_cod.reimbursed_at ? (
                  <Text
                    translate={false}
                    className="text-caption text-ink-secondary"
                  >
                    {philippineTime(p.deferred_cod.reimbursed_at)}
                  </Text>
                ) : null}
              </View>
            ) : p.deferred_cod && repaymentNote(p.deferred_cod) ? (
              <Text className="text-caption text-ink-secondary">
                {repaymentNote(p.deferred_cod)}
              </Text>
            ) : null}
          </View>
        ))}
    </>
  );
}
// The last hour before the server's expiry, where the chip switches to a warning tone.
const URGENT_QR_WINDOW_MS = 3600000;
function BookingQr({
  id,
  booking,
  onBack,
}: {
  id: number;
  booking?: Booking;
  onBack: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const live = useLiveScreen();
  const online = useOnline();
  const { width } = useWindowDimensions();
  const query = useQuery({
    queryKey: ['booking-qr', id],
    queryFn: () => bookingApi.qr(id),
    enabled: live,
    networkMode: 'online',
    refetchInterval: live ? 5000 : false,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const size = Math.min(width - 88, 300);
  const credential = query.data?.booking_qr;
  const expiresAt = query.data?.expires_at;
  const left = expiresAt ? Date.parse(expiresAt) - now : 0;
  const expired = !!expiresAt && left <= 0;
  const valid = !!credential && !!expiresAt && !expired;
  // Tone follows the server's own expiry; text always carries the state so colour is never the only
  // signal.
  const chip = expired
    ? 'bg-danger-surface text-danger-foreground'
    : left <= URGENT_QR_WINDOW_MS
      ? 'bg-warning-surface text-ink-primary'
      : 'bg-success-surface text-success-foreground';
  return (
    <BookingPage title="Booking QR" subtitle={`Booking #${id}`} onBack={onBack}>
      {/* Compact rather than a full Notice panel: at screen-title size the old header wrapped and
          pushed Refresh QR below the fold. Same words, same position above the code. */}
      <Text className="text-ink-secondary type-body-shopper">
        {
          'Hold it up for the store owner. This QR asks for a booking; it does not release parcels.'
        }
      </Text>
      {/* The board's ticket: hung from its string, the store and type on top, the code, the
          validity pill and a perforation over the caption. */}
      <HungCard>
        <View className="flex-row flex-wrap items-center justify-center gap-2">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-card-title"
          >
            {booking?.store?.name ?? 'Assigned store'}
          </Text>
          <View className="flex-row items-center gap-1 rounded-pill bg-booking-mint px-2 py-[2px]">
            <PersonSimpleWalk
              size={theme.icon.small}
              color={theme.booking.color.walk}
            />
            <Text
              translate={false}
              className="font-jakarta-bold text-booking-walk type-metadata"
            >
              {copy('{{type}} · {{id}}', {
                type:
                  bookingTypes.find((t) => t.value === booking?.booking_type)
                    ?.label ?? 'Booking request',
                id,
              })}
            </Text>
          </View>
        </View>
        {query.isPending && !query.data ? (
          <View
            accessible
            accessibilityLabel="Loading your booking QR"
            className="items-center justify-center rounded-card bg-booking-muted"
            style={{ width: size, height: size }}
          >
            <Text className="text-ink-secondary type-caption">
              Loading your booking QR…
            </Text>
          </View>
        ) : null}
        {valid ? (
          <View
            accessible
            accessibilityLabel="Booking request QR code for the store owner to scan"
            className={online ? undefined : 'opacity-60'}
          >
            <QRCode value={credential} size={size} quietZone={16} />
          </View>
        ) : null}
        {expired && expiresAt ? <Stamp label="Expired" tone="bad" /> : null}
        {expiresAt ? (
          <View
            className={`min-h-8 flex-row items-center gap-2 rounded-pill px-3 ${online ? chip.split(' ')[0] : 'bg-booking-muted'}`}
          >
            {(() => {
              const Glyph = !online ? WifiSlash : expired ? X : Clock;
              return (
                <Glyph
                  size={theme.icon.small}
                  color={
                    !online
                      ? theme.color.text.secondary
                      : expired
                        ? theme.color.status.danger.ink
                        : left <= URGENT_QR_WINDOW_MS
                          ? theme.booking.color.scheduled
                          : theme.color.status.success.foreground
                  }
                />
              );
            })()}
            <Text
              accessibilityLiveRegion="polite"
              className={`font-jakarta-semibold text-metadata ${online ? chip.split(' ')[1] : 'text-ink-primary'}`}
            >
              {!online
                ? 'Offline, not refreshing'
                : expired
                  ? copy('Expired at {{time}}', {
                      time: manilaClock(expiresAt),
                    })
                  : left <= URGENT_QR_WINDOW_MS
                    ? copy('Valid for {{left}}', {
                        left: remainingTime(left),
                      })
                    : copy('Valid for {{left}}, until {{time}}', {
                        left: remainingTime(left),
                        time: manilaClock(expiresAt),
                      })}
            </Text>
          </View>
        ) : null}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="-mx-4 self-stretch border-t-2 border-dashed border-border"
        />
        <Text className="text-ink-secondary type-caption">
          Booking QR, not a parcel claim QR
        </Text>
      </HungCard>
      {expiresAt ? (
        <Line label="Expires" value={philippineTime(expiresAt)} />
      ) : null}
      {expired ? (
        <BoardNotice
          tone="danger"
          title="This QR expired"
          body="A Walk-In QR isn’t issued again. Go back to your booking to see where it stands."
        />
      ) : null}
      {!online ? (
        <OfflineStrip consequence="This is the last QR issued; reconnect before you show it." />
      ) : null}
      {query.error && (
        <Notice>
          This booking QR isn’t available, or it was already used. Go back to
          your booking and refresh.
        </Notice>
      )}
      {expired || query.error ? (
        <AppButton label="Back to booking" onPress={onBack} />
      ) : null}
      <AppButton
        label="Refresh QR"
        variant="sand"
        icon={ArrowsClockwise}
        loading={query.isFetching}
        onPress={() => void query.refetch()}
      />
    </BookingPage>
  );
}
