import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import type { SharedValue } from 'react-native-reanimated';
import QRCode from 'react-native-qrcode-svg';
import {
  ArrowsClockwise,
  Clock,
  CopySimple,
  HourglassMedium,
  PersonSimpleWalk,
  QrCode,
  XCircle,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { InlineNotice } from '@/components/ui/inline-notice';
import type { AuthStatus } from '@/features/auth/auth-types';
import { useBleed } from '@/features/auth/components/auth-sign';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { decide } from '@/stores/decision-store';
import { copyText } from './booking-native';
import { bookingApi, type Booking } from './booking-api';
import { SuccessMark } from './booking-celebration';
import {
  BookingSign,
  Corkboard,
  HungCard,
  manilaClock,
  StageLine,
  StageTag,
  stageTagText,
  useStageCollapse,
  type StageTagText,
} from './booking-line';
import { BoardNotice, bookingLabels } from './booking-setup';
import { bookingStages, type Stage } from './booking-tracker';
import {
  backOrReplace,
  BookingPage,
  useLiveScreen,
  useOnline,
} from './booking-ui';
import { CountdownPill, DeadlineClock } from './countdown-pill';
import { OfflineStrip, useNow } from './payment-ui';
import { philippineTime, remainingTime, storeAddress } from './draft';

// How long the copy confirmation stays before clearing itself. A copy *failure* is never dismissed
// on a timer; it waits for the next attempt.
const COPY_NOTICE_MS = 2000;

/** Before the booking has loaded: Booked done, Accepted being looked up. */
const LOADING_STAGES: Stage[] = [
  'Booked',
  'Accepted',
  'Paid',
  'Ready',
  'Done',
].map((label, i) => ({
  key: label.toLowerCase() as Stage['key'],
  label,
  title: label,
  description: '',
  state: i === 0 ? 'done' : i === 1 ? 'current' : 'upcoming',
  icon: Clock,
}));

/**
 * The top of every page after sending: the store's sign, then the line with the booking's stages
 * and the current stage's tag hanging below. It replaces the step subtitle and the pinned tracker.
 */
export function BookingHeader({
  id,
  booking,
  storeId,
  now,
  qrExpiresAt,
  collapsed,
  onBack,
}: {
  id: number;
  booking?: Booking;
  storeId?: number;
  now: number;
  qrExpiresAt?: string | null;
  collapsed?: SharedValue<number>;
  onBack: () => void;
}) {
  const tag: StageTagText = booking
    ? stageTagText(booking, now, qrExpiresAt)
    : {
        tone: 'wait',
        kicker: copy('Loading'),
        title: copy('Getting the details'),
      };
  const stages = booking ? bookingStages(booking).stages : LOADING_STAGES;
  // A running clock carries the turning badge, ringed by what is left of the window when the
  // window's start is a server field too (a correction window has none, so no arc).
  const window =
    booking?.status === 'pending'
      ? {
          end: booking.response_deadline_at,
          start: booking.created_at,
          id: undefined,
        }
      : booking?.status === 'payment_required'
        ? {
            end: booking.payment_correction_due_at ?? booking.payment_due_at,
            start: booking.payment_correction_due_at
              ? null
              : booking.accepted_at,
            id: 'payment-clock-animation',
          }
        : null;
  const span =
    window?.end && window.start
      ? Date.parse(window.end) - Date.parse(window.start)
      : 0;
  const badge =
    tag.clock && window?.end ? (
      <DeadlineClock
        icon={Clock}
        ringColor={theme.booking.color.scheduled}
        fraction={span > 0 ? (Date.parse(window.end) - now) / span : undefined}
        testID={window.id}
      />
    ) : undefined;
  const type = booking?.booking_type as keyof typeof bookingLabels | undefined;
  return (
    <View>
      <BookingSign
        variant={booking ? 'sign' : 'skeleton'}
        title={booking?.store?.name ?? copy('Your store')}
        sub={
          type && bookingLabels[type]
            ? copy('Booking #{{id}} · {{type}}', {
                id,
                type: bookingLabels[type],
              })
            : copy('Booking #{{id}}', { id })
        }
        onBack={onBack}
        storeId={storeId}
      />
      <StageLine stages={stages} tone={tag.tone} collapsed={collapsed}>
        <StageTag {...tag} badge={badge} />
      </StageLine>
    </View>
  );
}

/** "Updates by itself · checked 9:47 AM", with a Refresh for the impatient. */
export function AutoLine({
  checkedAt,
  refreshing,
  onRefresh,
}: {
  checkedAt: number;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <View className="flex-row items-center gap-2">
      <ArrowsClockwise
        size={theme.icon.small}
        color={theme.color.text.secondary}
      />
      <Text className="min-w-0 flex-1 text-ink-secondary type-caption">
        {checkedAt
          ? copy('Updates by itself · checked {{time}}', {
              time: manilaClock(new Date(checkedAt).toISOString()),
            })
          : copy('Updates by itself')}
      </Text>
      <AppButton
        label="Refresh"
        variant="ghost"
        size="compact"
        loading={refreshing}
        onPress={onRefresh}
      />
    </View>
  );
}

/** The store's address with Copy, and an inline line saying it worked. */
export function AddressCard({
  title,
  body,
  address,
}: {
  title: string;
  body: string;
  address: string;
}) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [copying, setCopying] = useState(false);
  const dismiss = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(dismiss.current), []);
  const copyAddress = useCallback(() => {
    setCopying(true);
    setStatus(null);
    clearTimeout(dismiss.current);
    void copyText(address, 'store address')
      .then(() => {
        setStatus({ tone: 'info', message: 'Copied.' });
        dismiss.current = setTimeout(() => setStatus(null), COPY_NOTICE_MS);
      })
      .catch((error: Error) =>
        setStatus({ tone: 'danger', message: error.message }),
      )
      .finally(() => setCopying(false));
  }, [address]);
  return (
    <BoardNotice tone="tint" title={title} body={`${body}\n${address}`}>
      <View className="gap-2">
        <AppButton
          label="Copy store address"
          variant="secondary"
          size="compact"
          icon={CopySimple}
          loading={copying}
          onPress={copyAddress}
        />
        {status ? <InlineNotice {...status} /> : null}
      </View>
    </BoardNotice>
  );
}

export function BookingSubmittedScreen({
  id,
  booking,
  error,
  refreshing = false,
  checkedAt = 0,
  cancelling = false,
  confetti = true,
  fresh = true,
  onRefresh,
  onOpenQr,
  onViewStatus,
  onCancel,
  children,
}: {
  id: number;
  // Absent until the detail request the wizard triggered resolves. The page renders its own
  // loading state rather than handing off to a second, plainer page.
  booking?: Booking;
  error?: string;
  refreshing?: boolean;
  /** When the booking was last read from the server (the query's `dataUpdatedAt`). */
  checkedAt?: number;
  cancelling?: boolean;
  /** False once the bunting has already dropped for this booking. */
  confetti?: boolean;
  /**
   * False when the shopper reopened a pending booking from the list rather than arriving from the
   * wizard (pending-status). The page is the same; its record and the way out change.
   */
  fresh?: boolean;
  /** Re-reads the booking: the line's Refresh, and pull-to-refresh on the page. */
  onRefresh?: () => Promise<unknown> | void;
  onOpenQr: () => void;
  onViewStatus: () => void;
  // The parent owns the cancel mutation: it holds the idempotency scope, the error Notice and the
  // <Recovery> block an uncertain cancel has to be resolvable from.
  onCancel?: () => void;
  /** The pending-status record (parcels and the estimate) under the actions. */
  children?: ReactNode;
}) {
  const live = useLiveScreen();
  const online = useOnline();
  const bleed = useBleed();
  const { collapsed, onScrollY } = useStageCollapse();
  const type = booking?.booking_type;
  const walkIn = type === 'walk_in';
  const onDemand = type === 'on_demand';
  const storeName = booking?.store?.name ?? copy('the store');
  const address = storeAddress(
    booking?.store?.address,
    booking?.store?.barangay,
    booking?.store?.city,
  );
  const title = !booking
    ? 'Request sent'
    : walkIn
      ? 'Your booking QR is ready'
      : copy('Sent to {{store}}', { store: storeName });
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(copy(title));
  }, [title]);

  // The walk-in credential is issued during creation. Other booking types have no booking QR, and
  // the endpoint answers 404 by design.
  const qr = useQuery({
    queryKey: ['booking-qr', id],
    queryFn: () => bookingApi.qr(id),
    enabled: walkIn && live,
    networkMode: 'online',
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const expiresAt = qr.data?.expires_at;
  // The server owns every deadline; the client only formats what is left of it.
  const deadlineAt = onDemand ? booking?.response_deadline_at : null;
  const now = useNow(!!deadlineAt || !!expiresAt);
  const remaining = deadlineAt ? Date.parse(deadlineAt) - now : 0;
  const qrLeft = expiresAt ? Date.parse(expiresAt) - now : 0;
  const parcels =
    booking?.parcel_summary?.total ?? booking?.parcels?.length ?? 1;

  // Only ever an action the server authorised. The client never offers a cancel it was not given.
  const cancellable =
    !!onCancel && !!booking?.allowed_actions?.some((a) => a === 'cancel');
  const confirmCancel = () =>
    decide({
      title: 'Cancel this request?',
      message: copy(
        'The store won’t see it anymore. Nothing has been charged. You can book {{store}} again any time.',
        { store: storeName },
      ),
      record: copy(
        parcels === 1
          ? 'Booking #{{id}} · {{n}} parcel'
          : 'Booking #{{id}} · {{n}} parcels',
        {
          id,
          n: parcels,
        },
      ),
      icon: XCircle,
      confirmLabel: 'Cancel request',
      cancelLabel: 'Keep request',
      onConfirm: () => onCancel?.(),
    });
  const sub = !booking
    ? 'The store has your request. Getting its details…'
    : onDemand && deadlineAt && remaining <= 0
      ? 'The store didn’t answer in time. Nothing was charged; this request closes shortly.'
      : onDemand
        ? 'The store answers within its window. You pay only if it accepts.'
        : 'The store decides whether to accept it. You pay only if it does.';
  return (
    <BookingPage
      title={title}
      busy={cancelling}
      signTone={booking ? 'sign' : 'skeleton'}
      onBack={() => backOrReplace('/shopper/bookings')}
      onScroll={(event) => onScrollY(event.nativeEvent.contentOffset.y)}
      onRefresh={onRefresh ? async () => onRefresh() : undefined}
      sign={
        <BookingHeader
          id={id}
          booking={booking}
          storeId={booking?.store_id}
          now={now}
          qrExpiresAt={expiresAt}
          collapsed={collapsed}
          onBack={() => backOrReplace('/shopper/bookings')}
        />
      }
    >
      <View testID="booking-submitted" className="gap-5">
        {online ? null : (
          <OfflineStrip
            updatedAt={checkedAt || undefined}
            consequence="Reconnect to see whether the store has answered."
          />
        )}
        {walkIn ? (
          <>
            {/* The banderitas hang across the top of the page, behind the title, once per booking. */}
            <View className="items-center gap-2 pt-12">
              {confetti ? (
                <View className={`absolute inset-x-0 top-0 ${bleed}`}>
                  <Bunting compact />
                </View>
              ) : null}
              <Text
                accessibilityRole="header"
                className="text-center font-jakarta-bold text-ink-primary type-screen-title"
              >
                {title}
              </Text>
              <Text className="text-center text-ink-secondary type-body-shopper">
                {
                  'Show it to the store owner at the counter. They scan it to accept your booking.'
                }
              </Text>
            </View>
            <HungCard>
              <View className="flex-row flex-wrap items-center justify-center gap-2">
                <Text
                  translate={false}
                  className="font-jakarta-extrabold text-ink-primary type-card-title"
                >
                  {storeName}
                </Text>
                <View className="flex-row items-center gap-1 rounded-pill bg-booking-mint px-2 py-[2px]">
                  <PersonSimpleWalk
                    size={theme.icon.small}
                    color={theme.booking.color.walk}
                  />
                  <Text className="font-jakarta-bold text-booking-walk type-metadata">
                    Walk-In
                  </Text>
                </View>
              </View>
              {qr.data?.booking_qr && qrLeft > 0 ? (
                <View
                  accessible
                  accessibilityLabel="Booking request QR code for the store owner to scan"
                  className="rounded-control bg-surface p-2"
                >
                  <QRCode
                    value={qr.data.booking_qr}
                    size={theme.layout.successMarkSize}
                    quietZone={8}
                  />
                </View>
              ) : (
                <View
                  className="items-center justify-center rounded-control bg-booking-muted"
                  style={{
                    width: theme.layout.successMarkSize,
                    height: theme.layout.successMarkSize,
                  }}
                >
                  <QrCode
                    size={theme.icon.large}
                    color={theme.color.text.secondary}
                  />
                  <Text className="text-ink-secondary type-caption">
                    {qr.isPending ? 'Loading your QR…' : 'Open it to refresh'}
                  </Text>
                </View>
              )}
              {expiresAt ? (
                <View
                  className={`min-h-8 flex-row items-center gap-2 rounded-pill px-3 ${qrLeft > 0 ? 'bg-success-surface' : 'bg-danger-surface'}`}
                >
                  <Clock
                    size={theme.icon.small}
                    color={
                      qrLeft > 0
                        ? theme.color.status.success.foreground
                        : theme.color.status.danger.ink
                    }
                  />
                  <Text
                    accessibilityLiveRegion="polite"
                    className={`font-jakarta-bold type-label ${qrLeft > 0 ? 'text-success-foreground' : 'text-danger-ink'}`}
                  >
                    {qrLeft > 0
                      ? copy('Valid for {{left}}', {
                          left: remainingTime(qrLeft),
                        })
                      : copy('Expired at {{time}}', {
                          time: manilaClock(expiresAt),
                        })}
                  </Text>
                </View>
              ) : null}
              {/* The ticket's perforation, decorative. */}
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className="-mx-4 self-stretch border-t-2 border-dashed border-border"
              />
              <Text className="text-ink-secondary type-caption">
                Booking QR, not a parcel claim QR
              </Text>
              <AppButton
                label="Open full-size QR"
                variant="secondary"
                size="compact"
                icon={QrCode}
                onPress={onOpenQr}
              />
            </HungCard>
            {address ? (
              <AddressCard
                title="Find the store"
                body="Your booking starts at the counter."
                address={address}
              />
            ) : null}
          </>
        ) : (
          <>
            <View className="items-center gap-2">
              {deadlineAt ? null : <SuccessMark kind="waiting" />}
              <Text
                accessibilityRole="header"
                className="text-center font-jakarta-bold text-ink-primary type-screen-title"
              >
                {title}
              </Text>
              <Text className="text-center text-ink-secondary type-body-shopper">
                {sub}
              </Text>
            </View>
            {/* On-Demand's response window, straight from `response_deadline_at`. A window that
                runs out on screen stops counting; it is not a decline, and the store can no longer
                accept, so the page waits for the server to close it. */}
            {deadlineAt ? (
              <CountdownPill
                tone={
                  remaining > 0
                    ? {
                        surface: 'bg-warning-surface',
                        text: 'text-warning-foreground',
                        icon: Clock,
                        label: copy('{{left}} left', {
                          left: remainingTime(remaining),
                        }),
                      }
                    : {
                        surface: 'bg-booking-muted',
                        text: 'text-ink-primary',
                        icon: HourglassMedium,
                        label: copy('Window ended {{time}}', {
                          time: manilaClock(deadlineAt),
                        }),
                      }
                }
                deadlineAt={deadlineAt}
                remaining={remaining}
                startedAt={booking?.created_at}
                footnote="Response window ends"
                running={remaining > 0}
                accessibilityLabel={
                  remaining > 0
                    ? copy(
                        '{{left}} left for the store to answer. Window ends {{at}}.',
                        {
                          left: remainingTime(remaining),
                          at: philippineTime(deadlineAt),
                        },
                      )
                    : copy(
                        'The store didn’t answer in time. Window ended {{at}}. This request closes shortly.',
                        { at: philippineTime(deadlineAt) },
                      )
                }
              />
            ) : null}
            {booking ? (
              <Corkboard
                count={parcels}
                caption="Pinned at the store, not accepted yet"
              />
            ) : null}
            {onDemand && address ? (
              <AddressCard
                title="Tell your courier where to deliver"
                body="Contact your courier yourself. AbotSari does not redirect parcels."
                address={address}
              />
            ) : null}
          </>
        )}

        {booking ? null : error ? (
          <InlineNotice tone="danger" message={error} />
        ) : null}
        <AutoLine
          checkedAt={checkedAt}
          refreshing={refreshing}
          onRefresh={() => onRefresh?.()}
        />
        {/* The actions end the page, as on the board: View booking leads a fresh request, Choose
            another store is a walk-in's quiet way out, and Cancel is a red outlined button set
            apart below them. A reopened request carries Cancel only; the sign's back arrow returns
            to Bookings. */}
        <View className="items-center gap-2 pt-1">
          {booking && fresh && !walkIn ? (
            <AppButton label="View booking" arrow onPress={onViewStatus} />
          ) : null}
          {(!booking || walkIn) && fresh ? (
            <View className="items-center">
              <AppButton
                label="Choose another store"
                variant="ghost"
                size="compact"
                onPress={() => router.replace('/shopper/home')}
              />
              <Text className="text-center text-ink-secondary type-caption">
                This request stays open.
              </Text>
            </View>
          ) : null}
        </View>
        {cancellable ? (
          <View className="pt-4">
            <AppButton
              label="Cancel request"
              variant="secondary"
              tone="danger"
              icon={XCircle}
              loading={cancelling}
              onPress={confirmCancel}
            />
          </View>
        ) : null}
        {children}
      </View>
    </BookingPage>
  );
}
