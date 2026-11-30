import { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'react-native-qrcode-svg';
import {
  ArrowsClockwise,
  ArrowRight,
  Check,
  Money,
  Package,
  QrCode,
  X,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import {
  BookingPage,
  DecorIcon,
  Line,
  Notice,
  useLiveScreen,
  useOnline,
} from './booking-ui';
import { bookingApi, type Booking } from './booking-api';
import { BookingSign, manilaClock, Stamp, TapedSlip } from './booking-line';
import { BoardNotice } from './booking-setup';
import { counterDue, peso, philippineTime, remainingTime } from './draft';

/**
 * A claim credential lives ten minutes (`config/booking.php: claim_ttl_minutes`), not the booking
 * QR's twenty-four hours, so it gets its own urgency window. Copying the booking QR's one hour
 * would have painted every claim code as urgent from the moment it was issued.
 */
const URGENT_CLAIM_WINDOW_MS = 120000;

/**
 * OS-16 / OS-17. The shopper presents a server-issued claim credential; the store owner scans it
 * and the server releases the parcel.
 *
 * One component serves both entry points. "Claim parcel 2" passes a queue of one and "Claim all
 * parcels" passes a queue of several, because the backend has no booking-wide credential to
 * present: `ClaimCredential` belongs to a single parcel, and `CompleteClaimVerification` weighs
 * release eligibility per parcel, so parcels in one booking can legitimately differ. Walking them
 * is therefore the honest shape for "claim all" — every code on screen is a real one.
 *
 * The queue advances on the server's word alone. `booking` is the polled record from the status
 * screen; a parcel leaves `remaining` when the server reports it `claimed`, never when a scan
 * looked like it worked and never on a timeout.
 */
export function ClaimQrScreen({
  id,
  booking,
  queue,
  refreshing,
  onRefresh,
  onBack,
}: {
  id: number;
  booking?: Booking;
  queue: number[];
  refreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
}) {
  const live = useLiveScreen();
  const online = useOnline();
  const client = useQueryClient();
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(() => Date.now());
  // Parcels the shopper chose to come back to. They stay in the queue; they just go to the back
  // of it, because skipping one is not a decision about whether it can still be claimed.
  const [skipped, setSkipped] = useState<number[]>([]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const parcels = booking?.parcels ?? [];
  const queued = queue
    .map((parcelId) => parcels.find((p) => p.id === parcelId))
    .filter((p): p is NonNullable<typeof p> => !!p);
  // Still to release, per the server. A parcel drops out of here the moment the booking record
  // comes back with it claimed, and that is the only thing that moves the queue on.
  const remaining = queued
    .filter((p) => p.status === 'received')
    .sort(
      (a, b) => Number(skipped.includes(a.id)) - Number(skipped.includes(b.id)),
    );
  const current = remaining[0];
  // Counted from the server's own status, not from "it left the queue". A parcel whose
  // reservation expired also stops being claimable, and calling that a release would invent a
  // custody outcome that never happened.
  const released = queued.filter((p) => p.status === 'claimed');
  const unclaimable = queued.filter(
    (p) => p.status !== 'claimed' && p.status !== 'received',
  );
  const many = queued.length > 1;

  const query = useQuery({
    queryKey: ['claim-qr', id, current?.id],
    queryFn: () => bookingApi.claimQr(id, current!.id),
    enabled: !!current && live,
    networkMode: 'online',
    // A claim credential is never cached: it is single-use and short-lived, and a stale one on
    // screen is a code the owner cannot redeem.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const regenerate = useMutation({
    // Never auto-retried, and the control is disabled while it runs: an unknown result here must
    // not quietly mint a second credential. The key is per press for the same reason.
    mutationFn: (key: string) =>
      bookingApi.regenerateClaimQr(id, current!.id, key),
    onSuccess: (data) =>
      client.setQueryData(['claim-qr', id, current?.id], data),
  });

  const size = Math.min(width - 88, 300);
  const credential = query.data?.qr_payload;
  const expiresAt = query.data?.expires_at;
  const left = expiresAt ? Date.parse(expiresAt) - now : 0;
  const expired = !!expiresAt && left <= 0;
  const valid = !!credential && !!expiresAt && !expired;
  // Tone follows the server's own expiry; the text always carries the state, so colour is never
  // the only signal.
  const chip = expired
    ? 'bg-danger-surface text-danger-foreground'
    : left <= URGENT_CLAIM_WINDOW_MS
      ? 'bg-warning-surface text-ink-primary'
      : 'bg-success-surface text-success-foreground';

  const title = many ? 'Claim your parcels' : 'Claim your parcel';
  // Cash owed at the counter before this parcel leaves: its fronted COD's server total (which
  // carries the booking fee while owed), or the fee alone.
  const due = booking ? counterDue(booking) : null;
  const cashNow = current
    ? (due?.lines.find((l) => l.parcel.id === current.id)?.total ??
      due?.fee ??
      null)
    : null;

  if (!booking)
    return (
      <BookingPage title={title} subtitle={`Booking ${id}`} onBack={onBack}>
        <Notice>
          Loading this booking. Your claim QR shows up once it loads.
        </Notice>
        <AppButton
          label="Refresh booking status"
          variant="tonal"
          icon={ArrowsClockwise}
          loading={refreshing}
          onPress={onRefresh}
        />
      </BookingPage>
    );

  // Nothing left to present. Which is not the same as everything having gone well: the success
  // panel is drawn only for parcels the server actually reports `claimed`, and anything that
  // left the queue another way is named separately rather than folded into the good news.
  if (!current && released.length)
    return (
      <BookingPage
        title={title}
        onBack={onBack}
        sign={
          <BookingSign
            title={booking.store?.name ?? copy('Your store')}
            sub={copy('{{title}} · Booking {{id}}', { title, id })}
            onBack={onBack}
            storeId={booking.store_id}
          />
        }
        footer={<AppButton label="Back to booking status" onPress={onBack} />}
      >
        {/* The release slip: one row per parcel the server reports claimed, with its own
            claimed_at, stamped once. A parcel that left the queue any other way is named with an
            x, never folded into the good news. */}
        <TapedSlip>
          <View className="flex-row items-start justify-between gap-3">
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              className="min-w-0 shrink font-jakarta-bold text-section-title text-ink-primary"
            >
              {released.length > 1
                ? copy('{{n}} parcels released', { n: released.length })
                : 'Parcel released'}
            </Text>
            <Stamp label="Released" tone="ok" />
          </View>
          <View>
            {[...released, ...unclaimable].map((p, i) => {
              const ok = p.status === 'claimed';
              const caption = ok
                ? p.tracking_number
                : copy('Can no longer be claimed');
              // The mark, the name and the time share one line; the caption sits under the name.
              // An always-drawn empty caption used to drop the mark below the name.
              return (
                <View
                  key={p.id}
                  className={`gap-1 py-2 ${i ? 'border-t border-border' : ''}`}
                >
                  <View className="flex-row items-center gap-3">
                    <View
                      className={`h-8 w-8 items-center justify-center rounded-pill ${ok ? 'bg-success-surface' : 'bg-disabled-surface'}`}
                    >
                      <DecorIcon
                        icon={ok ? Check : X}
                        size={theme.icon.small}
                        color={
                          ok
                            ? theme.color.status.success.foreground
                            : theme.color.text.secondary
                        }
                      />
                    </View>
                    <Text className="min-w-0 flex-1 font-jakarta-bold text-ink-primary type-label">
                      {p.courier_name
                        ? copy('Parcel {{position}} · {{courier}}', {
                            position: p.position,
                            courier: p.courier_name,
                          })
                        : copy('Parcel {{position}}', { position: p.position })}
                    </Text>
                    {ok && p.claimed_at ? (
                      <Text
                        className="font-jakarta-bold text-ink-primary type-label"
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {manilaClock(p.claimed_at)}
                      </Text>
                    ) : null}
                  </View>
                  {caption ? (
                    <Text
                      translate={false}
                      className="pl-11 text-ink-secondary type-caption"
                    >
                      {caption}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
          <Text className="text-ink-secondary type-caption">
            Recorded by the store owner
          </Text>
        </TapedSlip>
        <View className="gap-2 pt-2">
          <Text className="font-jakarta-bold text-ink-primary type-screen-title">
            {booking.status === 'completed'
              ? 'All done!'
              : released.length > 1
                ? 'Your parcels are released'
                : 'Your parcel is released'}
          </Text>
          <Text className="text-ink-secondary type-body-shopper">
            The store owner recorded the release. Your booking status has the
            full record.
          </Text>
        </View>
        {unclaimable.length ? (
          <Notice>
            {copy(
              '{{count}} of these parcels can no longer be claimed. Your booking status says what happened to each one.',
              { count: unclaimable.length },
            )}
          </Notice>
        ) : null}
      </BookingPage>
    );

  // Nothing released and nothing left to present: only the parcels that left the queue another way.
  if (!current)
    return (
      <BookingPage title={title} subtitle={`Booking ${id}`} onBack={onBack}>
        {unclaimable.length ? (
          <Notice>
            {copy(
              '{{count}} of these parcels can no longer be claimed. Your booking status says what happened to each one.',
              { count: unclaimable.length },
            )}
          </Notice>
        ) : null}
        <AppButton label="Back to booking status" onPress={onBack} />
      </BookingPage>
    );

  return (
    <BookingPage
      title={title}
      subtitle={
        many
          ? copy('Parcel {{position}} · Booking {{id}}', {
              position: current.position,
              id,
            })
          : `Booking ${id}`
      }
      onBack={onBack}
    >
      <View className="rounded-card bg-booking-mint px-3 py-2">
        <Text className="text-ink-secondary type-caption">
          Show this to the store owner holding your parcel. They scan it to
          release it to you.
        </Text>
      </View>
      {cashNow ? (
        <BoardNotice
          tone="warn"
          icon={Money}
          title={copy('Hand {{amount}} in cash to the store', {
            amount: peso(cashNow),
          })}
          body={copy(
            'They record it when they scan this QR, then release parcel {{position}}.',
            { position: current.position },
          )}
        />
      ) : null}

      <View className="overflow-hidden rounded-panel bg-surface">
        <View className="flex-row items-center gap-3 bg-action-shopper p-4">
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Package
              size={theme.icon.standard}
              color={theme.color.text.onAction}
            />
          </View>
          <Text className="min-w-0 flex-1 font-jakarta-bold text-body-shopper text-ink-action">
            {copy('Parcel {{position}}', { position: current.position })}
          </Text>
          {many && (
            <View className="rounded-pill bg-surface px-3 py-1">
              <Text
                accessibilityLiveRegion="polite"
                className="font-jakarta-semibold text-metadata text-action-shopper"
              >
                {copy('{{done}} of {{total}} done', {
                  done: released.length,
                  total: queued.length,
                })}
              </Text>
            </View>
          )}
        </View>
        {/* Boarding-pass notch, as the booking QR card has. Decorative only. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="h-6 flex-row items-center"
        >
          <View className="-ml-3 h-6 w-6 rounded-pill bg-canvas" />
          <View className="flex-1 border-t border-border" />
          <View className="-mr-3 h-6 w-6 rounded-pill bg-canvas" />
        </View>
        <View className="items-center gap-4 px-5 pb-5">
          {query.isPending && !query.data ? (
            <View
              accessible
              accessibilityLabel="Loading your claim QR"
              className="items-center justify-center rounded-card bg-booking-muted"
              style={{ width: size, height: size }}
            >
              <Text className="text-ink-secondary type-caption">
                Loading your claim QR…
              </Text>
            </View>
          ) : null}
          {valid ? (
            <View
              accessible
              accessibilityLabel={copy(
                'Claim QR for parcel {{position}}, for the store owner to scan',
                { position: current.position },
              )}
              className={online ? undefined : 'opacity-60'}
            >
              <QRCode value={credential} size={size} quietZone={16} />
            </View>
          ) : null}
          {expiresAt ? (
            <View className={`rounded-pill px-3 py-1 ${chip.split(' ')[0]}`}>
              <Text
                accessibilityLiveRegion="polite"
                className={`font-jakarta-semibold text-metadata ${chip.split(' ')[1]}`}
              >
                {expired
                  ? 'Expired'
                  : copy('Valid for {{left}}', { left: remainingTime(left) })}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {expiresAt ? (
        <Line label="Expires" value={philippineTime(expiresAt)} />
      ) : null}

      {expired ? (
        <Notice>
          This claim QR has expired. Tap Replace this QR for a new code, or
          refresh the booking status to check whether the parcel was already
          released.
        </Notice>
      ) : null}
      {!online ? (
        <Notice>
          You’re offline. This is the last code you got, and it isn’t updating.
          Reconnect before you show it.
        </Notice>
      ) : null}
      {query.error ? <Notice>{query.error.message}</Notice> : null}
      {regenerate.error ? <Notice>{regenerate.error.message}</Notice> : null}

      {/* Fetching the credential again is the cheap recovery and the one a dropped connection
        needs. It is not the same action as replacing it, which is why they are no longer one
        button: the server issues five replacements an hour, and spending one on a network blip
        is how a shopper arrives at the counter rate limited. */}
      <AppButton
        label="Refresh QR"
        variant="secondary"
        icon={ArrowsClockwise}
        loading={query.isFetching}
        disabled={regenerate.isPending}
        onPress={() => void query.refetch()}
      />
      {/* Only where refetching cannot help: an expired credential is answered with the same 409
        however many times it is asked for, and a new one is the only way forward. */}
      {expired || query.error ? (
        <AppButton
          label="Replace this QR"
          variant="secondary"
          icon={QrCode}
          accessibilityHint="Issues a new code. The one on screen stops working, and the store allows five replacements an hour."
          loading={regenerate.isPending}
          disabled={regenerate.isPending}
          onPress={() =>
            regenerate.mutate(
              `claim.regenerate:${id}:${current.id}:${Date.now()}`,
            )
          }
        />
      ) : null}
      {/* The server decides when a parcel is claimed; this is how the shopper asks it. */}
      <AppButton
        label="Refresh booking status"
        variant="tonal"
        icon={ArrowsClockwise}
        loading={refreshing}
        onPress={onRefresh}
      />
      {remaining.length > 1 ? (
        <AppButton
          label="Skip to next parcel"
          variant="ghost"
          icon={ArrowRight}
          accessibilityHint="Shows the claim QR for the next parcel. This one stays unclaimed."
          onPress={() => setSkipped((ids) => [...ids, current.id])}
        />
      ) : null}
      <AppButton
        label="Back to booking status"
        variant="ghost"
        onPress={onBack}
      />
    </BookingPage>
  );
}
