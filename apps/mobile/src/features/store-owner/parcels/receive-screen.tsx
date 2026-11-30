import type { UseQueryResult } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowUpRight,
  Camera,
  HandCoins,
  Images,
  Package,
  QrCode,
} from 'phosphor-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { imageUpload, pickImage } from '@/features/booking/booking-native';
import { cents, peso, philippineTime } from '@/features/booking/draft';
import { copy } from '@/i18n/copy';
import { backTo, OwnerOnly } from '../application-ui';
import type { UploadFile } from '../application-api';
import { Heading } from '../booking-flow/booking-screen';
import {
  Callout,
  CountedField,
  FlowPage,
  GateReason,
  LookBanner,
} from '../booking-flow/flow-ui';
import { parcelTurn } from '../booking-flow/turns';
import { useFlowMutation } from '../booking-flow/use-flow-mutation';
import { Resibo } from '../earnings/earnings-ui';
import {
  Clipboard,
  CornerStamp,
  FeeLine,
  InkLine,
  Kaha,
  OwedTag,
  ResiboGroup,
  ShelfStrip,
  type Turn,
} from '../journey/journey-kit';
import {
  FactsRow,
  ParcelContainer,
  PinnedParcel,
  Polaroid,
} from '../journey/parcel-kit';
import { SpaceTile } from '../owner-home-screen';
import {
  useOwnerBooking,
  type OwnerBooking,
  type OwnerParcel,
} from '../scan/scan-api';
import {
  CentredResult,
  clock,
  parcelsOf,
  Pill,
  statusPill,
  TickRow,
  tracking,
} from '../scan/scan-ui';
import { firstNameOf, fundedBy, repaymentFact } from './parcel-ui';
import { parcelsApi, useAvailability, useDashboard } from './parcels-api';
import {
  owesCourier,
  parcelPath,
  parcelsPath,
  receivePath,
  timeOfDay,
} from './parcels';

type Query = UseQueryResult<OwnerBooking, Error>;

/** A typed peso amount as the server reads it, or null while it is not one. */
const amountOf = (text: string) => {
  try {
    return cents(text.trim().replace(/,/g, ''));
  } catch {
    return null;
  }
};

export const useParcelParams = () => {
  const { booking, parcel } = useLocalSearchParams<{
    booking: string;
    parcel: string;
  }>();
  return { bookingId: Number(booking), parcelId: Number(parcel) };
};

/** A photo from the camera, checked against the server's rule before it can cost an upload. */
export async function takePhoto(
  source: 'camera' | 'library',
  fallbackName: string,
): Promise<UploadFile | 'cancelled' | string> {
  try {
    const picked = await pickImage(source);
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (!asset) return 'cancelled';
    return (
      imageUpload(asset, fallbackName) ??
      copy('Use a JPG, PNG or WebP photo up to 5 MB.')
    );
  } catch (e) {
    return (e as Error).message;
  }
}

/** `/store-owner/parcels/{booking}/receive/{parcel}`: pay the courier if COD, photograph, receive. */
export function ReceiveScreen() {
  const { bookingId, parcelId } = useParcelParams();
  return (
    <OwnerOnly>
      <Receive query={useOwnerBooking(bookingId)} parcelId={parcelId} />
    </OwnerOnly>
  );
}

function Receive({ query, parcelId }: { query: Query; parcelId: number }) {
  const bookingId = query.data?.id ?? 0;
  const parcelOf = (b?: OwnerBooking) =>
    b?.parcels?.find((p) => p.id === parcelId);
  const [photo, setPhoto] = useState<UploadFile | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const [label, setLabel] = useState(false);
  const [amount, setAmount] = useState('');
  const [paidTick, setPaidTick] = useState(false);
  const [amountError, setAmountError] = useState<string>();
  // The server's own answer to the receipt, or the booking re-read after an unknown result.
  const [received, setReceived] = useState<OwnerBooking | 'reread' | null>(
    null,
  );
  // A photo the server refused as a file: nothing was received, and the photo needs replacing.
  const [refusedPhoto, setRefusedPhoto] = useState<string | null>(null);

  // Re-reads the booking and says whether this parcel moved since the call went out.
  const moved = (test: (b: OwnerBooking) => boolean) => ({
    snapshot: () => null,
    check: async () => {
      const fresh = await query.refetch();
      if (!fresh.data || fresh.isError) return 'failed' as const;
      return test(fresh.data) ? ('changed' as const) : ('same' as const);
    },
  });

  const pay = useFlowMutation({
    scope: 'courier-payment',
    run: (key) =>
      parcelsApi.payCourier(
        bookingId,
        parcelId,
        (amount.trim() || '0').replace(/,/g, ''),
        key,
      ),
    recheck: moved((b) => !!parcelOf(b)?.courier_settlement?.paid_at),
    onLanded: () => {
      setAmountError(undefined);
      void query.refetch();
    },
    onFields: (fields) => {
      const message = fields.actual_cod_amount?.[0];
      if (message) setAmountError(message);
      return !!message;
    },
  });
  const receive = useFlowMutation({
    scope: 'parcel-receive',
    run: async (key) => {
      const result = await parcelsApi.receive(
        bookingId,
        parcelId,
        photo as UploadFile,
        key,
      );
      setReceived(result);
      return result;
    },
    recheck: moved((b) => parcelOf(b)?.status !== 'pending'),
    onLanded: () => setReceived((r) => r ?? 'reread'),
    onFields: (fields) => {
      const message = fields.receipt_photo?.[0];
      if (message) setRefusedPhoto(message);
      return !!message;
    },
  });

  const take = async (source: 'camera' | 'library') => {
    const result = await takePhoto(source, `parcel-${parcelId}.jpg`);
    if (result === 'cancelled') return;
    if (typeof result === 'string') return setPhotoError(result);
    setPhoto(result);
    setReplacing(false);
    setPhotoError(undefined);
    setRefusedPhoto(null);
    // A different photo is a different request.
    receive.rekey();
    receive.clear();
  };

  const b = query.data;
  const answer = received === 'reread' ? b : (received ?? undefined);
  // The result is drawn only when the server shows this parcel received. A re-read that finds it
  // expired or claimed (a refusal or handover elsewhere) falls through to say what it is instead.
  const shown =
    answer?.parcels?.find((p) => p.id === parcelId)?.status === 'received'
      ? answer
      : undefined;
  const title = shown
    ? 'Parcel received'
    : refusedPhoto
      ? 'Photo couldn’t be saved'
      : photo
        ? 'Confirm parcel receipt'
        : 'Receive a parcel';
  const back = backTo(parcelsPath(bookingId));

  /** Why "Mark parcel received" is still off, said right above it; null once it can go. */
  const reasonFor = (parcel: OwnerParcel, online: boolean) =>
    !online
      ? 'Receiving a parcel needs a connection.'
      : owesCourier(parcel)
        ? 'Record the courier payment first.'
        : !photo
          ? 'Take a photo of the parcel first.'
          : !label
            ? 'Tick the box after checking the label.'
            : receive.look.kind === 'checking'
              ? 'Wait until AbotSari confirms what happened.'
              : null;

  const turnFor = (b: OwnerBooking): Turn => {
    if (shown) return parcelTurn(shown);
    const parcel = parcelOf(b);
    if (!parcel || parcel.status !== 'pending' || refusedPhoto)
      return {
        tone: 'neutral',
        title: parcel
          ? copy('Parcel {{n}}', { n: parcel.position })
          : 'Parcel not found',
      };
    return {
      tone: 'act',
      title: copy('Receive parcel {{n}}', { n: parcel.position }),
      line: owesCourier(parcel)
        ? 'Pay the courier first'
        : replacing
          ? 'Retaking the photo'
          : parcel.courier_settlement?.paid_at
            ? 'Courier paid'
            : parcel.courier_name || undefined,
    };
  };

  return (
    <FlowPage
      title={title}
      onBack={back}
      query={query}
      needs="Receiving a parcel"
      journey={(b) => ({ booking: shown ?? b, turn: turnFor(b) })}
      footer={(b, online) => {
        if (shown) {
          const next = parcelsOf(shown).find(
            (p) => p.status === 'pending' && p.id !== parcelId,
          );
          return (
            <View className="gap-3">
              <AppButton
                label="Back to booking"
                actor="store-owner"
                arrow
                onPress={() => router.dismissTo(parcelsPath(b.id))}
              />
              {next ? (
                <AppButton
                  label={copy('Receive parcel {{n}}', { n: next.position })}
                  actor="store-owner"
                  variant="sand"
                  icon={Camera}
                  onPress={() => router.replace(receivePath(b.id, next.id))}
                />
              ) : null}
            </View>
          );
        }
        if (refusedPhoto)
          return (
            <View className="gap-3">
              <AppButton
                label="Try the photo again"
                actor="store-owner"
                icon={Camera}
                onPress={() => {
                  setRefusedPhoto(null);
                  setPhoto(null);
                }}
              />
              <AppButton
                label="Back to booking"
                actor="store-owner"
                variant="sand"
                onPress={() => router.dismissTo(parcelsPath(b.id))}
              />
            </View>
          );
        const parcel = parcelOf(b);
        if (!parcel || parcel.status !== 'pending') return undefined;
        if (replacing)
          return (
            <View className="gap-3">
              <AppButton
                label="Take new photo"
                actor="store-owner"
                icon={Camera}
                disabled={receive.blocked}
                onPress={() => void take('camera')}
              />
              <AppButton
                label="Keep this photo"
                actor="store-owner"
                variant="sand"
                onPress={() => setReplacing(false)}
              />
            </View>
          );
        const reason = reasonFor(parcel, online);
        return (
          <View className="gap-2">
            <GateReason text={reason} />
            <AppButton
              label="Mark parcel received"
              actor="store-owner"
              icon={Package}
              loading={receive.pending}
              disabled={!!reason || receive.blocked}
              onPress={receive.submit}
            />
          </View>
        );
      }}
    >
      {(b, online) => {
        const parcel = parcelOf(b);
        if (shown) return <Received booking={shown} parcelId={parcelId} />;
        if (!parcel)
          return (
            <CentredResult
              disc="blocked"
              title="This parcel isn’t on this booking"
              body="Open the booking again from Parcels."
            />
          );
        if (refusedPhoto)
          return (
            <PhotoFailed booking={b} parcel={parcel} reason={refusedPhoto} />
          );
        if (parcel.status === 'received')
          return (
            <CentredResult
              disc="held"
              title={copy('Parcel {{n}} is already received', {
                n: parcel.position,
              })}
              body="Its receipt is on record. Nothing more to do here."
            >
              <AppButton
                label={copy('View parcel {{n}} receipt', {
                  n: parcel.position,
                })}
                actor="store-owner"
                variant="sand"
                onPress={() => router.replace(parcelPath(b.id, parcel.id))}
              />
            </CentredResult>
          );
        if (parcel.status !== 'pending')
          return (
            <CentredResult
              disc="blocked"
              title={copy('Parcel {{n}} can’t be received', {
                n: parcel.position,
              })}
              body="AbotSari no longer shows it as arriving. Nothing was received on this screen."
            >
              <View className="items-center">
                <Pill kind={statusPill(parcel)} />
              </View>
            </CentredResult>
          );
        const due = owesCourier(parcel);
        const expected = parcel.cod_amount ?? '0';
        const typed = amountOf(amount);
        const differs = typed !== null && typed !== cents(expected);
        const payReason = !online
          ? 'Recording a payment needs a connection.'
          : typed === null || !paidTick
            ? 'Enter the amount and tick the check.'
            : null;
        const name = firstNameOf(b);
        if (replacing && photo)
          return (
            <>
              <Polaroid
                wide
                dim
                source={{ uri: photo.uri }}
                caption="Current photo"
                accessibilityLabel="The photo you took of the parcel, being replaced"
              />
              <Callout
                tone="info"
                icon={Camera}
                title="Keep the label in the frame"
                body="The new photo replaces this one. Nothing is saved until you mark the parcel received."
              />
            </>
          );
        return (
          <>
            <LookBanner
              look={receive.look}
              refusedTitle="This parcel can’t be received"
              onRefresh={() => void receive.check()}
            />
            {photo ? null : <ParcelContainer booking={b} parcel={parcel} />}
            {due ? (
              <Kaha
                title={
                  parcel.courier_name
                    ? copy('Pay the {{courier}} courier first', {
                        courier: parcel.courier_name,
                      })
                    : 'Pay the courier first'
                }
                sub="Cash leaves your drawer before you receive"
              >
                <OwedTag
                  cash
                  compact
                  label="Courier COD amount"
                  amount={peso(expected)}
                />
                {parcel.cod_funding_mode === 'digital' &&
                !parcel.deferred_cod ? (
                  <InkLine
                    text={copy(
                      '{{name}}’s {{amount}} for this COD is confirmed',
                      {
                        name,
                        amount: peso(expected),
                      },
                    )}
                  />
                ) : (
                  <Text
                    translate={false}
                    className="text-ink-secondary type-caption"
                  >
                    {copy('Funded by {{who}}.', {
                      who: fundedBy(parcel, name),
                    })}
                  </Text>
                )}
                <LookBanner
                  look={pay.look}
                  refusedTitle="Courier payment wasn’t recorded"
                  onRefresh={() => void pay.check()}
                />
                <CountedField
                  label="Amount you paid the courier"
                  value={amount}
                  onChange={(text) => {
                    setAmount(text);
                    setAmountError(undefined);
                    // A different amount is a different request, and the tick vouched for the old one.
                    setPaidTick(false);
                    pay.rekey();
                    pay.clear();
                  }}
                  error={amountError}
                  helper="Enter what you actually handed over."
                  editable={!pay.blocked}
                />
                {differs && (
                  <InlineNotice
                    tone="warning"
                    message={copy(
                      'That differs from the {{amount}} COD. AbotSari records a different amount only with an approved adjustment.',
                      { amount: peso(expected) },
                    )}
                  />
                )}
                <View className="overflow-hidden rounded-card border border-border bg-surface">
                  <TickRow
                    lead={copy('I paid {{amount}} to the courier.', {
                      amount:
                        typed !== null ? peso(typed / 100) : peso(expected),
                    })}
                    checked={paidTick}
                    disabled={typed === null || pay.blocked}
                    onToggle={() => setPaidTick((t) => !t)}
                  />
                </View>
                <GateReason text={payReason} />
                <AppButton
                  label="Record courier payment"
                  actor="store-owner"
                  variant="sand"
                  icon={HandCoins}
                  loading={pay.pending}
                  disabled={!!payReason || pay.blocked}
                  onPress={pay.submit}
                />
              </Kaha>
            ) : (
              <CourierPaid booking={b} parcel={parcel} />
            )}
            {due ? (
              <Polaroid
                locked
                empty={{
                  title: 'Photo comes next',
                  sub: 'After the courier payment is recorded.',
                }}
              />
            ) : photo ? (
              <>
                <Polaroid
                  wide
                  source={{ uri: photo.uri }}
                  caption="Photo attached"
                  accessibilityLabel="The photo you took of the parcel"
                />
                <View className="items-center">
                  <AppButton
                    label="Retake"
                    actor="store-owner"
                    variant="sand"
                    size="compact"
                    icon={Camera}
                    disabled={receive.blocked}
                    onPress={() => setReplacing(true)}
                  />
                </View>
              </>
            ) : (
              <Polaroid
                empty={{
                  title: 'Take a photo',
                  sub: 'The parcel with its label showing',
                }}
                disabled={receive.blocked}
                onPress={() => void take('camera')}
                accessibilityLabel="Take a photo. The parcel with its label showing"
              />
            )}
            {!!photoError && (
              <>
                <Text
                  accessibilityLiveRegion="polite"
                  className="text-center font-jakarta-semibold text-caption text-danger-foreground"
                >
                  {photoError}
                </Text>
                <AppButton
                  label="Choose from gallery"
                  actor="store-owner"
                  variant="sand"
                  icon={Images}
                  onPress={() => void take('library')}
                />
              </>
            )}
            {due ? null : (
              <Clipboard head="Check the label" all={label}>
                <TickRow
                  lead={copy('The label shows {{tracking}}.', {
                    tracking: tracking(parcel),
                  })}
                  checked={label}
                  disabled={receive.blocked}
                  onToggle={() => setLabel((l) => !l)}
                />
              </Clipboard>
            )}
          </>
        );
      }}
    </FlowPage>
  );
}

/** The courier payment, once recorded: a resibo stamped in ink. A record, never a celebration. */
function CourierPaid({
  booking,
  parcel: p,
}: {
  booking: OwnerBooking;
  parcel: OwnerParcel;
}) {
  const s = p.courier_settlement;
  if (!s?.paid_at) return null;
  const repayment = repaymentFact(p);
  return (
    <Resibo
      title="Courier payment"
      sub={copy('Parcel {{n}} · {{courier}} {{tracking}}', {
        n: p.position,
        courier: p.courier_name || '',
        tracking: tracking(p),
      })}
    >
      <ResiboGroup label="Paid from your drawer" icon={ArrowUpRight} out first>
        <FeeLine big label="Paid" value={peso(s.actual_cod_amount ?? '0')} />
        <FeeLine
          label="Paid to"
          value={
            p.courier_name
              ? copy('{{courier}} courier', { courier: p.courier_name })
              : 'The courier'
          }
        />
        <FeeLine label="Funded by" value={fundedBy(p, firstNameOf(booking))} />
        <FeeLine label="Paid at" value={philippineTime(s.paid_at)} />
        {repayment ? <FeeLine label="Repayment" value={repayment} /> : null}
      </ResiboGroup>
      <CornerStamp label="Recorded" tone="ink" />
    </Resibo>
  );
}

/** parcel-photo-failed: the server refused the photo itself. Nothing was received. */
function PhotoFailed({
  booking: b,
  parcel,
  reason,
}: {
  booking: OwnerBooking;
  parcel: OwnerParcel;
  reason: string;
}) {
  return (
    <>
      <CentredResult
        disc="camera"
        title="The photo didn’t upload"
        body={copy(
          'Nothing was received. Parcel {{n}} is still awaiting arrival in AbotSari.',
          { n: parcel.position },
        )}
      />
      <InlineNotice tone="danger" message={reason} />
      <PinnedParcel booking={b} parcel={parcel} />
    </>
  );
}

/** received / parcel-credits-used: the box drops onto the shelf, and the space it now takes. */
function Received({
  booking: b,
  parcelId,
}: {
  booking: OwnerBooking;
  parcelId: number;
}) {
  const parcel = b.parcels?.find((p) => p.id === parcelId);
  const dashboard = useDashboard(false);
  const availability = useAvailability();
  if (!parcel) return null;
  const parcels = parcelsOf(b);
  const arrived = parcels.filter(
    (p) => p.status === 'received' || p.status === 'claimed',
  ).length;
  const credits = dashboard.data?.credits.available_credits;
  return (
    <>
      <ShelfStrip booking={b} drop={parcel.id} />
      <Heading
        title={copy('Parcel {{n}} is on your shelf', { n: parcel.position })}
        body={
          parcel.received_at
            ? copy('Photo saved. Receipt recorded {{time}}.', {
                time: clock(parcel.received_at),
              })
            : 'Photo saved. Receipt recorded.'
        }
      />
      <FactsRow
        cells={[
          {
            label: 'Received',
            value: parcel.received_at ? timeOfDay(parcel.received_at) : '–',
          },
          {
            label: 'Parcels',
            value: copy('{{received}} of {{total}}', {
              received: arrived,
              total: parcels.length,
            }),
          },
          {
            label: 'Credits left',
            value: credits === undefined ? '–' : String(credits),
          },
        ]}
      />
      {availability.data && <SpaceTile availability={availability.data} />}
      <ParcelContainer booking={b} parcel={parcel} />
      <Callout
        tone="info"
        icon={QrCode}
        title={copy('Keep it until {{name}} shows the pickup QR', {
          name: firstNameOf(b),
        })}
        body="Only release it after scanning the QR for this parcel."
      />
    </>
  );
}
