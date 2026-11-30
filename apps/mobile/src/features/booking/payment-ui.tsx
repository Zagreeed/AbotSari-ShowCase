// Presentational panels for the accepted-booking payment flow (SH-15) and the receipt
// submission step (SH-16). They own no data fetching and no mutations: `booking-status.tsx`
// stays the state machine, this file only decides how server-supplied values look.
import {
  useEffect,
  useState,
  type ComponentType,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  Image,
  Modal,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  Copy,
  Eye,
  EyeSlash,
  HourglassMedium,
  ImageSquare,
  Money,
  WarningCircle,
  WifiSlash,
  XCircle,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { FormField } from '@/components/ui/form-field';
import type { privateImage } from '@/lib/private-image';
import { copy } from '@/i18n/copy';
import { HungCard, manilaClock, Stamp } from './booking-line';
import { theme } from '@/theme/tokens';
import {
  AmountRow,
  DecorIcon,
  Line,
  WalletMark,
  type ChipTone,
} from './booking-ui';
import { CountdownPill, type CountdownTone } from './countdown-pill';
import {
  cents,
  decimal,
  methodName,
  peso,
  philippineTime,
  remainingTime,
} from './draft';
import { QR_PH_ENABLED, buildQrPh } from './qrph';
import type { Booking, Obligation, Payment } from './booking-api';
import type { EWallet } from './wallets';

type Provider = EWallet;
type Receiver = NonNullable<Booking['payment_receiver_instructions']>[number];

/** `cents` is a strict parser that throws; display code must never crash on a half-typed field. */
const safeCents = (value: string) => {
  try {
    return cents(value);
  } catch {
    return 0;
  }
};

/**
 * A ticking clock, so a deadline that passes while the screen is open re-renders it. Exported
 * because the payment screen's cash half has to know the window closed for the same reason the
 * pill does, and reading `Date.now()` during render is both impure and stuck at the mount value.
 */
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/**
 * The server's payment deadline, drawn with the shared countdown pill. The countdown is formatting
 * only — the client never decides that a window is still open, so the exact server time sits
 * underneath it in full.
 */
export function DeadlinePill({
  booking,
  settled = false,
}: {
  booking: Booking;
  /** True once evidence is in: the shopper's wait has moved to the store owner. */
  settled?: boolean;
}) {
  const paused = Boolean(booking.payment_review_paused_at);
  const dueAt = booking.payment_correction_due_at ?? booking.payment_due_at;
  const now = useNow(!paused && Boolean(dueAt));
  if (!dueAt) return null;
  const left = Date.parse(dueAt) - now;
  const correction = Boolean(booking.payment_correction_due_at);
  const tone: CountdownTone = paused
    ? {
        surface: 'bg-booking-muted',
        text: 'text-ink-primary',
        icon: HourglassMedium,
        label: 'Review in progress · timer paused',
      }
    : left <= 0
      ? {
          surface: 'bg-danger-surface',
          text: 'text-danger-foreground',
          icon: XCircle,
          label: 'Payment window closed',
          iconColor: theme.color.status.danger.foreground,
        }
      : {
          surface: 'bg-warning-surface',
          text: 'text-warning-foreground',
          icon: Clock,
          label: `Pay within ${remainingTime(left)}`,
        };
  const footnote = correction
    ? 'Correction window ends'
    : 'Payment window ends';
  // The clock turns only while the window is running down *and* the shopper is the one it is
  // running down on. Paused, closed and already-submitted are not waits they can act on: the first
  // two are over, and the third has handed the wait to the store owner, which EvidenceStatusPanel
  // is what depicts. All three get the static icon that names the state.
  return (
    <CountdownPill
      tone={tone}
      deadlineAt={dueAt}
      remaining={left}
      // The window opened when the booking was accepted; a correction window has no published
      // start, so that one shows the pill without an arc rather than inventing a span.
      startedAt={correction ? null : booking.accepted_at}
      footnote={footnote}
      running={!paused && left > 0 && !settled}
      accessibilityLabel={`${tone.label}. ${footnote} ${philippineTime(dueAt)}.`}
      clockTestID="payment-clock-animation"
    />
  );
}

// The three moves of the digital payment screen. `pay` and `upload` are local UI state (is the
// receipt form open); `verify` is only reached because the server returned a submitted reference.
export type PaymentStep = 'pay' | 'upload' | 'verify';

/**
 * What the shopper has to do, in the order they have to do it. The transfer happens in another
 * app entirely, so this is the last thing they read before leaving and the first thing they look
 * for on the way back — which is why it names the exact amount and wallet rather than describing
 * the process in general.
 */
export function PaymentGuide({
  amount,
  provider,
}: {
  amount: string | null;
  provider: Provider;
}) {
  const wallet = methodName(provider);
  return (
    <NumberedSteps
      title="Three things to do"
      steps={[
        {
          title: amount
            ? copy('Send {{amount}} in your own {{wallet}} app', {
                amount: peso(amount),
                wallet,
              })
            : copy('Send the exact amount in your own {{wallet}} app', {
                wallet,
              }),
          detail: 'To the account above, exactly as shown.',
        },
        {
          title: 'Come back and add the receipt',
          detail: 'A screenshot, the reference number, or both.',
        },
        {
          title: copy('The store checks it in their {{wallet}}', { wallet }),
          detail: 'Your booking starts once they confirm it.',
        },
      ]}
    />
  );
}

/** Numbered steps on one rule, so they read as a sequence rather than notices. */
function NumberedSteps({
  title,
  steps,
}: {
  title: string;
  steps: { title: string; detail: string }[];
}) {
  return (
    <View className="gap-3">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-ink-primary type-section-title"
      >
        {title}
      </Text>
      {steps.map((step, i) => (
        <View key={step.title} className="flex-row gap-3">
          <View className="items-center">
            <View className="h-7 w-7 items-center justify-center rounded-pill bg-action-shopper">
              <Text className="font-jakarta-extrabold text-ink-action type-caption">
                {i + 1}
              </Text>
            </View>
            {i < steps.length - 1 && (
              <View className="flex-1 border-l-2 border-dashed border-border-progress-idle" />
            )}
          </View>
          <View className="min-w-0 flex-1 gap-1 pb-3">
            <Text
              translate={false}
              className="font-jakarta-semibold text-ink-primary type-label"
            >
              {step.title}
            </Text>
            <Text className="text-ink-secondary type-caption">
              {step.detail}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The cash half of SH-15. Nothing is transferred and nothing is uploaded: the shopper hands
 * physical money over and the store owner confirms it from their own app, which is the only thing
 * that can activate the booking. The server says so too — `allowed_actions` carries no
 * `submit_payment` while every activation obligation is cash.
 *
 * Deliberately not a numbered transfer guide: there is no wallet, no reference and no receipt on
 * this path, and offering any of them would be inventing a step the backend does not have.
 */
export function CashAtStoreGuide({
  store,
  amount,
}: {
  store?: string;
  amount?: string | null;
}) {
  return (
    <NumberedSteps
      title="At the counter"
      steps={[
        {
          title: amount
            ? copy('Hand {{amount}} in cash to the store owner', {
                amount: peso(amount),
              })
            : 'Hand the cash to the store owner',
          detail: store
            ? copy('At {{store}}, before the window ends.', { store })
            : 'At the counter, before the window ends.',
        },
        {
          title: 'The owner confirms it in their app',
          detail: 'Your booking starts then, and this page updates.',
        },
      ]}
    />
  );
}

/**
 * A field with its own icon in the left gutter, so a long form reads as distinct questions rather
 * than a stack of boxes. The icon is decorative — the field's persistent label already names it.
 */
export function FieldGutter({
  icon,
  children,
}: {
  icon: ComponentType<IconProps>;
  children: ReactNode;
}) {
  return (
    <View className="flex-row gap-3">
      <View className="mt-1 h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-booking-mint">
        <DecorIcon icon={icon} size={theme.icon.medium} />
      </View>
      <View className="min-w-0 flex-1">{children}</View>
    </View>
  );
}

/**
 * Money is about to move on the strength of what is on this screen, so an unrefreshed copy of
 * it has to say so. Nothing here retries on its own — reconnecting restarts the poll.
 */
export function OfflineNotice({
  updatedAt,
  consequence = 'Reconnect and refresh before you transfer anything — the amount, the deadline and the receiving account may all have moved on.',
}: {
  updatedAt?: number;
  /** What going stale costs on this particular screen. The default is the payment one. */
  consequence?: string;
}) {
  return (
    <View className="flex-row gap-3 rounded-panel bg-warning-surface p-4">
      <DecorIcon icon={WifiSlash} size={theme.icon.standard} />
      <View className="min-w-0 flex-1 gap-1">
        <Text className="font-jakarta-semibold text-label text-ink-primary">
          You are offline
        </Text>
        <Text translate={false} className="text-ink-primary type-caption">
          {updatedAt
            ? `This is the last status received at ${philippineTime(new Date(updatedAt).toISOString())}. It is not refreshing.`
            : 'This is the last status received. It is not refreshing.'}
        </Text>
        <Text className="text-ink-primary type-caption">{consequence}</Text>
      </View>
    </View>
  );
}

/**
 * The booking pages' offline line: one strip, with the time of the last read, so a stale screen
 * says how stale it is. Nothing here retries on its own; reconnecting restarts the poll.
 */
export function OfflineStrip({
  updatedAt,
  consequence = 'Reconnect before you send money.',
}: {
  updatedAt?: number;
  consequence?: string;
}) {
  return (
    <View
      accessibilityRole="alert"
      className="flex-row items-center gap-2 rounded-card bg-warning-surface px-3 py-2"
    >
      <DecorIcon
        icon={WifiSlash}
        size={theme.icon.medium}
        color={theme.booking.color.scheduled}
      />
      <Text
        translate={false}
        className="min-w-0 flex-1 font-jakarta-semibold text-ink-primary type-caption"
      >
        {updatedAt
          ? copy('Offline, as of {{time}}. {{consequence}}', {
              time: manilaClock(new Date(updatedAt).toISOString()),
              consequence,
            })
          : copy('Offline. {{consequence}}', { consequence })}
      </Text>
    </View>
  );
}

/**
 * The one number the screen exists for. `amount` is null when the server has not returned a
 * total — that is shown as unavailable and never as zero.
 */
export function AmountHero({
  eyebrow,
  amount,
  meta,
  expanded,
  onToggle,
  onRefresh,
  compact = false,
  provider,
  lead,
  quoted,
  closed = false,
  children,
}: PropsWithChildren<{
  eyebrow: string;
  amount: string | null;
  meta: string;
  expanded: boolean;
  onToggle: () => void;
  onRefresh?: () => void;
  compact?: boolean;
  provider?: Provider;
  /** The line under the amount: "to the store's account", "at the counter". */
  lead?: string;
  /** The estimate the shopper was quoted, when the accepted amount differs from it. */
  quoted?: string | null;
  /** The window closed on screen: the amount is only what was due, not something to send. */
  closed?: boolean;
}>) {
  // Compact is for the receipt step, where the amount has already done its job of telling the
  // shopper what to send and now only has to stay checkable while they fill the form in. It is
  // the same information at a smaller size — nothing is dropped, so the breakdown still opens.
  //
  // Two rows rather than three columns: the eyebrow and the meta line are both wide enough to
  // wrap if a chip shares their row, and a wrapped eyebrow above a shrunken amount reads worse
  // than the tall card it is meant to save space over.
  if (compact)
    return (
      <View className="gap-3 rounded-panel border border-border bg-surface p-4">
        <View className="flex-row items-center gap-3">
          {provider && (
            <WalletMark provider={provider} size={theme.icon.large} />
          )}
          <View className="min-w-0 flex-1 gap-1">
            <Text className="font-jakarta-semibold text-metadata uppercase text-ink-secondary">
              {eyebrow}
            </Text>
            <Text
              selectable
              translate={false}
              className="font-jakarta-bold text-section-title tabular-nums text-ink-primary"
            >
              {amount === null ? 'Amount unavailable' : peso(amount)}
            </Text>
          </View>
        </View>
        {amount === null && onRefresh && (
          <AppButton
            label="Refresh booking status"
            variant="secondary"
            onPress={onRefresh}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${meta}. ${expanded ? 'Hide' : 'Show'} the charge breakdown.`}
          onPress={onToggle}
          className="min-h-target flex-row flex-wrap items-center justify-between gap-3 border-t border-border pt-3"
        >
          <Text
            translate={false}
            className="min-w-0 flex-shrink text-ink-secondary type-caption"
          >
            {meta}
          </Text>
          <View className="flex-row items-center gap-1">
            <Text className="font-jakarta-semibold text-label text-action-shopper">
              {expanded ? 'Hide breakdown' : 'See breakdown'}
            </Text>
            <DecorIcon
              icon={expanded ? CaretUp : CaretDown}
              color={theme.color.action.shopper}
            />
          </View>
        </Pressable>
        {expanded && <View className="gap-3">{children}</View>}
      </View>
    );
  const toggle = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`${meta}. ${expanded ? 'Hide' : 'Show'} what the amount is made of.`}
      onPress={onToggle}
      className="min-h-target flex-row items-center justify-center gap-1"
    >
      <Text className="font-jakarta-semibold text-action-shopper type-label">
        {amount === null
          ? 'What’s owed'
          : expanded
            ? 'Hide what’s in it'
            : copy('What’s in {{amount}}', { amount: peso(amount) })}
      </Text>
      <DecorIcon
        icon={expanded ? CaretUp : CaretDown}
        color={theme.color.action.shopper}
      />
    </Pressable>
  );
  return (
    <HungCard ring={provider ? 'peach' : 'reserved'}>
      <Text className="font-jakarta-bold text-ink-secondary type-label">
        {eyebrow}
      </Text>
      {amount === null ? (
        <View className="items-center gap-2">
          <Text className="font-jakarta-bold text-ink-primary type-section-title">
            Amount unavailable
          </Text>
          <Text className="text-center text-ink-secondary type-caption">
            The store has not returned a final total for this booking yet.
            Refresh before you transfer anything.
          </Text>
          {onRefresh && (
            <AppButton
              label="Refresh booking status"
              variant="secondary"
              onPress={onRefresh}
            />
          )}
        </View>
      ) : (
        <Text
          selectable
          translate={false}
          className={
            closed
              ? 'font-jakarta-bold text-ink-secondary type-screen-title'
              : 'text-ink-primary type-credit-count'
          }
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {peso(amount)}
        </Text>
      )}
      {quoted && amount !== null && !closed ? (
        <View className="flex-row flex-wrap items-center justify-center gap-1 rounded-pill bg-warning-surface px-3 py-1">
          <Text className="font-jakarta-semibold text-ink-primary type-metadata">
            Changed. You were quoted
          </Text>
          <Text
            translate={false}
            className="font-jakarta-semibold text-ink-secondary type-metadata"
            style={{ textDecorationLine: 'line-through' }}
          >
            {peso(quoted)}
          </Text>
        </View>
      ) : null}
      {lead ? (
        <View className="flex-row flex-wrap items-center justify-center gap-2">
          {provider && !closed ? <WalletMark provider={provider} /> : null}
          <Text translate={false} className="text-ink-secondary type-caption">
            {lead}
          </Text>
        </View>
      ) : null}
      {toggle}
      {expanded && <View className="w-full gap-3">{children}</View>}
    </HungCard>
  );
}

/**
 * Cash never merges into the digital total: it is a different obligation settled a different
 * way, and the design system forbids one blended "amount due".
 */
export function CashDueCard({ amount }: { amount: string }) {
  return (
    <View className="flex-row gap-3 rounded-panel bg-warning-surface p-4">
      <DecorIcon icon={Money} size={theme.icon.standard} />
      <View className="min-w-0 flex-1 gap-1">
        <Text className="font-jakarta-semibold text-label text-ink-primary">
          Also pay in cash at the store
        </Text>
        <Text
          selectable
          translate={false}
          className="font-jakarta-bold text-body-shopper tabular-nums text-ink-primary"
        >
          {peso(amount)}
        </Text>
        <Text className="text-ink-primary type-caption">
          This stays outstanding until you hand the cash over in person and the
          store owner confirms it. Do not include it in your transfer.
        </Text>
      </View>
    </View>
  );
}

/** Segmented switch, shown only when the booking really does owe two different wallets. */
export function ProviderTabs({
  providers,
  value,
  sent = [],
  amounts = {},
  onChange,
}: {
  providers: Provider[];
  value: Provider;
  /** Wallets whose receipt is already in review, so each tab says which transfer is still owed. */
  sent?: Provider[];
  /** What is still owed to each wallet, from the obligations. */
  amounts?: Partial<Record<Provider, string>>;
  onChange: (provider: Provider) => void;
}) {
  if (providers.length < 2) return null;
  return (
    <View accessibilityRole="radiogroup" className="flex-row gap-2">
      {providers.map((provider) => {
        const selected = provider === value;
        const done = sent.includes(provider);
        return (
          <Pressable
            key={provider}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`Pay with ${methodName(provider)}. ${done ? 'Receipt sent.' : 'Not paid yet.'}`}
            onPress={() => onChange(provider)}
            className={`min-h-target min-w-0 flex-1 gap-1 rounded-panel p-3 active:opacity-80 ${selected ? 'border-2 border-action-shopper bg-booking-walkSurface' : done ? 'border border-border-sand-edge bg-panel-shopper' : 'border border-border-sand-edge bg-surface'}`}
          >
            <View className="flex-row items-center gap-2">
              <WalletMark provider={provider} size={theme.icon.medium} />
              <Text className="font-jakarta-bold text-ink-primary type-label">
                {methodName(provider)}
              </Text>
            </View>
            {amounts[provider] ? (
              <Text
                translate={false}
                className="font-jakarta-extrabold text-ink-primary type-section-title"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {peso(amounts[provider]!)}
              </Text>
            ) : null}
            {done ? (
              <Stamp label="For checking" tone="hold" small />
            ) : sent.length > 0 ? (
              <Text className="font-jakarta-semibold text-ink-secondary type-metadata">
                Still to pay
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * CMP-03. The account number and its copy action are the payment path that always works; the
 * QR is an accelerator layered on top and never replaces them.
 */
export function PayToCard({
  booking,
  provider,
  receiver,
  qrUri,
  onCopy,
  onQrError,
  offline = false,
}: {
  booking: Booking;
  provider: Provider;
  receiver: Receiver;
  /** Copy, Show and the QR wait for a connection: the account may have changed. */
  offline?: boolean;
  /** Authenticated private-stream URL, when the acceptance snapshot carried a real QR. */
  qrUri?: ReturnType<typeof privateImage>;
  onCopy: (identifier: string) => void;
  onQrError: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = fontScale >= theme.layout.largeFontScale;
  const [revealed, setRevealed] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const size = Math.min(width - 88, 300);
  // Server-issued QR wins whenever one exists. The generated QR Ph payload is a fallback and
  // is gated off until it has been scanned by a real wallet — see `qrph.ts`.
  const generated =
    !qrUri && QR_PH_ENABLED
      ? buildQrPh(
          receiver.account_identifier,
          booking.store?.name ?? 'AbotSari store',
          booking.store?.city ?? 'PH',
        )
      : null;
  const shown = revealed
    ? receiver.account_identifier
    : receiver.masked_identifier;
  return (
    <View className="gap-3 rounded-panel border-frame border-border-sand-edge bg-surface p-4">
      <View className="flex-row items-center gap-2">
        <WalletMark provider={provider} />
        <Text className="font-jakarta-bold text-ink-primary type-section-title">
          The store’s account
        </Text>
      </View>
      <View className="gap-1">
        <Text className="text-ink-secondary type-caption">
          {`${methodName(provider)} number`}
        </Text>
        <Text
          selectable
          translate={false}
          className="font-jakarta-bold text-body-shopper tabular-nums text-ink-primary"
        >
          {shown}
        </Text>
      </View>
      {/* `flex-1` pins both buttons to one row, so flex-wrap alone never rescues them. At 200%
          neither label fits half a 320pt row, so the pair stacks instead — the same fontScale
          threshold Choice and AmountRow already switch on. */}
      <View className={stacked ? 'gap-2' : 'flex-row gap-2'}>
        <View className={stacked ? '' : 'min-w-0 flex-1'}>
          <AppButton
            label="Copy"
            accessibilityLabel="Copy account number"
            variant="secondary"
            size="compact"
            icon={Copy}
            disabled={offline}
            onPress={() => onCopy(receiver.account_identifier)}
          />
        </View>
        <View className={stacked ? '' : 'min-w-0 flex-1'}>
          <AppButton
            label={revealed ? 'Hide' : 'Show'}
            accessibilityLabel={
              revealed
                ? 'Hide the full account number'
                : 'Show the full account number'
            }
            variant="secondary"
            size="compact"
            icon={revealed ? EyeSlash : Eye}
            disabled={offline}
            onPress={() => setRevealed((open) => !open)}
          />
        </View>
      </View>
      {offline && !(qrUri || generated) ? (
        <Text className="text-ink-secondary type-caption">
          Reconnect to see the latest account before you copy it.
        </Text>
      ) : null}
      {receiver.payment_instructions ? (
        <Text translate={false} className="text-ink-primary type-caption">
          {receiver.payment_instructions}
        </Text>
      ) : null}
      {(qrUri || generated) && (
        <View className="items-center gap-3 border-t border-border pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${methodName(provider)} payment QR code for this booking. Open a larger view.`}
            accessibilityState={{ disabled: offline }}
            disabled={offline}
            onPress={() => setEnlarged(true)}
            className="rounded-panel bg-surface p-3"
          >
            {qrUri ? (
              <Image
                source={qrUri}
                style={{ width: size, height: size }}
                resizeMode="contain"
                onError={onQrError}
              />
            ) : (
              <QRCode value={generated!} size={size} quietZone={16} />
            )}
          </Pressable>
          <Text className="text-ink-secondary type-caption">
            {offline
              ? 'Reconnect to see the latest account before you copy it.'
              : 'Scan it from your wallet app, or send to the number. Tap to enlarge.'}
          </Text>
        </View>
      )}
      <Modal
        visible={enlarged}
        transparent
        animationType="fade"
        onRequestClose={() => setEnlarged(false)}
      >
        <View
          className="flex-1 items-center justify-center gap-6 p-6"
          style={{ backgroundColor: theme.color.overlay.scrim }}
        >
          <View className="items-center gap-3 rounded-panel bg-surface p-6">
            {qrUri ? (
              <Image
                source={qrUri}
                style={{ width: size, height: size }}
                resizeMode="contain"
                accessibilityLabel="Enlarged store payment QR code"
                onError={onQrError}
              />
            ) : generated ? (
              <QRCode value={generated} size={size} quietZone={16} />
            ) : null}
            <Text
              selectable
              translate={false}
              className="font-jakarta-bold text-body-shopper tabular-nums text-ink-primary"
            >
              {receiver.account_identifier}
            </Text>
          </View>
          {/* Swipe-back must never be the only way out of a sheet or overlay. */}
          <AppButton label="Close" onPress={() => setEnlarged(false)} />
        </View>
      </Modal>
    </View>
  );
}

/** Backend attempt status -> shopper-facing label, tone and icon, in one place. */
export const evidenceStates: Record<
  string,
  {
    label: string;
    surface: string;
    text: string;
    icon: ComponentType<IconProps>;
    /** The same meaning at badge scale, for the compact evidence strip on the status screen. */
    chip: ChipTone;
  }
> = {
  submitted: {
    label: 'For verification',
    surface: 'bg-warning-surface',
    text: 'text-warning-foreground',
    icon: Clock,
    chip: 'warning',
  },
  cash_due: {
    label: 'Cash outstanding',
    surface: 'bg-warning-surface',
    text: 'text-warning-foreground',
    icon: Money,
    chip: 'warning',
  },
  pending: {
    label: 'Recorded',
    surface: 'bg-booking-muted',
    text: 'text-ink-primary',
    icon: Clock,
    chip: 'neutral',
  },
  confirmed: {
    label: 'Paid',
    surface: 'bg-success-surface',
    text: 'text-success-foreground',
    icon: CheckCircle,
    chip: 'success',
  },
  rejected: {
    label: 'Rejected',
    surface: 'bg-danger-surface',
    text: 'text-danger-foreground',
    icon: XCircle,
    chip: 'danger',
  },
};
// An unrecognised status is neutral and asks for a refresh. It must never read as success.
export const unknownEvidenceState = {
  label: 'Status unavailable',
  surface: 'bg-booking-muted',
  text: 'text-ink-primary',
  icon: WarningCircle,
  chip: 'neutral' as ChipTone,
};

/**
 * Replaces the pay panel once evidence exists. "For verification" is deliberately a pending
 * treatment, not a success one — the owner has not confirmed anything yet.
 */
export function EvidenceStatusPanel({
  payment,
  stillDue,
  store,
  proofUri,
  onResubmit,
}: {
  payment: Payment;
  stillDue?: string;
  /** The store's name, for who rejected it. */
  store?: string;
  /** Authenticated stream of the screenshot that was sent, when there is one. */
  proofUri?: ReturnType<typeof privateImage>;
  onResubmit?: () => void;
}) {
  const state = evidenceStates[payment.status] ?? unknownEvidenceState;
  const rejected = payment.status === 'rejected';
  const [viewing, setViewing] = useState(false);
  const stamp =
    payment.status === 'submitted'
      ? ({ label: 'For checking', tone: 'hold' } as const)
      : rejected
        ? ({ label: 'Rejected', tone: 'bad' } as const)
        : payment.status === 'confirmed'
          ? ({ label: 'Paid', tone: 'ok' } as const)
          : null;
  return (
    <View className="gap-3">
      <View
        className="gap-3 rounded-t-card bg-surface px-4 pb-5 pt-4"
        style={{ boxShadow: theme.shadow.pinnedNote }}
      >
        <View className="flex-row flex-wrap items-start justify-between gap-2">
          <Text
            accessibilityRole="header"
            className="font-jakarta-bold text-ink-primary type-section-title"
          >
            {copy('Your {{wallet}} receipt', {
              wallet: methodName(payment.payment_method),
            })}
          </Text>
          {stamp ? (
            <View accessible accessibilityLabel={state.label}>
              <Stamp label={stamp.label} tone={stamp.tone} />
            </View>
          ) : (
            <Text className={`font-jakarta-bold type-label ${state.text}`}>
              {state.label}
            </Text>
          )}
        </View>
        <View className="gap-1">
          <Text className="font-jakarta-semibold text-ink-secondary type-metadata">
            You sent
          </Text>
          <Text
            selectable
            translate={false}
            className="font-jakarta-bold text-ink-primary type-money-tabular"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(payment.submitted_amount)}
          </Text>
        </View>
        <View className="gap-2 border-t-2 border-dashed border-border-progress-idle pt-3">
          <Line
            label="Reference"
            value={
              payment.external_reference ||
              (payment.proof_available ? 'Screenshot only' : 'Not provided')
            }
          />
          <Line label="Sent" value={philippineTime(payment.submitted_at)} />
        </View>
        {payment.proof_available && proofUri ? (
          <View className="items-start">
            <AppButton
              label="View the receipt you sent"
              variant="ghost"
              size="compact"
              icon={ImageSquare}
              onPress={() => setViewing(true)}
            />
          </View>
        ) : null}
      </View>
      {rejected ? (
        <View
          className="gap-2 rounded-card bg-danger-surface px-4 pb-4 pt-3"
          style={{ transform: [{ rotate: '-0.6deg' }] }}
        >
          <Text className="font-jakarta-bold text-danger-ink type-label">
            Why the store rejected it
          </Text>
          <Text
            translate={false}
            className="text-ink-primary type-body-shopper"
          >
            {payment.rejection_reason
              ? `“${payment.rejection_reason}”`
              : 'The store owner did not record a reason.'}
          </Text>
          {payment.rejected_at ? (
            <Text translate={false} className="text-ink-secondary type-caption">
              {copy('{{store}}, {{time}}', {
                store: store ?? copy('The store'),
                time: manilaClock(payment.rejected_at),
              })}
            </Text>
          ) : null}
          <AmountRow label="Expected" amount={payment.expected_amount} />
          {stillDue ? (
            <AmountRow label="Still due" amount={stillDue} strong />
          ) : null}
        </View>
      ) : payment.status === 'submitted' ? (
        <Text className="text-ink-secondary type-caption">
          {copy(
            'The store checks this in their own {{wallet}}. Your booking starts only when they confirm it.',
            { wallet: methodName(payment.payment_method) },
          )}
        </Text>
      ) : null}
      {rejected && onResubmit ? (
        <AppButton label="Send a new receipt" onPress={onResubmit} />
      ) : null}
      <Modal
        visible={viewing}
        transparent
        animationType="fade"
        onRequestClose={() => setViewing(false)}
      >
        <View
          className="flex-1 items-center justify-center gap-6 p-6"
          style={{ backgroundColor: theme.color.overlay.scrim }}
        >
          {proofUri ? (
            <Image
              source={proofUri}
              accessibilityLabel="The receipt you sent"
              style={{ width: '100%', height: theme.layout.mapPicker }}
              resizeMode="contain"
            />
          ) : null}
          <AppButton label="Close" onPress={() => setViewing(false)} />
        </View>
      </Modal>
    </View>
  );
}

/** Collapsed section wrapper, so supporting detail stops competing with the payment task. */
export function Disclosure({
  title,
  summary,
  children,
}: PropsWithChildren<{ title: string; summary?: string }>) {
  const [open, setOpen] = useState(false);
  return (
    <View className="gap-3">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}. ${open ? 'Collapse' : 'Expand'}.`}
        onPress={() => setOpen((value) => !value)}
        className="min-h-target flex-row items-center justify-between gap-3 rounded-panel border border-action-shopper bg-surface px-4"
      >
        <View className="min-w-0 flex-1 gap-1">
          <Text className="font-jakarta-semibold text-label text-ink-primary">
            {title}
          </Text>
          {!!summary && (
            <Text translate={false} className="text-ink-secondary type-caption">
              {summary}
            </Text>
          )}
        </View>
        <DecorIcon
          icon={open ? CaretUp : CaretDown}
          color={theme.color.action.shopper}
        />
      </Pressable>
      {open && <View className="gap-3">{children}</View>}
    </View>
  );
}

/** CMP-04. Photo first: the receipt is the thing most shoppers came to this screen to add. */
export function ProofDropzone({
  proof,
  onChoose,
  onRemove,
}: {
  proof?: { uri: string; name: string; type: string };
  onChoose: () => void;
  onRemove: () => void;
}) {
  if (!proof)
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a receipt screenshot from your camera or gallery"
        onPress={onChoose}
        className="h-multiline-max items-center justify-center gap-2 rounded-panel border-focus border-border bg-surface p-4"
        style={{ borderStyle: 'dashed' }}
      >
        <DecorIcon
          icon={ImageSquare}
          size={theme.icon.large}
          color={theme.color.action.shopper}
        />
        <Text className="font-jakarta-semibold text-label text-ink-primary">
          Add your receipt screenshot
        </Text>
        <Text className="text-center text-ink-secondary type-caption">
          From your camera or gallery. JPG, PNG or WebP, up to 5 MB.
        </Text>
      </Pressable>
    );
  return (
    <View className="gap-3 rounded-panel border border-border bg-surface p-4">
      <Image
        source={{ uri: proof.uri }}
        accessibilityLabel="Selected payment proof"
        style={{ width: '100%', height: theme.layout.multilineMaxHeight }}
        resizeMode="contain"
      />
      <View className="flex-row flex-wrap gap-2">
        <View className="min-w-0 flex-1">
          <AppButton
            label="Replace"
            variant="secondary"
            size="compact"
            onPress={onChoose}
          />
        </View>
        <View className="min-w-0 flex-1">
          <AppButton
            label="Remove"
            variant="ghost"
            size="compact"
            tone="danger"
            onPress={onRemove}
          />
        </View>
      </View>
    </View>
  );
}

/** What each charge is called, by its server type. */
export const obligationLabels: Record<string, string> = {
  service_fee: 'Service fee',
  cod_principal: 'COD amount',
  cod_conversion_fee: 'COD cash-conversion fee',
  deferred_cod_reimbursement: 'Deferred COD reimbursement',
  deferred_cod_premium: 'Deferred COD premium',
  adjustment: 'Adjustment',
};
/**
 * The split is only a question when the transfer cannot answer it. One charge has no degrees of
 * freedom, and a transfer that covers every charge allocates itself — both render nothing. The
 * editor appears exactly when the entered amount stops covering the charges, which is the only
 * case where the shopper has something to decide and the only way back from a short transfer.
 *
 * ponytail: no proportional pre-fill. If partial payments become common, seed the fields here
 * instead of making the shopper do the arithmetic.
 */
export function AllocationSummary({
  booking,
  obligations,
  allocations,
  amount,
  onChange,
}: {
  booking: Booking;
  obligations: Obligation[];
  allocations: Record<number, string>;
  amount: string;
  onChange: (id: number, value: string) => void;
}) {
  const outstanding = obligations.reduce(
    (sum, o) => sum + safeCents(o.outstanding_amount),
    0,
  );
  const allocated = obligations.reduce(
    (sum, o) => sum + safeCents(allocations[o.id] ?? '0'),
    0,
  );
  const covered = safeCents(amount) >= outstanding && allocated === outstanding;
  if (obligations.length < 2 || covered) return null;
  const label = (o: Obligation) => {
    const parcel = o.parcel_id
      ? ` · parcel ${booking.parcels?.find((p) => p.id === o.parcel_id)?.position ?? ''}`
      : '';
    return `${obligationLabels[o.type] ?? 'Other charge'}${parcel}`;
  };
  return (
    <View className="gap-3 rounded-panel bg-warning-surface p-4">
      <Text
        accessibilityRole="header"
        className="font-jakarta-semibold text-label text-ink-primary"
      >
        Which charges does this cover?
      </Text>
      <Text className="text-ink-primary type-caption">
        {`Your transfer doesn’t cover every charge, so say how to split it. ${peso(decimal(allocated))} of ${peso(decimal(outstanding))} owed is split so far.`}
      </Text>
      {obligations.map((o) => (
        <FormField
          key={o.id}
          label={`${label(o)} (up to ${peso(o.outstanding_amount)})`}
          value={allocations[o.id]}
          keyboardType="decimal-pad"
          onChangeText={(value) => onChange(o.id, value)}
        />
      ))}
      <Text className="text-ink-primary type-caption">
        If you sent too much, we check it and may refund the extra separately.
      </Text>
    </View>
  );
}
