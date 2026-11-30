import { FileText } from 'phosphor-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Hidden } from '@/features/booking/booking-line';
import { DecorIcon } from '@/features/booking/booking-ui';
import { methodName, peso } from '@/features/booking/draft';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { awaitingRepayment } from '../booking-flow/money';
import { Pushpin } from '../journey/journey-kit';
import type { OwnerBooking, OwnerParcel } from '../scan/scan-api';
import { clock, shopperName } from '../scan/scan-ui';
import { bandFor, owesCourier, timeOfDay } from './parcels';
export const initialsOf = (b: OwnerBooking) =>
  b.shopper
    ? `${b.shopper.first_name.charAt(0)}${b.shopper.last_initial.charAt(0)}`
    : '?';
export const firstNameOf = (b: OwnerBooking) =>
  b.shopper?.first_name ?? 'the shopper';

/** The 40pt Owner Tint initials disc that leads a list card. Decorative: the name is beside it. */
export function Avatar({ initials }: { initials: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="h-10 w-10 items-center justify-center rounded-pill bg-tint-owner"
    >
      <Text
        translate={false}
        className="font-jakarta-extrabold text-caption text-ink-owner"
      >
        {initials}
      </Text>
    </View>
  );
}

// --- The booking band: what bounds this booking now, in the booking type's tint ---

const BAND_TINTS: Record<string, { box: string; text: string }> = {
  on_demand: { box: 'bg-booking-urgentTint', text: 'text-ink-owner' },
  pre_scheduled: {
    box: 'bg-booking-scheduledTint',
    text: 'text-booking-scheduled',
  },
  walk_in: { box: 'bg-booking-mint', text: 'text-booking-walk' },
};

export function BookingBand({
  booking,
  online,
  updatedAt,
}: {
  booking: OwnerBooking;
  online: boolean;
  updatedAt: number;
}) {
  const band = bandFor(booking);
  if (!band) return null;
  const tint = BAND_TINTS[booking.booking_type] ?? BAND_TINTS.walk_in!;
  const label =
    band.kind === 'held'
      ? 'Space held until'
      : band.kind === 'window'
        ? 'Courier window'
        : 'Last parcel received';
  const value =
    band.kind === 'held'
      ? clock(band.until)
      : band.kind === 'window'
        ? band.label
        : clock(band.at);
  return (
    <View
      accessible
      accessibilityLabel={`${copy(label)}: ${value}`}
      className={`flex-row flex-wrap items-center justify-between gap-2 rounded-card px-4 py-3 ${tint.box}`}
    >
      <Text className={`font-jakarta-bold text-caption ${tint.text}`}>
        {label}
      </Text>
      <View className="items-end">
        <Text
          translate={false}
          className={`font-jakarta-extrabold text-body-owner ${tint.text}`}
        >
          {value}
        </Text>
        {!online && (
          <Text translate={false} className={`type-metadata ${tint.text}`}>
            {copy('as of {{time}}', {
              time: timeOfDay(new Date(updatedAt).toISOString()),
            })}
          </Text>
        )}
      </View>
    </View>
  );
}

// --- The shopper's notes: their own words, clamped by measured lines, never hidden ---

const CLAMP = 3;

export function ShopperNote({
  label,
  booking,
  text,
  appliesTo,
  well = false,
  pinned = false,
  emptyText,
}: {
  label: string;
  booking: OwnerBooking;
  text: string | null | undefined;
  /** What the note is about, under the sheet's title: "Parcel 2, SPX SP1045002". */
  appliesTo: string;
  /** In a parcel box the note is a slip taped below the waybill; in the who card it is a row. */
  well?: boolean;
  /** The booking note on a journey page: pinned to the wall with a pushpin. */
  pinned?: boolean;
  emptyText: string;
}) {
  const [lines, setLines] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const words = text?.trim();
  if (!words)
    return (
      <View
        className={`min-h-target justify-center rounded-control border border-dashed border-border-add-edge px-3 py-2 ${well || pinned ? '' : 'mx-4 my-3'}`}
      >
        <Text className="text-ink-secondary type-caption">{emptyText}</Text>
      </View>
    );
  // Clamped only once the unclamped text has been measured past the limit: never by character count.
  const clamped = lines !== null && lines > CLAMP;
  const from = copy('from {{name}}', { name: firstNameOf(booking) });
  return (
    <View
      className={
        pinned
          ? 'mt-3 gap-1 rounded-card bg-surface px-4 pb-4 pt-6'
          : well
            ? 'mx-1 gap-1 rounded-control bg-decor-notePaper px-3 pb-2 pt-5'
            : 'gap-1 px-4 py-3'
      }
      style={
        pinned || well
          ? {
              boxShadow: theme.shadow.pinnedNote,
              transform: [{ rotate: pinned ? '0.5deg' : '0.6deg' }],
            }
          : undefined
      }
    >
      {pinned ? <Pushpin /> : null}
      {well ? (
        <Hidden
          className="absolute -top-2 h-4 w-16 self-center bg-decor-tape"
          style={{ transform: [{ rotate: '-3deg' }] }}
        />
      ) : null}
      <View className="flex-row flex-wrap items-center gap-2">
        <DecorIcon
          icon={FileText}
          size={theme.icon.small}
          color={theme.color.text.secondary}
        />
        <Text className="font-jakarta-bold text-caption text-ink-primary">
          {label}
        </Text>
        <Text translate={false} className="text-ink-secondary type-caption">
          {from}
        </Text>
      </View>
      <Text
        key={words}
        translate={false}
        selectable
        numberOfLines={clamped ? CLAMP : undefined}
        onTextLayout={
          lines === null
            ? (e) => setLines(e.nativeEvent.lines.length)
            : undefined
        }
        className="text-ink-primary type-body-owner"
      >
        {words}
      </Text>
      {clamped && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy('Read full {{label}}', {
            label: copy(label).toLowerCase(),
          })}
          onPress={() => setOpen(true)}
          className="min-h-target justify-center self-start"
        >
          <Text className="font-jakarta-bold text-caption text-ink-owner">
            Read full note
          </Text>
        </Pressable>
      )}
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        testID="note-sheet"
      >
        <View className="flex-row items-center gap-3">
          <Avatar initials={initialsOf(booking)} />
          <View className="min-w-0 flex-1">
            <Text
              accessibilityRole="header"
              translate={false}
              className="font-jakarta-bold text-body-owner text-ink-primary"
            >
              {copy('{{label}} from {{name}}', {
                label: copy(label),
                name: shopperName(booking),
              })}
            </Text>
            <Text translate={false} className="text-ink-secondary type-caption">
              {appliesTo}
            </Text>
          </View>
        </View>
        <ScrollView className="max-h-multiline-max rounded-card bg-panel-owner">
          <Text
            translate={false}
            selectable
            className="p-4 text-ink-primary type-body-owner"
          >
            {words}
          </Text>
        </ScrollView>
        <AppButton
          label="Close"
          actor="store-owner"
          variant="sand"
          onPress={() => setOpen(false)}
        />
      </BottomSheet>
    </View>
  );
}

/** The booking note: "Urgent instructions" on an On-Demand booking, as the shopper's app labels it. */
export function BookingNote({
  booking,
  pinned = false,
}: {
  booking: OwnerBooking;
  pinned?: boolean;
}) {
  const label =
    booking.booking_type === 'on_demand'
      ? 'Urgent instructions'
      : 'Booking note';
  return (
    <ShopperNote
      pinned={pinned}
      label={label}
      booking={booking}
      text={booking.notes}
      appliesTo={copy('#{{id}}, applies to every parcel', { id: booking.id })}
      emptyText={copy('No booking note from {{name}}', {
        name: firstNameOf(booking),
      })}
    />
  );
}

// --- COD, written from the parcel's own fields ---

export function codFact(p: OwnerParcel) {
  if (!p.is_cod || !p.cod_amount || Number(p.cod_amount) === 0)
    return 'None, prepaid';
  const amount = peso(p.cod_amount);
  if (owesCourier(p))
    return copy('{{amount}}, you pay the courier', { amount });
  return p.courier_settlement?.paid_at
    ? copy('{{amount}}, courier paid', { amount })
    : amount;
}

/** Where the cash the owner hands the courier comes back from. */
export function fundedBy(p: OwnerParcel, name: string) {
  if (p.deferred_cod)
    return copy('You advance it; {{name}} pays you back', { name });
  switch (p.cod_funding_mode) {
    case 'digital':
      return copy('{{name}}, by {{method}}', {
        name,
        method: methodName(p.digital_payment_provider),
      });
    case 'cash':
      return copy('{{name}}, in cash at your counter', { name });
    case 'mixed':
      return copy('{{name}}, part {{method}} and part cash', {
        name,
        method: methodName(p.digital_payment_provider),
      });
    default:
      return 'Not recorded';
  }
}

/** Where the shopper's repayment of a fronted COD stands, from the record's own fields. */
export function repaymentFact(p: OwnerParcel) {
  const d = p.deferred_cod;
  if (!d) return null;
  if (d.status === 'reimbursed')
    return d.reimbursed_at
      ? copy('Received {{time}}', { time: clock(d.reimbursed_at) })
      : 'Received';
  if (!awaitingRepayment(p)) return null;
  if (d.is_overdue || d.status === 'defaulted')
    return d.reimbursement_due_at
      ? copy('Overdue since {{time}}', { time: clock(d.reimbursement_due_at) })
      : 'Overdue';
  return 'Due in cash at pickup';
}

// --- The parcel detail card on a booking: what it is, where it stands, and its next step ---

// --- The courier payment record: a receipt stub, never a check mark, never green ---

// --- The photo well: a dashed target, then the photo with Retake ---
