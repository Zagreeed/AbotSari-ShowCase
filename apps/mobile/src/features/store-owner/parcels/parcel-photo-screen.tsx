import type { UseQueryResult } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Camera, CaretDown, QrCode } from 'phosphor-react-native';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { DecorIcon } from '@/features/booking/booking-ui';
import { copy } from '@/i18n/copy';
import { privateImage, useAuthToken } from '@/lib/private-image';
import { backTo, OwnerOnly } from '../application-ui';
import { Callout, FlowPage, LookBanner } from '../booking-flow/flow-ui';
import { ShelfStrip } from '../journey/journey-kit';
import { ParcelContainer, Polaroid } from '../journey/parcel-kit';
import { useFlowMutation } from '../booking-flow/use-flow-mutation';
import { openScanner } from '../scan/scan-hub-screen';
import { useOwnerBooking, type OwnerBooking } from '../scan/scan-api';
import { CentredResult, clock } from '../scan/scan-ui';
import { turnOf } from './parcel-booking';
import { firstNameOf } from './parcel-ui';
import { parcelsApi } from './parcels-api';
import { parcelsPath, receiptPhotoPath } from './parcels';
import { takePhoto, useParcelParams } from './receive-screen';

type Query = UseQueryResult<OwnerBooking, Error>;

/** `/store-owner/parcels/{booking}/parcel/{parcel}`: a received parcel, its receipt photo, and the scan. */
export function ParcelPhotoScreen() {
  const { bookingId, parcelId } = useParcelParams();
  return (
    <OwnerOnly>
      <ParcelPhoto query={useOwnerBooking(bookingId)} parcelId={parcelId} />
    </OwnerOnly>
  );
}

function ParcelPhoto({ query, parcelId }: { query: Query; parcelId: number }) {
  const token = useAuthToken();
  const [open, setOpen] = useState(false);
  // Bumped after a replacement so the image is fetched again rather than served from memory.
  const [version, setVersion] = useState(0);
  const [replaced, setReplaced] = useState(false);
  const [pickError, setPickError] = useState<string>();
  const [photo, setPhoto] = useState<{
    uri: string;
    name: string;
    type: string;
  } | null>(null);
  const bookingId = query.data?.id ?? 0;
  const replace = useFlowMutation({
    scope: 'receipt-photo',
    run: (key) => parcelsApi.replacePhoto(bookingId, parcelId, photo!, key),
    // A replacement leaves nothing on the booking to compare, so an unknown result is resolved by
    // sending the same request again: the server answers it once under the same key.
    recheck: {
      snapshot: () => null,
      check: async () => {
        const fresh = await query.refetch();
        return !fresh.data || fresh.isError ? 'failed' : 'same';
      },
    },
    onLanded: () => {
      setReplaced(true);
      setPhoto(null);
      setVersion((v) => v + 1);
    },
  });
  const pick = async () => {
    const result = await takePhoto('camera', `parcel-${parcelId}.jpg`);
    if (result === 'cancelled') return;
    if (typeof result === 'string') return setPickError(result);
    setPickError(undefined);
    setReplaced(false);
    setPhoto(result);
    replace.rekey();
    replace.clear();
  };

  return (
    <FlowPage
      title="Received parcel"
      onBack={backTo(parcelsPath(bookingId))}
      query={query}
      needs="Releasing"
      journey={(b) => ({ booking: b, turn: turnOf(b) })}
      footer={(b, online) => {
        const parcel = b.parcels?.find((p) => p.id === parcelId);
        return parcel?.status === 'received' ? (
          <AppButton
            label="Scan pickup QR"
            actor="store-owner"
            icon={QrCode}
            arrow
            disabled={!online}
            onPress={() => openScanner('claim')}
          />
        ) : (
          <AppButton
            label="Back to booking"
            actor="store-owner"
            arrow
            onPress={() => router.dismissTo(parcelsPath(b.id))}
          />
        );
      }}
    >
      {(b, online) => {
        const parcel = b.parcels?.find((p) => p.id === parcelId);
        if (!parcel)
          return (
            <CentredResult
              disc="blocked"
              title="This parcel isn’t on this booking"
              body="Open the booking again from Parcels."
            />
          );
        const held = parcel.status === 'received';
        const source = token
          ? privateImage(
              `${receiptPhotoPath(b.id, parcel.id)}?v=${version}`,
              token,
            )
          : undefined;
        return (
          <>
            {held ? <ShelfStrip booking={b} /> : null}
            <ParcelContainer booking={b} parcel={parcel} />
            {parcel.receipt_photo_available && (
              <View className="overflow-hidden rounded-panel border border-border bg-surface">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Receipt photo"
                  accessibilityState={{ expanded: open }}
                  onPress={() => setOpen((o) => !o)}
                  className="min-h-prominent flex-row items-center gap-3 px-4 py-2 active:bg-pressed-row"
                >
                  <View className="h-9 w-9 overflow-hidden rounded-control bg-photo-well">
                    {source ? (
                      <Image
                        key={version}
                        source={source}
                        resizeMode="cover"
                        accessibilityIgnoresInvertColors
                        style={{ width: '100%', height: '100%' }}
                      />
                    ) : null}
                  </View>
                  <Text className="min-w-0 flex-1 font-jakarta-bold text-body-owner text-ink-primary">
                    Receipt photo
                  </Text>
                  <View
                    style={{
                      transform: [{ rotate: open ? '180deg' : '0deg' }],
                    }}
                  >
                    <DecorIcon icon={CaretDown} />
                  </View>
                </Pressable>
                {open && (
                  <View className="gap-3 border-t border-border p-4">
                    <Polaroid
                      wide
                      key={version}
                      source={source}
                      caption={copy('Captured {{time}}', {
                        time: clock(parcel.received_at),
                      })}
                      accessibilityLabel={copy(
                        'Receipt photo of parcel {{n}}',
                        { n: parcel.position },
                      )}
                    />
                    {replaced && (
                      <InlineNotice
                        tone="success"
                        message="The new photo is saved with the receipt."
                      />
                    )}
                    {held && (
                      <>
                        <LookBanner
                          look={replace.look}
                          refusedTitle="The photo wasn’t replaced"
                          onRefresh={() => void replace.check()}
                          unchangedMessage="AbotSari couldn’t confirm the new photo. Sending it again is safe: it is saved once."
                        />
                        {photo && (
                          <Image
                            accessibilityLabel={copy('New photo to save')}
                            source={{ uri: photo.uri }}
                            resizeMode="cover"
                            className="w-full rounded-card bg-photo-well"
                            style={{ aspectRatio: 4 / 3 }}
                          />
                        )}
                        <Text className="font-jakarta-semibold text-caption text-booking-scheduled">
                          Replacing swaps the receipt evidence for this parcel.
                        </Text>
                        {photo ? (
                          <AppButton
                            label="Save new photo"
                            actor="store-owner"
                            variant="sand"
                            icon={Camera}
                            loading={replace.pending}
                            disabled={!online || replace.blocked}
                            onPress={replace.submit}
                          />
                        ) : (
                          <AppButton
                            label="Retake or replace photo"
                            actor="store-owner"
                            variant="sand"
                            size="compact"
                            icon={Camera}
                            disabled={!online || replace.blocked}
                            onPress={() => void pick()}
                          />
                        )}
                        {!!pickError && (
                          <InlineNotice tone="danger" message={pickError} />
                        )}
                      </>
                    )}
                  </View>
                )}
              </View>
            )}
            {held ? (
              <Callout
                tone="info"
                icon={QrCode}
                title="Verify before handing over"
                body={copy('Scan {{name}}’s current QR for this parcel.', {
                  name: firstNameOf(b),
                })}
              />
            ) : null}
          </>
        );
      }}
    </FlowPage>
  );
}
