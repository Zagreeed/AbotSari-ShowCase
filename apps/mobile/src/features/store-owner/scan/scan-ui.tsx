import {
  CameraSlash,
  Check,
  Clock,
  Package,
  QrCode,
  SealCheck,
  Storefront,
  Truck,
  WifiSlash,
  XCircle,
  BoxArrowUp,
  Prohibit,
  Question,
  type IconProps,
} from 'phosphor-react-native';
import {
  useState,
  type ComponentType,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { Pressable, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { DecorIcon, useStackedRows } from '@/features/booking/booking-ui';
import { typeVisuals } from '@/features/booking/booking-setup';
import { bookingTypes, sizeNames } from '@/features/booking/draft';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { backTo, WizardBar } from '../application-ui';
import type { OwnerBooking, OwnerParcel } from './scan-api';

/** The owner's words for a booking status. An unknown value reads as itself never; it falls back. */
export const ownerStatusNames: Record<string, string> = {
  pending: 'Waiting for your decision',
  payment_required: 'Payment due',
  active: 'Active',
  completed: 'Completed',
  declined: 'Declined',
  cancelled: 'Cancelled',
  expired: 'Expired',
};
export const ownerStatus = (status: string) =>
  ownerStatusNames[status] ?? 'Status unavailable';

/**
 * Why a verified parcel cannot leave yet, from `release_eligibility.blocking_reasons`. The same
 * list the release call refuses with, since the backend now evaluates both in one place.
 */
const reasonNames: Record<string, string> = {
  outstanding_payment_obligation:
    'Money is still owed on this booking, such as a fee or COD.',
  deferred_cod_reimbursement_required:
    'The shopper has not yet paid back the COD your store covered.',
  courier_settlement_required:
    'The COD paid to the courier is not settled yet.',
  unresolved_refund: 'A refund to the shopper is still open.',
  unresolved_adjustment: 'A payment adjustment on this parcel is still open.',
  payment_dispute_gate_blocked: 'A payment dispute on this booking is open.',
  service_fee_payment_required: 'The service fee is not confirmed yet.',
  release_ineligible: 'A payment on this booking still blocks the release.',
};
export const reasonText = (reason: string) =>
  reasonNames[reason] ?? 'Something on this booking still blocks the release.';

/** The release call's refusal codes, read back as the reason they stand for. */
export const codeReasons: Record<string, string> = {
  DEFERRED_COD_REIMBURSEMENT_REQUIRED: 'deferred_cod_reimbursement_required',
  COURIER_SETTLEMENT_REQUIRED: 'courier_settlement_required',
  COURIER_SETTLEMENT_REFUND_UNRESOLVED: 'unresolved_refund',
  PAYMENT_DISPUTE_GATE_BLOCKED: 'payment_dispute_gate_blocked',
  SERVICE_FEE_PAYMENT_REQUIRED: 'service_fee_payment_required',
  CLAIM_RELEASE_INELIGIBLE: 'release_ineligible',
};

export const shopperName = (b: OwnerBooking) =>
  b.shopper ? `${b.shopper.first_name} ${b.shopper.last_initial}` : 'Shopper';
const initials = (b: OwnerBooking) =>
  b.shopper
    ? `${b.shopper.first_name.charAt(0)}${b.shopper.last_initial.charAt(0)}`
    : '?';
export const parcelsOf = (b: OwnerBooking) =>
  [...(b.parcels ?? [])].sort((a, c) => a.position - c.position);
export const tracking = (p: OwnerParcel) => p.tracking_number || 'Not provided';
export const clock = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(value))
    : 'Not recorded';

// --- Status disc: solid means final, a ring means provisional. Only a release is solid green. ---

const DISCS = {
  released: {
    icon: BoxArrowUp,
    fill: 'bg-success-foreground',
    color: theme.color.text.onAction,
  },
  invalid: {
    icon: QrCode,
    fill: 'bg-danger-fill',
    color: theme.color.text.onAction,
  },
  verified: {
    icon: SealCheck,
    fill: 'border-2 border-booking-scheduled bg-warning-surface',
    color: theme.booking.color.scheduled,
  },
  blocked: {
    icon: Prohibit,
    fill: 'border-2 border-danger-foreground bg-danger-surface',
    color: theme.color.status.danger.foreground,
  },
  waiting: {
    icon: Clock,
    fill: 'border-2 border-booking-scheduled bg-warning-surface',
    color: theme.booking.color.scheduled,
  },
  found: {
    icon: Storefront,
    fill: 'border-2 border-action-owner bg-tint-owner',
    color: theme.color.text.ownerAccent,
  },
  camera: {
    icon: CameraSlash,
    fill: 'border-2 border-action-owner bg-tint-owner',
    color: theme.color.text.ownerAccent,
  },
  /** Received and held: Owner Tint, a ring, never green before the handover. */
  held: {
    icon: Package,
    fill: 'border-2 border-action-owner bg-tint-owner',
    color: theme.color.text.ownerAccent,
  },
  offline: {
    icon: WifiSlash,
    fill: 'border-2 border-booking-scheduled bg-warning-surface',
    color: theme.booking.color.scheduled,
  },
} as const;
export type DiscKind = keyof typeof DISCS;

export function Disc({ kind }: { kind: DiscKind }) {
  const { icon, fill, color } = DISCS[kind];
  return (
    <View
      className={`h-16 w-16 shrink-0 items-center justify-center rounded-pill ${fill}`}
    >
      <DecorIcon
        icon={icon}
        size={theme.icon.large}
        color={color}
        weight="fill"
      />
    </View>
  );
}

/** A result's lead: the disc beside what happened and what it means. */
export function ResultHead({
  disc,
  title,
  body,
}: {
  disc: DiscKind;
  title: string;
  body?: string;
}) {
  return (
    <View className="flex-row items-center gap-4">
      <Disc kind={disc} />
      <View className="min-w-0 flex-1 gap-1">
        <Text
          accessibilityRole="header"
          className="text-ink-primary type-auth-title"
        >
          {title}
        </Text>
        {!!body && (
          <Text className="text-ink-secondary type-body-owner">{body}</Text>
        )}
      </View>
    </View>
  );
}

/** Error and permission states: the disc centred, nothing else competing with the way out. */
export function CentredResult({
  disc,
  title,
  body,
  children,
}: PropsWithChildren<{ disc: DiscKind; title: string; body: string }>) {
  return (
    <View className="flex-1 items-center justify-center gap-4 py-6">
      <Disc kind={disc} />
      <Text
        accessibilityRole="header"
        className="text-center text-ink-primary type-auth-title"
      >
        {title}
      </Text>
      <Text className="text-center text-ink-secondary type-body-owner">
        {body}
      </Text>
      {children ? <View className="w-full gap-3">{children}</View> : null}
    </View>
  );
}

/** "No parcel has been released." Every failure on a release path says it, as a custody fact. */
export function CustodyLine({ text = 'No parcel has been released.' }) {
  return (
    <View className="min-h-target flex-row items-center justify-center gap-2 rounded-panel border border-border bg-surface px-4">
      <DecorIcon icon={Package} />
      <Text className="font-jakarta-bold text-caption text-ink-primary">
        {text}
      </Text>
    </View>
  );
}

/** A quiet white note: an icon, a bold line and its explanation. */
export function NoteCard({
  icon,
  title,
  body,
}: {
  icon: ComponentType<IconProps>;
  title: string;
  body: string;
}) {
  return (
    <View className="flex-row gap-3 rounded-panel border border-border bg-surface p-4">
      <DecorIcon icon={icon} color={theme.color.text.secondary} />
      <View className="min-w-0 flex-1 gap-1">
        <Text className="font-jakarta-bold text-caption text-ink-primary">
          {title}
        </Text>
        <Text className="text-ink-primary type-caption">{body}</Text>
      </View>
    </View>
  );
}

// --- Pills: always a glyph and a word ---

const PILLS = {
  received: {
    label: 'Received',
    icon: Package,
    box: 'bg-tint-owner',
    text: 'text-ink-owner',
    color: theme.color.text.ownerAccent,
  },
  scanNext: {
    label: 'Scan required',
    icon: QrCode,
    box: 'border border-action-owner bg-tint-owner',
    text: 'text-ink-owner',
    color: theme.color.text.ownerAccent,
  },
  verified: {
    label: 'Verified',
    icon: SealCheck,
    box: 'bg-warning-surface',
    text: 'text-booking-scheduled',
    color: theme.booking.color.scheduled,
  },
  claimed: {
    label: 'Claimed',
    icon: Check,
    box: 'bg-success-foreground',
    text: 'text-ink-action',
    color: theme.color.text.onAction,
  },
  awaiting: {
    label: 'Awaiting arrival',
    icon: Truck,
    box: 'border border-dashed border-border-add-edge bg-surface',
    text: 'text-ink-secondary',
    color: theme.color.text.secondary,
  },
  unknown: {
    label: 'Status unavailable',
    icon: Question,
    box: 'border border-border-field bg-surface',
    text: 'text-ink-primary',
    color: theme.color.text.primary,
  },
  expired: {
    label: 'Expired',
    icon: XCircle,
    box: 'bg-danger-surface',
    text: 'text-danger-foreground',
    color: theme.color.status.danger.foreground,
  },
} as const;
export type PillKind = keyof typeof PILLS;

export function Pill({ kind }: { kind: PillKind }) {
  const { label, icon, box, text, color } = PILLS[kind];
  return (
    <View
      className={`shrink-0 flex-row items-center gap-1 self-start rounded-pill px-2 py-1 ${box}`}
    >
      <DecorIcon icon={icon} size={theme.icon.small} color={color} />
      <Text className={`font-jakarta-bold text-metadata ${text}`}>{label}</Text>
    </View>
  );
}

const PARCEL_PILLS: Record<string, PillKind> = {
  pending: 'awaiting',
  received: 'received',
  claimed: 'claimed',
  expired: 'expired',
};
/**
 * A parcel's server status as a pill. A value this build does not know is said to be unknown —
 * never read as arrived, held or released — and reported in development.
 */
export const statusPill = (p: OwnerParcel): PillKind => {
  const kind = PARCEL_PILLS[p.status];
  if (!kind && __DEV__)
    console.warn(`[scan] unknown parcel status "${p.status}"`);
  return kind ?? 'unknown';
};

export function TypeChip({ type }: { type: string }) {
  const visual = typeVisuals[type as keyof typeof typeVisuals];
  const label = bookingTypes.find((t) => t.value === type)?.label;
  if (!visual || !label) return null;
  return (
    <View className={`flex-row items-center gap-1 ${visual.badgeStyle}`}>
      <DecorIcon
        icon={visual.icon}
        size={theme.icon.small}
        color={visual.accent}
      />
      <Text className={`font-jakarta-bold text-metadata ${visual.badgeText}`}>
        {label}
      </Text>
    </View>
  );
}

// --- The Who card: who is at the counter, which booking, which parcel ---

export function WhoCard({
  booking,
  parcel,
  large = false,
  children,
}: PropsWithChildren<{
  booking: OwnerBooking;
  /** The one parcel this screen is about; omitted, the card counts the booking's parcels. */
  parcel?: OwnerParcel;
  large?: boolean;
}>) {
  const count = booking.parcels?.length ?? 0;
  return (
    <View className="overflow-hidden rounded-panel border border-border bg-surface">
      <View className="flex-row items-center gap-3 p-4">
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={`items-center justify-center rounded-pill bg-tint-owner ${large ? 'h-16 w-16' : 'h-12 w-12'}`}
        >
          <Text
            translate={false}
            className={`font-jakarta-extrabold text-ink-owner ${large ? 'text-section-title' : 'text-label'}`}
          >
            {initials(booking)}
          </Text>
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text
              translate={false}
              className={`font-jakarta-extrabold text-ink-primary ${large ? 'text-auth-title' : 'text-section-title'}`}
            >
              {shopperName(booking)}
            </Text>
            <TypeChip type={booking.booking_type} />
          </View>
          <View className="flex-row flex-wrap items-center gap-2">
            <Text translate={false} className="text-ink-secondary type-caption">
              {copy('#{{id}}', { id: booking.id })}
            </Text>
            <View className="h-4 border-l border-border" />
            <Text className="text-ink-secondary type-caption">
              {parcel
                ? copy('Parcel {{n}} of {{total}}', {
                    n: parcel.position,
                    total: count,
                  })
                : count === 1
                  ? '1 parcel'
                  : copy('{{count}} parcels', { count })}
            </Text>
          </View>
        </View>
      </View>
      {children ? (
        <View className="border-t border-border">{children}</View>
      ) : null}
    </View>
  );
}

/** One parcel's slip: carrier, size, status, and the tracking number large enough to match a label. */
export function ParcelSlip({
  parcel,
  pill,
  large = false,
}: {
  parcel: OwnerParcel;
  pill: PillKind;
  large?: boolean;
}) {
  return (
    <View className="gap-2 p-4">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="min-w-0 shrink flex-row flex-wrap items-baseline gap-2">
          <Text
            translate={false}
            className="font-jakarta-bold text-caption text-ink-primary"
          >
            {parcel.courier_name || 'Courier not given'}
          </Text>
          <Text className="text-ink-secondary type-caption">
            {sizeNames[parcel.size_category] ?? 'Size not given'}
          </Text>
        </View>
        <Pill kind={pill} />
      </View>
      <View>
        <Text className="font-jakarta-semibold text-metadata text-ink-secondary">
          Tracking
        </Text>
        <Text
          translate={false}
          selectable
          className={`font-jakarta-bold text-ink-primary ${parcel.tracking_number ? (large ? 'text-display' : 'text-screen-title') : 'text-body-owner'}`}
        >
          {tracking(parcel)}
        </Text>
      </View>
    </View>
  );
}

/** Every parcel of a booking, one row each; `current` is lifted out as the one in hand. */
export function ParcelRows({
  parcels,
  pillFor,
  current,
  timeFor,
}: {
  parcels: OwnerParcel[];
  pillFor: (p: OwnerParcel) => PillKind;
  current?: number;
  /** A per-parcel time line, e.g. each parcel's own release time. */
  timeFor?: (p: OwnerParcel) => string | null;
}) {
  return (
    <View>
      {parcels.map((p, i) => {
        const lifted = p.id === current;
        const time = timeFor?.(p);
        return (
          <View
            key={p.id}
            className={`flex-row items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-border' : ''} ${lifted ? 'bg-canvas' : ''}`}
          >
            <View className="min-w-0 flex-1">
              <View className="flex-row flex-wrap items-baseline gap-2">
                <Text className="font-jakarta-bold text-caption text-ink-primary">
                  {copy('Parcel {{n}}', { n: p.position })}
                </Text>
                <Text
                  translate={false}
                  className="text-ink-secondary type-metadata"
                >
                  {p.courier_name || 'Courier not given'}
                </Text>
              </View>
              <Text
                translate={false}
                selectable
                className={`font-jakarta-bold text-ink-primary ${lifted ? 'text-section-title' : 'text-caption'}`}
              >
                {tracking(p)}
              </Text>
              {!!time && (
                <Text className="text-ink-secondary type-metadata">{time}</Text>
              )}
            </View>
            <Pill kind={pillFor(p)} />
          </View>
        );
      })}
    </View>
  );
}

/** Label and value rows on one white card, hairlines between. */
export function Facts({ rows }: { rows: [string, string][] }) {
  const stacked = useStackedRows();
  return (
    <View className="rounded-panel border border-border bg-surface px-4">
      {rows.map(([label, value], i) => (
        <View
          key={label}
          className={`min-h-target justify-center gap-1 py-3 ${i > 0 ? 'border-t border-border' : ''} ${stacked ? '' : 'flex-row items-center justify-between gap-3'}`}
        >
          <Text className="shrink text-ink-secondary type-caption">
            {label}
          </Text>
          <Text
            translate={false}
            selectable
            className={`font-jakarta-bold text-caption tabular-nums text-ink-primary ${stacked ? '' : 'shrink text-right'}`}
          >
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

// --- The Walk-In tracker: three task stops on one connected track ---

const STAGES = ['Review', 'Payment', 'Active'] as const;

export function Tracker({
  stage,
  line,
  next,
}: {
  /** 0 Review, 1 Payment, 2 Active, from the booking's status and nothing else. */
  stage: 0 | 1 | 2;
  line: string;
  next?: string;
}) {
  return (
    <View className="gap-3 rounded-panel border border-border bg-surface p-4">
      <View
        accessible
        accessibilityLabel={copy('Step {{n}} of 3: {{name}}', {
          n: stage + 1,
          name: STAGES[stage],
        })}
        className="flex-row items-start"
      >
        {STAGES.map((name, i) => {
          const done = i < stage || (i === stage && stage === 2);
          const current = i === stage && !done;
          return (
            <View key={name} className="flex-1 items-center gap-1">
              <View className="w-full flex-row items-center">
                <View
                  className={`flex-1 border-t-focus ${i === 0 ? 'border-transparent' : i <= stage ? 'border-ink-primary' : 'border-border-progress-idle'}`}
                />
                <View
                  className={`h-8 w-8 items-center justify-center rounded-pill ${done ? 'bg-ink-primary' : current ? 'bg-action-owner' : 'border-2 border-border-progress-idle bg-surface'}`}
                >
                  {done ? (
                    <Check
                      size={theme.icon.small}
                      color={theme.color.text.onAction}
                      weight="bold"
                    />
                  ) : (
                    <Text
                      className={`font-jakarta-bold text-caption ${current ? 'text-ink-action' : 'text-ink-secondary'}`}
                    >
                      {String(i + 1)}
                    </Text>
                  )}
                </View>
                <View
                  className={`flex-1 border-t-focus ${i === STAGES.length - 1 ? 'border-transparent' : i < stage ? 'border-ink-primary' : 'border-border-progress-idle'}`}
                />
              </View>
              <Text
                className={`text-center type-metadata ${i === stage ? 'font-jakarta-bold text-ink-primary' : 'text-ink-secondary'}`}
              >
                {name}
              </Text>
            </View>
          );
        })}
      </View>
      <View className="gap-1 border-t border-border pt-3">
        <Text className="font-jakarta-bold text-body-owner text-ink-primary">
          {line}
        </Text>
        {!!next && (
          <Text className="text-ink-secondary type-caption">{next}</Text>
        )}
      </View>
    </View>
  );
}

// --- The compact confirm card: a header and 48pt tick rows. A ticked box is ink, never orange. ---

export function TickRow({
  lead,
  strong,
  checked,
  onToggle,
  disabled = false,
}: {
  lead: string;
  strong?: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={strong ? `${copy(lead)} ${strong}` : copy(lead)}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onToggle}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`min-h-target flex-row items-center gap-3 px-4 py-3 ${pressed ? 'bg-pressed-row' : ''}`}
    >
      <View
        className={`h-6 w-6 items-center justify-center rounded-control ${checked ? 'bg-ink-primary' : 'border-2 border-border-add-edge bg-surface'}`}
      >
        {checked ? (
          <Check
            size={theme.icon.small}
            color={theme.color.text.onAction}
            weight="bold"
          />
        ) : null}
      </View>
      <Text
        className={`min-w-0 flex-1 text-ink-primary type-body-owner ${checked ? 'font-jakarta-bold' : ''}`}
      >
        {lead}
        {strong ? (
          <Text translate={false} className="font-jakarta-bold">
            {` ${strong}`}
          </Text>
        ) : null}
      </Text>
    </Pressable>
  );
}

/** Stable placeholder geometry while the booking first loads. No shimmer, so nothing to reduce. */
export function LoadingCard() {
  return (
    <View
      accessible
      accessibilityLabel={copy('Loading the booking')}
      accessibilityState={{ busy: true }}
      className="gap-3 py-2"
    >
      <View className="h-16 rounded-panel bg-booking-muted" />
      <View className="h-16 rounded-panel bg-booking-muted" />
      <View className="h-16 rounded-panel bg-booking-muted" />
      <View className="h-12 rounded-panel bg-booking-muted" />
    </View>
  );
}

/** Every scan page after the camera: a titled bar, one scroll region, its actions at the thumb. */
export function ScanPage({
  title,
  onBack = backTo('/store-owner/scan'),
  footer,
  testID = 'scan-page',
  onRefresh,
  children,
}: {
  title: string;
  onBack?: () => void;
  footer?: ReactNode;
  testID?: string;
  /** Pull-to-refresh: re-reads the server's state when a step looks stale. */
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}) {
  return (
    <AppScreen
      testID={testID}
      header={<WizardBar title={title} onBack={onBack} />}
      footer={footer}
      onRefresh={onRefresh}
    >
      <View className="grow gap-4 py-2">{children}</View>
    </AppScreen>
  );
}

export type Action = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Critical owner actions pair an icon with their verb label. */
  icon?: ComponentType<IconProps>;
};

/** A primary with its arrow, and an optional outlined way out beneath it. */
export function Actions({
  primary,
  secondary,
}: {
  primary: Action;
  secondary?: Action;
}) {
  return (
    <View className="gap-3">
      <AppButton actor="store-owner" arrow {...primary} />
      {secondary ? (
        <AppButton actor="store-owner" variant="secondary" {...secondary} />
      ) : null}
    </View>
  );
}
