import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Check, Info, QrCode, XCircle } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { Pressable, type TextInput, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { FormField } from '@/components/ui/form-field';
import { copy } from '@/i18n/copy';
import { warn } from '@/stores/alert-store';
import { OwnerOnly, backTo } from '../application-ui';
import { useOwnerBooking, type OwnerBooking } from '../scan/scan-api';
import { useScanSession } from '../scan/scan-session';
import { TapedSlip } from '@/features/booking/booking-line';
import { Actions } from '../scan/scan-ui';
import { Commitment, Heading } from './booking-screen';
import { flowApi } from './flow-api';
import { flowState } from './flow-state';
import {
  bookingPath,
  Callout,
  firstName,
  FlowPage,
  GateReason,
  LookBanner,
} from './flow-ui';
import { holdsLine } from './money';
import { replyClock } from './turns';
import { recheckBooking } from './recheck';
import { useFlowMutation } from './use-flow-mutation';
import { useKeepTyped } from './use-keep-typed';

const useBookingId = () =>
  Number(useLocalSearchParams<{ booking: string }>().booking);
const decided = (b: OwnerBooking | undefined) =>
  !!b && !['review', 'no-credits'].includes(flowState(b));

// --- accept: the confirm step for a booking that goes active the moment it is accepted ---

export function AcceptScreen() {
  const id = useBookingId();
  const query = useOwnerBooking(id);
  const back = backTo(bookingPath(id));
  const accept = useFlowMutation({
    scope: 'accept',
    run: (key) => flowApi.accept(id, key),
    recheck: recheckBooking(query),
    onLanded: () => router.replace(bookingPath(id)),
  });
  // Opened again after the request was decided elsewhere: the booking page says where it stands.
  if (decided(query.data) && accept.look.kind === 'ready')
    return <Redirect href={bookingPath(id)} />;
  const count = query.data?.parcels?.length ?? 0;
  return (
    <OwnerOnly>
      <FlowPage
        title="Accept this booking?"
        onBack={back}
        query={query}
        needs="Accepting"
        journey={(b) => ({
          booking: b,
          turn: { tone: 'act', title: 'Accept request', clock: replyClock(b) },
        })}
        footer={(_, online) => (
          <View className="gap-2">
            <GateReason text={holdsLine(count)} />
            <AppButton
              label={
                accept.pending ? 'Accepting booking…' : 'Confirm acceptance'
              }
              actor="store-owner"
              icon={Check}
              loading={accept.pending}
              disabled={!online || accept.blocked}
              onPress={accept.submit}
            />
            <AppButton
              label="Keep reviewing"
              actor="store-owner"
              variant="secondary"
              disabled={accept.pending}
              onPress={back}
            />
          </View>
        )}
      >
        {(b) => (
          <>
            <LookBanner
              look={accept.look}
              refusedTitle="This request can’t be accepted"
              onRefresh={() => {
                accept.clear();
                void query.refetch();
              }}
            />
            <Heading
              title="You’re agreeing to this"
              body={
                count === 1
                  ? 'Read it once more. Accepting reserves one space and one parcel credit.'
                  : copy(
                      'Read it once more. Accepting reserves {{count}} spaces and {{count}} parcel credits.',
                      { count },
                    )
              }
            />
            <Commitment
              b={b}
              title={copy('Make room for {{name}}', { name: firstName(b) })}
              sub={copy('#{{id}} · nothing changes until you confirm', {
                id: b.id,
              })}
            />
            <Callout
              tone="info"
              icon={Info}
              title="The parcel comes next"
              body="The parcel is received only after arrival, a saved photo, and your confirmation."
            />
          </>
        )}
      </FlowPage>
    </OwnerOnly>
  );
}

// --- decline: one free-text reason the shopper reads, 3 to 500 characters ---

const DECLINE_CHIPS = [
  'Not enough space',
  'Unable to advance COD',
  'Store unavailable',
  'Other',
];

/** Quick-fill chips: each starts the reason with its words; "Other" clears it for the owner's own. */
export function ReasonChips({
  chips,
  picked,
  onPick,
}: {
  chips: string[];
  picked?: string;
  onPick: (chip: string) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {chips.map((chip) => (
        <Pressable
          key={chip}
          accessibilityRole="button"
          accessibilityState={{ selected: picked === chip }}
          onPress={() => onPick(chip)}
          className={`min-h-target justify-center rounded-pill border px-4 ${picked === chip ? 'border-action-owner bg-action-owner' : 'border-border-sand-edge bg-surface'}`}
          style={
            picked === chip ? { transform: [{ rotate: '-2deg' }] } : undefined
          }
        >
          <Text
            className={`font-jakarta-semibold text-caption ${picked === chip ? 'text-ink-action' : 'text-ink-primary'}`}
          >
            {chip}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The reason text a chip starts. "Other" leaves it to the owner. */
export const chipText = (chip: string) => (chip === 'Other' ? '' : `${chip}. `);

export function DeclineScreen() {
  const id = useBookingId();
  const query = useOwnerBooking(id);
  const b = query.data;
  const walkIn = !!b?.decision_requires_booking_qr;
  const qr = useScanSession((s) => s.bookingQr[id]);
  const forgetQr = useScanSession((s) => s.forgetBookingQr);
  const [reason, setReason] = useState('');
  const [picked, setPicked] = useState<string>();
  const [error, setError] = useState<string>();
  const field = useRef<TextInput>(null);
  const keep = useKeepTyped(
    reason,
    b ? copy('Booking #{{id}}', { id: b.id }) : '',
  );
  const back = backTo(bookingPath(id));
  const decline = useFlowMutation({
    scope: 'decline',
    run: (key) =>
      flowApi.decline(id, reason.trim(), key, walkIn ? qr : undefined),
    recheck: recheckBooking(query),
    onLanded: () => {
      if (walkIn) forgetQr(id);
      keep.release();
      router.replace(bookingPath(id));
    },
    onFields: (fields) => {
      const message = fields.reason?.[0];
      if (message) setError(message);
      return !!message;
    },
  });
  if (decided(b) && decline.look.kind === 'ready') {
    keep.release();
    return <Redirect href={bookingPath(id)} />;
  }
  const edit = (text: string) => {
    // A different reason is a different request: the server keys idempotency on the payload.
    decline.rekey();
    setReason(text);
    if (error) setError(undefined);
  };
  const send = () => {
    if (reason.trim().length < 3) {
      const message = copy(
        'Write at least 3 characters so {{name}} knows why.',
        { name: b ? firstName(b) : 'the shopper' },
      );
      setError(message);
      warn(message, {
        sticky: true,
        action: {
          label: 'Take me there',
          onPress: () => field.current?.focus(),
        },
      });
      return;
    }
    decline.submit();
  };
  const needsScan = walkIn && !qr;
  return (
    <OwnerOnly>
      <FlowPage
        title="Decline request"
        onBack={back}
        query={query}
        needs="Declining"
        journey={(b) => ({
          booking: b,
          turn: {
            tone: 'act',
            title: 'Decline request',
            line: copy('{{name}} sees why', { name: firstName(b) }),
          },
        })}
        footer={(_, online) =>
          needsScan ? (
            <Actions
              primary={{
                label: 'Scan booking QR',
                onPress: () =>
                  router.replace({
                    pathname: '/store-owner/scan/camera',
                    params: { mode: 'booking' },
                  }),
              }}
            />
          ) : (
            <View className="gap-3">
              <AppButton
                label={
                  decline.pending ? 'Declining booking…' : 'Decline booking'
                }
                variant="destructive"
                icon={XCircle}
                loading={decline.pending}
                disabled={!online || decline.blocked}
                onPress={send}
              />
              <AppButton
                label="Keep reviewing"
                actor="store-owner"
                variant="secondary"
                disabled={decline.pending}
                onPress={back}
              />
            </View>
          )
        }
      >
        {(b) => (
          <>
            <LookBanner
              look={decline.look}
              refusedTitle="This request was already decided"
              onRefresh={() => {
                decline.clear();
                void query.refetch();
              }}
            />
            {needsScan ? (
              <Callout
                tone="warning"
                icon={QrCode}
                title="Scan the booking QR to decline"
                body="A Walk-In request is declined with the shopper’s booking QR, and it is not kept once the app closes."
              />
            ) : (
              <TapedSlip>
                <Text
                  accessibilityRole="header"
                  className="font-jakarta-extrabold text-section-title text-ink-primary"
                >
                  {copy('Tell {{name}} why', { name: firstName(b) })}
                </Text>
                <ReasonChips
                  chips={DECLINE_CHIPS}
                  picked={picked}
                  onPick={(chip) => {
                    setPicked(chip);
                    edit(chipText(chip));
                    field.current?.focus();
                  }}
                />
                <FormField
                  ref={field}
                  label="Reason for declining"
                  helper={copy(
                    '{{name}} sees this message. 3 to 500 characters.',
                    { name: firstName(b) },
                  )}
                  actor="store-owner"
                  value={reason}
                  onChangeText={edit}
                  error={error}
                  multiline
                  maxLength={500}
                  editable={!decline.pending}
                />
                <Text className="text-ink-secondary type-caption">
                  Declining closes this request. Nothing is held.
                </Text>
              </TapedSlip>
            )}
          </>
        )}
      </FlowPage>
    </OwnerOnly>
  );
}
