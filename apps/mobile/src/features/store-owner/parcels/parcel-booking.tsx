import type { UseQueryResult } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  CalendarCheck,
  Check,
  Coins,
  HandCoins,
  Money,
  Package,
  QrCode,
  SealCheck,
  Storefront,
  Wallet,
  type IconProps,
} from 'phosphor-react-native';
import type { ComponentType } from 'react';
import { Image, View } from 'react-native';
import { Text } from '@/components/ui/app-text';
import { Hidden } from '@/features/booking/booking-line';
import { cents, peso } from '@/features/booking/draft';
import { copy } from '@/i18n/copy';
import { privateImage, useAuthToken } from '@/lib/private-image';
import { theme } from '@/theme/tokens';
import { backTo, OwnerOnly } from '../application-ui';
import { Heading } from '../booking-flow/booking-screen';
import { settlesAtClaim } from '../booking-flow/flow-state';
import { bookingPath, Callout, FlowPage } from '../booking-flow/flow-ui';
import { parcelTurn } from '../booking-flow/turns';
import { Resibo } from '../earnings/earnings-ui';
import {
  CornerStamp,
  FeeLine,
  ResiboGroup,
  ResiboTotal,
  ShelfStrip,
  type Turn,
} from '../journey/journey-kit';
import { ParcelContainer } from '../journey/parcel-kit';
import { openScanner } from '../scan/scan-hub-screen';
import { useOwnerBooking, type OwnerBooking } from '../scan/scan-api';
import { Actions, CentredResult, parcelsOf } from '../scan/scan-ui';
import { BookingBand, BookingNote } from './parcel-ui';
import {
  courierPaidTotal,
  parcelCountLabel,
  pickupPath,
  receiptPhotoPath,
  recordDays,
  recordOf,
  timeOfDay,
  type RecordEvent,
} from './parcels';

type Query = UseQueryResult<OwnerBooking, Error>;
const toParcels = backTo('/store-owner/parcels');
export const useBookingParam = () =>
  Number(useLocalSearchParams<{ booking: string }>().booking);

/** `/store-owner/parcels/{booking}`: the parcels of one booking, or its record once it completed. */
export function ParcelBookingScreen() {
  const id = useBookingParam();
  return (
    <OwnerOnly>
      <ParcelBooking query={useOwnerBooking(id)} />
    </OwnerOnly>
  );
}

const pendingOf = (b: OwnerBooking) =>
  parcelsOf(b).filter((p) => p.status === 'pending');
const heldOf = (b: OwnerBooking) =>
  parcelsOf(b).filter((p) => p.status === 'received');

/** The parcel pages' turn: from parcel statuses, or a pause for a booking with nothing to track. */
export const turnOf = (b: OwnerBooking): Turn =>
  b.status === 'active' || b.status === 'completed'
    ? parcelTurn(b)
    : { tone: 'neutral', title: 'Not active yet' };

function ParcelBooking({ query }: { query: Query }) {
  const b = query.data;
  const title = !b
    ? 'Booking parcels'
    : b.status === 'completed'
      ? 'Completed booking'
      : pendingOf(b).length > 0
        ? 'Incoming parcels'
        : 'Ready for pickup';
  return (
    <FlowPage
      title={title}
      onBack={toParcels}
      query={query}
      needs="Receiving and releasing"
      journey={(b) => ({ booking: b, turn: turnOf(b) })}
      footer={(b, online) =>
        b.status === 'completed' ? (
          <Actions
            primary={{
              label: 'View earnings record',
              icon: Coins,
              onPress: () =>
                router.push({
                  pathname: '/store-owner/earnings/records/[id]',
                  params: { id: String(b.id) },
                }),
            }}
            secondary={{ label: 'Back to history', onPress: toParcels }}
          />
        ) : b.status === 'active' ? (
          <BookingActions booking={b} online={online} />
        ) : undefined
      }
    >
      {(b, online) =>
        b.status === 'completed' ? (
          <HistoryDetail booking={b} />
        ) : b.status === 'active' ? (
          <Detail booking={b} online={online} updatedAt={query.dataUpdatedAt} />
        ) : (
          <CentredResult
            disc="waiting"
            title="This booking has no parcels at your store"
            body="Its parcels are tracked here once the booking is active. Open the booking to see where it stands."
          >
            <Actions
              primary={{
                label: 'Open booking',
                onPress: () => router.replace(bookingPath(b.id)),
              }}
            />
          </CentredResult>
        )
      }
    </FlowPage>
  );
}

/** Scan once something is on the shelf; a mixed booking warns first. Receiving lives on each box. */
function BookingActions({
  booking: b,
  online,
}: {
  booking: OwnerBooking;
  online: boolean;
}) {
  if (heldOf(b).length === 0) return null;
  return (
    <Actions
      primary={{
        label: 'Scan a parcel pickup QR',
        icon: QrCode,
        disabled: !online,
        onPress: () =>
          pendingOf(b).length > 0
            ? router.push(pickupPath(b.id))
            : openScanner('claim'),
      }}
    />
  );
}

function Detail({
  booking: b,
  online,
  updatedAt,
}: {
  booking: OwnerBooking;
  online: boolean;
  updatedAt: number;
}) {
  return (
    <>
      <ShelfStrip booking={b} />
      <BookingBand booking={b} online={online} updatedAt={updatedAt} />
      <BookingNote booking={b} pinned />
      {parcelsOf(b).map((p) => (
        <ParcelContainer key={p.id} booking={b} parcel={p} foot />
      ))}
      {settlesAtClaim(b) && (
        <Callout
          tone="info"
          icon={Wallet}
          title="The fee is collected at pickup"
          body="Nothing was paid before activation. When a parcel’s pickup QR is scanned, you record the cash fee and any COD repayment before handing it over."
        />
      )}
      {heldOf(b).length > 0 && (
        <Callout
          tone="info"
          icon={QrCode}
          title="Each parcel has its own pickup QR"
          body="A received parcel can be claimed even while the others are on the way."
        />
      )}
    </>
  );
}

// --- bulk-release-blocked: a heads-up before scanning a booking that still has parcels to come ---

export function PickupScreen() {
  const id = useBookingParam();
  return (
    <OwnerOnly>
      <Pickup query={useOwnerBooking(id)} />
    </OwnerOnly>
  );
}

function Pickup({ query }: { query: Query }) {
  return (
    <FlowPage
      title="Before you scan"
      onBack={backTo(`/store-owner/parcels/${query.data?.id ?? ''}`)}
      query={query}
      needs="Releasing"
      journey={(b) => ({ booking: b, turn: turnOf(b) })}
      footer={(_, online) => (
        <Actions
          primary={{
            label: 'Scan a parcel pickup QR',
            icon: QrCode,
            disabled: !online,
            onPress: () => openScanner('claim'),
          }}
          secondary={{ label: 'Back to booking', onPress: router.back }}
        />
      )}
    >
      {(b) => {
        const pending = pendingOf(b);
        const held = heldOf(b);
        // Nothing left to warn about: the booking is no longer mixed, so scan straight away.
        if (pending.length === 0 || held.length === 0)
          return (
            <Redirect
              href={{
                pathname: '/store-owner/scan/camera',
                params: { mode: 'claim' },
              }}
            />
          );
        const name = b.shopper?.first_name ?? 'The shopper';
        return (
          <>
            <ShelfStrip booking={b} />
            <Heading
              title={
                held.length === 1
                  ? 'Hand over the 1 on your shelf'
                  : copy('Hand over the {{count}} on your shelf', {
                      count: held.length,
                    })
              }
              body={copy(
                '{{waiting}} still on the way. Each parcel is released with its own QR, so {{name}} can claim {{held}} now.',
                {
                  waiting:
                    pending.length === 1
                      ? copy('Parcel {{n}} is', { n: pending[0]!.position })
                      : copy('{{count}} parcels are', {
                          count: pending.length,
                        }),
                  name,
                  held:
                    held.length === 1
                      ? copy('parcel {{n}}', { n: held[0]!.position })
                      : copy('parcels {{list}}', {
                          list: held.map((p) => p.position).join(' and '),
                        }),
                },
              )}
            />
            {pending.map((p) => (
              <ParcelContainer key={p.id} booking={b} parcel={p} />
            ))}
          </>
        );
      }}
    </FlowPage>
  );
}

// --- history-detail: the booking's record on a long resibo, from its own timestamps ---

const EVENT_ICONS: Record<RecordEvent['kind'], ComponentType<IconProps>> = {
  accepted: Storefront,
  activated: Wallet,
  courierPaid: HandCoins,
  received: Package,
  repaid: Money,
  claimed: QrCode,
  completed: SealCheck,
};

function eventText(e: RecordEvent, b: OwnerBooking) {
  const n = e.parcel?.position ?? 0;
  switch (e.kind) {
    case 'accepted':
      return { title: 'Booking accepted' };
    case 'activated':
      return {
        title: settlesAtClaim(b) ? 'Booking activated' : 'Payment confirmed',
      };
    case 'courierPaid':
      return {
        title: 'Courier paid',
        detail: copy('{{amount}} to the {{courier}} courier, parcel {{n}}', {
          amount: peso(e.parcel?.courier_settlement?.actual_cod_amount ?? '0'),
          courier: e.parcel?.courier_name || 'parcel’s',
          n,
        }),
      };
    case 'received':
      return {
        title: copy('Parcel {{n}} received', { n }),
        detail: 'Receipt photo saved',
      };
    case 'repaid':
      return {
        title: copy('Parcel {{n}}, COD repaid', { n }),
        detail: copy('{{amount}} in cash at pickup', {
          amount: peso(
            e.parcel?.deferred_cod?.reimbursement_breakdown.allocated_amount ??
              '0',
          ),
        }),
      };
    case 'claimed':
      return {
        title: copy('Parcel {{n}}, QR verified', { n }),
        detail: 'Handed over to the shopper',
      };
    case 'completed':
      return { title: 'Booking completed' };
  }
}

function HistoryDetail({ booking: b }: { booking: OwnerBooking }) {
  const token = useAuthToken();
  const days = recordDays(recordOf(b));
  const passed = courierPaidTotal(b);
  const name = b.shopper
    ? `${b.shopper.first_name} ${b.shopper.last_initial}.`
    : 'Shopper';
  return (
    <>
      <Resibo
        title="Booking record"
        sub={copy('#{{id}} · {{name}} · {{count}}', {
          id: b.id,
          name,
          count: parcelCountLabel(parcelsOf(b)),
        })}
      >
        {days.map(({ day, events }, d) => (
          <ResiboGroup
            key={day}
            label={day}
            icon={CalendarCheck}
            first={d === 0}
          >
            <View>
              {events.map((e, i) => {
                const last = d === days.length - 1 && i === events.length - 1;
                const final = e.kind === 'completed';
                const { title, detail } = eventText(e, b);
                const photo =
                  e.kind === 'received' &&
                  e.parcel?.receipt_photo_available &&
                  token
                    ? privateImage(
                        receiptPhotoPath(b.id, e.parcel.id),
                        token,
                        'default',
                      )
                    : null;
                const Icon = final ? Check : EVENT_ICONS[e.kind];
                return (
                  <View
                    key={`${e.kind}-${e.parcel?.id ?? ''}-${e.at}`}
                    className="flex-row gap-3"
                  >
                    <Hidden className="items-center">
                      <View
                        className={`h-8 w-8 items-center justify-center rounded-pill ${final ? 'bg-success-foreground' : 'bg-ink-primary'}`}
                      >
                        <Icon
                          size={theme.icon.small}
                          color={theme.color.text.onAction}
                          weight={final ? 'bold' : 'regular'}
                        />
                      </View>
                      {i < events.length - 1 && !last ? (
                        <View className="flex-1 border-l-2 border-ink-primary" />
                      ) : null}
                    </Hidden>
                    <View
                      className={`min-w-0 flex-1 flex-row items-start gap-3 ${i < events.length - 1 ? 'pb-3' : ''}`}
                    >
                      <View className="min-w-0 flex-1">
                        <Text className="font-jakarta-bold text-card-title text-ink-primary">
                          {title}
                        </Text>
                        {!!detail && (
                          <Text
                            translate={false}
                            className="text-ink-secondary type-caption"
                          >
                            {detail}
                          </Text>
                        )}
                        {photo && (
                          <Image
                            accessibilityLabel={copy(
                              'Receipt photo of parcel {{n}}',
                              { n: e.parcel?.position ?? 0 },
                            )}
                            source={photo}
                            resizeMode="cover"
                            className="mt-1 h-16 w-16 rounded-control bg-photo-well"
                          />
                        )}
                      </View>
                      <Text
                        translate={false}
                        className="pt-1 font-jakarta-bold text-ink-primary type-caption"
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {timeOfDay(e.at)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </ResiboGroup>
        ))}
        {b.completed_at ? <CornerStamp label="Completed" tone="ok" /> : null}
      </Resibo>
      {b.earned && (
        <Resibo title="Your earnings" sub="from this booking">
          <ResiboGroup label="Into your alkansya" icon={Coins} first>
            <FeeLine label="Parcel fees" value={peso(b.earned.service_fee)} />
            {cents(b.earned.cod_conversion_fee) > 0 && (
              <FeeLine
                label="Conversion fee"
                value={peso(b.earned.cod_conversion_fee)}
              />
            )}
            <ResiboTotal
              label="Total earned fees"
              value={peso(b.earned.total)}
            />
            {cents(passed) > 0 && (
              <View className="rounded-control border border-dashed border-border-add-edge px-3 py-2">
                <Text
                  translate={false}
                  className="text-ink-secondary type-caption"
                >
                  {copy(
                    '{{amount}} COD amount passed to the courier. It isn’t part of your earnings.',
                    { amount: peso(passed) },
                  )}
                </Text>
              </View>
            )}
          </ResiboGroup>
        </Resibo>
      )}
    </>
  );
}
