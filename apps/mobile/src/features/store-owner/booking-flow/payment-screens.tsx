import type { UseQueryResult } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  ArrowCounterClockwise,
  CheckCircle,
  Clock,
  Copy,
  ImageSquare,
  Info,
  MagnifyingGlass,
  Package,
  Wallet,
  WarningCircle,
  XCircle,
} from 'phosphor-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, type TextInput, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { FormField } from '@/components/ui/form-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { ParcelBox, TapedSlip } from '@/features/booking/booking-line';
import { copyText } from '@/features/booking/booking-native';
import { DecorIcon, WalletMark } from '@/features/booking/booking-ui';
import {
  decimal,
  methodName,
  peso,
  varianceNames,
} from '@/features/booking/draft';
import { isWallet } from '@/features/booking/wallets';
import { copy } from '@/i18n/copy';
import { privateImage, useAuthToken } from '@/lib/private-image';
import { warn } from '@/stores/alert-store';
import { decide } from '@/stores/decision-store';
import { theme } from '@/theme/tokens';
import { OwnerOnly, backTo } from '../application-ui';
import { Resibo } from '../earnings/earnings-ui';
import {
  Clipboard,
  CornerStamp,
  ResiboGroup,
  ResiboTotal,
  SplitBar,
  type Turn,
} from '../journey/journey-kit';
import { PhotoViewer } from '@/components/ui/photo-viewer';
import { useOwnerBooking, type OwnerBooking } from '../scan/scan-api';
import { Actions, clock, TickRow } from '../scan/scan-ui';
import { FeeLines, Heading } from './booking-screen';
import {
  centsOf,
  flowApi,
  useOwnerReference,
  type OwnerReference,
} from './flow-api';
import { confirmedCents } from './flow-state';
import { chipText, ReasonChips } from './decision-screens';
import {
  bookingPath,
  Callout,
  firstName,
  FlowPage,
  GateReason,
  LookBanner,
  paymentPath,
  Steps,
  toBookings,
  type MoneyRow,
} from './flow-ui';
import { stillDue } from './money';
import { payClock } from './turns';
import { recheckReference } from './recheck';
import { useFlowMutation } from './use-flow-mutation';
import { useKeepTyped } from './use-keep-typed';

type Pair = { b: OwnerBooking; r: OwnerReference };

/** The booking and the payment under review, read together, so the page waits for both. */
function usePair() {
  const params = useLocalSearchParams<{ booking: string; reference: string }>();
  const id = Number(params.booking);
  const ref = Number(params.reference);
  const booking = useOwnerBooking(id);
  const reference = useOwnerReference(ref);
  const both = {
    data:
      booking.data && reference.data
        ? { b: booking.data, r: reference.data }
        : undefined,
    error: booking.error ?? reference.error,
    isRefetchError: booking.isRefetchError || reference.isRefetchError,
    dataUpdatedAt: Math.min(booking.dataUpdatedAt, reference.dataUpdatedAt),
    refetch: () => Promise.all([booking.refetch(), reference.refetch()]),
  } as unknown as UseQueryResult<Pair, Error>;
  return { id, ref, booking, reference, both };
}

/** While the owner reviews, the shopper's deadline is paused; the band says so instead of counting. */
const reviewTurn = (b: OwnerBooking): Turn =>
  b.payment_review_state?.is_paused
    ? {
        tone: 'neutral',
        title: 'Deadline paused',
        line: 'While you check the proof',
      }
    : { tone: 'act', title: 'Check the proof', clock: payClock(b) };
/** The store's receiving account for this wallet: the server's snapshot, taken when the booking was accepted. */
const receiver = (b: OwnerBooking, method: string) =>
  b.payment_receiver_instructions?.find((r) => r.provider === method);
const lastFour = (value: string | null | undefined) =>
  value ? value.replace(/\D/g, '').slice(-4) : '';
/** "0921 1234 5678": a long reference in groups of four, so it can be read against the wallet. */
const grouped = (value: string) =>
  value.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');

/** What a payment pays for, by obligation type, from the booking's own obligations for that wallet. */
function covers(b: OwnerBooking, method: string): MoneyRow[] {
  const names: Record<string, string> = {
    service_fee: (b.parcels?.length ?? 0) > 1 ? 'Parcel fees' : 'Parcel fee',
    cod_principal: 'COD funding',
    cod_conversion_fee: 'Conversion fee',
  };
  const totals = new Map<string, number>();
  for (const o of b.payment_obligations ?? []) {
    if (
      o.direction !== 'inbound' ||
      o.due_stage !== 'activation' ||
      o.payment_method !== method
    )
      continue;
    const label = names[o.type] ?? 'Other charges';
    totals.set(label, (totals.get(label) ?? 0) + centsOf(o.amount));
  }
  return [...totals].map(([label, amount]) => ({
    label,
    value: peso(decimal(amount)),
  }));
}

/** A reviewed payment has nothing left to do here: the booking page shows where it landed. */
const reviewed = (r: OwnerReference | undefined) =>
  !!r && r.status !== 'submitted';

// --- proof-review, payments-wallet-match, proof-review-bea ---

export function ProofScreen() {
  const { id, ref, both, reference } = usePair();
  const [matched, setMatched] = useState(false);
  if (reviewed(reference.data)) return <Redirect href={bookingPath(id)} />;
  return (
    <OwnerOnly>
      <FlowPage
        title="Verify payment"
        onBack={backTo('/store-owner/bookings')}
        query={both}
        needs="Verifying"
        journey={({ b }) => ({ booking: b, turn: reviewTurn(b) })}
      >
        {({ b, r }, online) => {
          const method = methodName(r.payment_method);
          return (
            <>
              {!b.payment_review_state?.is_paused && b.payment_deadline_at ? (
                <InlineNotice
                  tone="warning"
                  message={copy(
                    'Payment deadline {{time}}. It keeps running until every payment is in.',
                    { time: clock(b.payment_deadline_at) },
                  )}
                />
              ) : null}
              <MatchCard b={b} r={r} />
              <ProofShot b={b} r={r} />
              <Resibo
                title="What this covers"
                sub={copy('#{{id}}', { id: b.id })}
              >
                <ResiboGroup label="Into your account" icon={Wallet} first>
                  <FeeLines rows={covers(b, r.payment_method)} />
                  <ResiboTotal
                    label="Total payment"
                    value={peso(r.expected_amount)}
                  />
                </ResiboGroup>
              </Resibo>
              <Clipboard
                head={
                  !r.external_reference
                    ? 'A screenshot alone isn’t confirmation'
                    : !r.proof_available
                      ? 'A reference alone isn’t confirmation'
                      : 'Check your app, not just the screenshot'
                }
                all={matched}
              >
                <TickRow
                  lead={copy('I matched this transfer in my {{method}} app.', {
                    method,
                  })}
                  checked={matched}
                  onToggle={() => setMatched((m) => !m)}
                />
              </Clipboard>
              <View className="gap-3 pb-2">
                <GateReason
                  text={
                    !online
                      ? 'Reconnect to verify this payment.'
                      : matched
                        ? null
                        : copy('Tick the box after checking {{method}}.', {
                            method,
                          })
                  }
                />
                <AppButton
                  label="Confirm wallet receipt"
                  actor="store-owner"
                  icon={CheckCircle}
                  arrow
                  disabled={!online || !matched}
                  onPress={() => router.push(`${paymentPath(id, ref)}/confirm`)}
                />
                <AppButton
                  label="Request corrected proof"
                  actor="store-owner"
                  variant="secondary"
                  icon={ArrowCounterClockwise}
                  disabled={!online}
                  onPress={() =>
                    router.push(`${paymentPath(id, ref)}/correction`)
                  }
                />
                <AppButton
                  label={copy('Not in my {{method}}?', { method })}
                  actor="store-owner"
                  variant="ghost"
                  icon={MagnifyingGlass}
                  onPress={() =>
                    router.push(`${paymentPath(id, ref)}/wrong-account`)
                  }
                />
              </View>
            </>
          );
        }}
      </FlowPage>
    </OwnerOnly>
  );
}

/** A numbered row of the match slip: peach while it's to check, clay when the owner found it wrong. */
function MatchRow({
  n,
  bad = false,
  trailing,
  children,
}: {
  n: number;
  bad?: boolean;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-3 border-t border-border px-4 py-3">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className={`h-8 w-8 items-center justify-center rounded-pill ${bad ? 'bg-danger-foreground' : 'bg-accent-peach'}`}
      >
        <Text
          className={`font-jakarta-extrabold type-caption ${bad ? 'text-ink-action' : 'text-decor-onCoin'}`}
        >
          {bad ? '!' : String(n)}
        </Text>
      </View>
      <View className="min-w-0 flex-1 gap-1">{children}</View>
      {trailing}
    </View>
  );
}

/**
 * The match slip: a wallet-receipt head (the wallet's own tile, what was sent, when), a perforated
 * tear, then the three things the owner finds in the wallet app. `bad` is the owner's own finding
 * that the transfer didn't reach their account, never a system detection.
 */
function MatchCard({ b, r, bad = false }: Pair & { bad?: boolean }) {
  const method = methodName(r.payment_method);
  const account = receiver(b, r.payment_method);
  const exact = r.variance_classification === 'exact';
  const ref = r.external_reference;
  const sent = !ref
    ? 'a screenshot only'
    : !r.proof_available
      ? 'a reference number only'
      : 'a screenshot and a reference';
  return (
    <View
      testID="match-slip"
      className="rounded-panel bg-surface"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      <View className="flex-row items-center gap-3 rounded-t-panel border-b-2 border-dashed border-border-add-edge bg-panel-owner px-4 pb-4 pt-3">
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="h-12 w-12 items-center justify-center rounded-card border-focus border-accent-peach bg-surface"
        >
          {isWallet(r.payment_method) ? (
            <WalletMark provider={r.payment_method} size={theme.space[8]} />
          ) : (
            <DecorIcon icon={Wallet} />
          )}
        </View>
        <View className="min-w-0 flex-1">
          <Text
            accessibilityRole="header"
            className="font-jakarta-extrabold text-card-title text-ink-primary"
          >
            {copy('Find it in your {{method}}', { method })}
          </Text>
          <Text translate={false} className="text-ink-secondary type-caption">
            {copy('{{name}} sent {{what}}', { name: firstName(b), what: sent })}
          </Text>
        </View>
        <View className="flex-row items-center gap-1 self-start rounded-pill border border-border-sand-edge bg-surface px-2 py-1">
          <DecorIcon icon={Clock} size={theme.icon.small} />
          <Text
            translate={false}
            className="font-jakarta-bold text-ink-primary type-metadata"
          >
            {clock(r.submitted_at)}
          </Text>
        </View>
        {(['left', 'right'] as const).map((side) => (
          <View
            key={side}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            className="absolute -bottom-3 h-6 w-6 rounded-pill bg-canvas"
            style={{ [side]: -theme.space[3] }}
          />
        ))}
      </View>
      <View className="h-2" />
      <MatchRow n={1}>
        <Text className="text-ink-secondary type-metadata">
          {exact ? 'Expected amount' : 'Amount sent'}
        </Text>
        <View className="flex-row flex-wrap items-center gap-2">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-verification-code text-ink-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {peso(r.submitted_amount)}
          </Text>
          <View
            className={`flex-row items-center gap-1 rounded-pill px-2 py-1 ${exact ? 'bg-sand-well' : 'bg-danger-surface'}`}
          >
            <DecorIcon
              icon={exact ? CheckCircle : WarningCircle}
              size={theme.icon.small}
              color={
                exact
                  ? theme.color.text.primary
                  : theme.color.status.danger.foreground
              }
            />
            <Text
              className={`font-jakarta-bold text-metadata ${exact ? 'text-ink-primary' : 'text-danger-foreground'}`}
            >
              {exact
                ? 'Exact amount'
                : copy('{{direction}} {{amount}}', {
                    direction:
                      varianceNames[r.variance_classification] ?? 'Differs by',
                    amount: peso(decimal(centsOf(r.variance_amount))),
                  })}
            </Text>
          </View>
        </View>
        {!exact && (
          <Text translate={false} className="text-ink-secondary type-caption">
            {copy('Expected {{amount}}', { amount: peso(r.expected_amount) })}
          </Text>
        )}
      </MatchRow>
      <MatchRow
        n={2}
        trailing={
          ref ? (
            <AppButton
              label="Copy"
              actor="store-owner"
              variant="sand"
              size="compact"
              icon={Copy}
              accessibilityLabel="Copy the reference number"
              onPress={() =>
                void copyText(ref, 'reference number')
                  .then(() => warn('Reference copied'))
                  .catch((e: Error) => warn(e.message, { sticky: true }))
              }
            />
          ) : null
        }
      >
        <Text className="text-ink-secondary type-metadata">Reference</Text>
        {ref ? (
          <Text
            translate={false}
            selectable
            className="font-jakarta-bold text-card-title text-ink-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {grouped(ref).slice(0, -lastFour(ref).length || undefined)}
            <Text className="font-jakarta-extrabold text-verification-code text-ink-owner">
              {lastFour(ref) || grouped(ref)}
            </Text>
          </Text>
        ) : (
          <>
            <Text className="font-jakarta-bold text-card-title text-ink-primary">
              No reference sent
            </Text>
            <Text className="text-ink-secondary type-metadata">
              Find the transfer by the screenshot below.
            </Text>
          </>
        )}
      </MatchRow>
      <MatchRow n={3} bad={bad}>
        <Text className="text-ink-secondary type-metadata">Sent to</Text>
        <Text
          translate={false}
          className="font-jakarta-bold text-card-title text-ink-primary"
        >
          {account
            ? copy('{{method}} •••• {{last}}', {
                method,
                last: lastFour(account.masked_identifier),
              })
            : copy('Your {{method}} account', { method })}
        </Text>
        <Text
          className={`type-metadata ${bad ? 'text-danger-ink' : 'text-ink-secondary'}`}
        >
          {bad
            ? 'You checked: it didn’t reach this account.'
            : copy('Your {{method}} receiving account', { method })}
        </Text>
      </MatchRow>
      <View className="flex-row items-center gap-2 rounded-b-panel bg-canvas px-4 py-3">
        <DecorIcon icon={CheckCircle} size={theme.icon.small} />
        <Text className="min-w-0 flex-1 text-ink-secondary type-caption">
          Match all three before you confirm
        </Text>
      </View>
    </View>
  );
}

/** The real proof, a private file: a lazy thumbnail, full size only on tap, never a public URL. */
function ProofShot({ b, r }: Pair) {
  const token = useAuthToken();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const name = firstName(b);
  if (!r.proof_available)
    return (
      <View className="items-center gap-2 self-center rounded-card border-focus border-dashed border-border-add-edge bg-canvas px-6 py-8">
        <DecorIcon icon={ImageSquare} size={theme.icon.large} />
        <Text className="font-jakarta-bold text-ink-primary type-caption">
          No screenshot sent
        </Text>
        <Text className="text-center text-ink-secondary type-caption">
          Match the amount and reference in your wallet app.
        </Text>
      </View>
    );
  const source = token
    ? privateImage(`/store-owner/payment-references/${r.id}/proof`, token)
    : undefined;
  const alt = copy('{{name}}’s payment screenshot for {{amount}}', {
    name,
    amount: peso(r.submitted_amount),
  });
  if (failed)
    return (
      <InlineNotice
        tone="danger"
        message="Couldn’t load the screenshot. Match the amount and reference in your wallet app, or refresh later."
      />
    );
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={copy('{{alt}}. Open it full screen.', { alt })}
        onPress={() => setOpen(true)}
        className="gap-3 self-center rounded-control bg-surface p-3 pb-4 active:opacity-80"
        style={{
          width: theme.layout.stallWidth,
          boxShadow: theme.shadow.pinnedNote,
          transform: [{ rotate: '1.5deg' }],
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute -top-3 h-6 w-6 self-center rounded-pill border-focus border-action-ownerPressed bg-action-owner"
        />
        <View
          className="items-center overflow-hidden rounded-control bg-photo-well"
          style={{ height: theme.layout.mapHeaderCompact }}
        >
          {source && (
            <Image
              source={source}
              resizeMode="contain"
              onError={() => setFailed(true)}
              style={{ width: '100%', height: theme.layout.mapHeaderCompact }}
            />
          )}
        </View>
        <View className="flex-row items-center gap-3">
          <View className="min-w-0 flex-1 items-center">
            <Text className="text-center font-jakarta-bold text-ink-primary type-caption">
              {copy('{{name}}’s screenshot', { name })}
            </Text>
            <Text className="text-center text-ink-secondary type-metadata">
              Tap to view it full screen and compare.
            </Text>
          </View>
        </View>
      </Pressable>
      <PhotoViewer
        source={source}
        alt={alt}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

// --- payment-wrong-account: the owner's own finding, never a system detection ---

export function WrongAccountScreen() {
  const { id, ref, both, reference } = usePair();
  if (reviewed(reference.data)) return <Redirect href={bookingPath(id)} />;
  return (
    <OwnerOnly>
      <FlowPage
        title="Wrong recipient account"
        onBack={backTo(paymentPath(id, ref))}
        query={both}
        needs="This step"
        journey={({ b }) => ({
          booking: b,
          turn: {
            tone: 'act',
            title: 'Not in your account',
            line: 'Ask for a correction',
          },
        })}
        footer={(_, online) => (
          <Actions
            primary={{
              label: 'Request corrected proof',
              icon: ArrowCounterClockwise,
              disabled: !online,
              onPress: () =>
                router.push(
                  `${paymentPath(id, ref)}/correction?reason=wrong-account`,
                ),
            }}
            secondary={{ label: 'Back to payments', onPress: toBookings }}
          />
        )}
      >
        {({ b, r }) => {
          const method = methodName(r.payment_method);
          const due = stillDue(b);
          const confirmed = confirmedCents(b);
          const last = (b.payment_review_state?.rejected_attempts ?? 0) > 0;
          return (
            <>
              <MatchCard b={b} r={r} bad />
              <View className="gap-3 rounded-panel border border-border bg-surface p-4">
                <View className="flex-row flex-wrap items-baseline justify-between gap-2">
                  <Text className="font-jakarta-extrabold text-card-title text-ink-primary">
                    Still due · Not active
                  </Text>
                  <Text
                    translate={false}
                    className="font-jakarta-extrabold text-ink-primary type-display"
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {peso(decimal(due.cents))}
                  </Text>
                </View>
                <SplitBar
                  confirmed={confirmed}
                  due={due.cents}
                  rows={[
                    {
                      label: 'Confirmed',
                      value: peso(decimal(confirmed)),
                      swatch: 'ink',
                    },
                    {
                      label: 'Still due',
                      value: peso(decimal(due.cents)),
                      swatch: 'due',
                    },
                  ]}
                />
              </View>
              <Text className="text-ink-secondary type-caption">
                {copy(
                  'This transfer doesn’t match your store’s receiving account in {{method}}.',
                  { method },
                )}
              </Text>
              <Steps
                title="What happens next"
                items={
                  last
                    ? [
                        {
                          title: 'This was already the corrected proof',
                          body: 'Rejecting it now cancels the booking.',
                        },
                      ]
                    : [
                        {
                          title: 'Request a corrected proof',
                          body: copy(
                            '{{name}} gets one correction window to send a new one.',
                            { name: firstName(b) },
                          ),
                        },
                        {
                          title: 'Check it the same way',
                          body: copy(
                            'Match the amount, reference, and account in {{method}}.',
                            { method },
                          ),
                        },
                      ]
                }
                last={
                  last
                    ? undefined
                    : {
                        title: 'If it’s wrong again',
                        body: 'Rejecting the corrected proof cancels the booking.',
                      }
                }
              />
            </>
          );
        }}
      </FlowPage>
    </OwnerOnly>
  );
}

// --- payment-confirm, payment-confirm-bea ---

export function ConfirmScreen() {
  const { id, ref, both, reference } = usePair();
  const confirm = useFlowMutation({
    scope: 'confirm',
    run: (key) => flowApi.confirm(ref, key),
    recheck: recheckReference(reference),
    // The proof page sees the payment reviewed and hands over to the booking page.
    onLanded: () => router.dismissTo(paymentPath(id, ref)),
  });
  if (reviewed(reference.data) && confirm.look.kind === 'ready')
    return <Redirect href={bookingPath(id)} />;
  return (
    <OwnerOnly>
      <FlowPage
        title="Confirm receipt?"
        onBack={backTo(paymentPath(id, ref))}
        query={both}
        needs="Confirming"
        journey={({ b }) => ({ booking: b, turn: reviewTurn(b) })}
        footer={({ b, r }, online) => {
          const activates = stillDue(b).cents === centsOf(r.expected_amount);
          return (
            <View className="gap-3">
              <AppButton
                label={
                  confirm.pending
                    ? 'Confirming payment…'
                    : activates
                      ? 'Confirm & activate booking'
                      : 'Confirm this payment'
                }
                actor="store-owner"
                icon={CheckCircle}
                loading={confirm.pending}
                disabled={!online || confirm.blocked}
                onPress={confirm.submit}
              />
              <AppButton
                label="Back to proof"
                actor="store-owner"
                variant="secondary"
                disabled={confirm.pending}
                onPress={backTo(paymentPath(id, ref))}
              />
            </View>
          );
        }}
      >
        {({ b, r }) => {
          const method = methodName(r.payment_method);
          // A reference the store already confirmed elsewhere: the server's own words name the
          // rule, these name the way out (returning the proof for a correction).
          const shown = confirm.look;
          const reused =
            shown.kind === 'refused' &&
            shown.code === 'PAYMENT_REFERENCE_DUPLICATE';
          const left = stillDue(b).cents - centsOf(r.expected_amount);
          const count = b.parcels?.length ?? 0;
          return (
            <>
              <LookBanner
                look={
                  shown.kind === 'refused' && reused
                    ? {
                        ...shown,
                        message: copy(
                          'Another {{method}} payment to your store was already confirmed with this reference, so this one can’t count. Go back to the proof and ask for a correction.',
                          { method },
                        ),
                      }
                    : shown
                }
                refusedTitle={
                  reused
                    ? 'This reference was already used'
                    : 'This payment can’t be confirmed'
                }
                onRefresh={() => {
                  confirm.clear();
                  void both.refetch();
                }}
              />
              <Heading
                title={copy('Did {{amount}} reach your {{method}}?', {
                  amount: peso(r.submitted_amount),
                  method,
                })}
                body={copy(
                  'Confirm only after matching the transfer in your {{method}} account.',
                  { method },
                )}
              />
              <Resibo
                title="Confirming this payment"
                sub={
                  r.external_reference
                    ? copy('#{{id}} · ref …{{last}}', {
                        id: b.id,
                        last: lastFour(r.external_reference),
                      })
                    : copy('#{{id}}', { id: b.id })
                }
              >
                <ResiboGroup label="It covers" icon={Wallet} first>
                  <FeeLines rows={covers(b, r.payment_method)} />
                  {left > 0 ? (
                    <FeeLines
                      rows={[
                        {
                          label: 'Still due after this',
                          value: peso(decimal(left)),
                        },
                      ]}
                    />
                  ) : null}
                </ResiboGroup>
                {left <= 0 ? (
                  <ResiboGroup label="Then it starts" icon={Package}>
                    <View className="flex-row flex-wrap gap-2">
                      {(b.parcels ?? []).map((p) => (
                        <View
                          key={p.id}
                          className="flex-row items-center gap-2 rounded-pill bg-tint-owner py-1 pl-1 pr-3"
                        >
                          <View
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                          >
                            <ParcelBox
                              n={p.position}
                              size={theme.icon.standard}
                            />
                          </View>
                          <Text className="font-jakarta-bold text-ink-on-owner-tint type-caption">
                            {copy('Parcel {{n}}', { n: p.position })}
                          </Text>
                        </View>
                      ))}
                    </View>
                    <Text className="text-ink-secondary type-caption">
                      {count === 1
                        ? '1 parcel becomes active'
                        : copy('{{count}} parcels become active', { count })}
                    </Text>
                  </ResiboGroup>
                ) : null}
              </Resibo>
              <Callout
                tone="info"
                icon={Info}
                title={left <= 0 ? 'Ready for arrivals' : 'Not active yet'}
                body={
                  left <= 0
                    ? 'This confirms the payment and activates the booking.'
                    : 'This confirms this payment. The booking activates once the rest is confirmed.'
                }
              />
            </>
          );
        }}
      </FlowPage>
    </OwnerOnly>
  );
}

// --- proof-correction: one reason, and a warning when this rejection cancels ---

const CORRECTION_CHIPS = [
  'Reference doesn’t match',
  'Wrong recipient account',
  'Amount doesn’t match',
  'Proof is unreadable',
];

export function CorrectionScreen() {
  const { id, ref, both, reference } = usePair();
  const preset =
    useLocalSearchParams<{ reason?: string }>().reason === 'wrong-account'
      ? 'Wrong recipient account'
      : undefined;
  const [reason, setReason] = useState(preset ? chipText(preset) : '');
  const [picked, setPicked] = useState(preset);
  const [error, setError] = useState<string>();
  const field = useRef<TextInput>(null);
  const keep = useKeepTyped(
    reason,
    both.data ? copy('Booking #{{id}}', { id: both.data.b.id }) : '',
  );
  const reject = useFlowMutation({
    scope: 'reject',
    run: (key) => flowApi.reject(ref, reason.trim(), key),
    recheck: recheckReference(reference),
    onLanded: () => {
      keep.release();
      router.dismissTo(paymentPath(id, ref));
    },
    onFields: (fields) => {
      const message = fields.reason?.[0];
      if (message) setError(message);
      return !!message;
    },
  });
  if (reviewed(reference.data) && reject.look.kind === 'ready') {
    keep.release();
    return <Redirect href={bookingPath(id)} />;
  }
  const last = (both.data?.b.payment_review_state?.rejected_attempts ?? 0) > 0;
  const name = both.data ? firstName(both.data.b) : 'The shopper';
  const edit = (text: string) => {
    reject.rekey();
    setReason(text);
    if (error) setError(undefined);
  };
  const send = () => {
    if (reason.trim().length < 3) {
      const message = copy(
        'Write at least 3 characters so {{name}} knows what to fix.',
        { name },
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
    if (!last) return reject.submit();
    decide({
      title: 'Cancel this booking?',
      message:
        'This is the corrected proof. Rejecting it cancels the booking and releases its reserved spaces.',
      record: both.data
        ? copy('Booking #{{id}}', { id: both.data.b.id })
        : undefined,
      confirmLabel: 'Reject and cancel',
      cancelLabel: 'Keep reviewing',
      onConfirm: reject.submit,
    });
  };
  return (
    <OwnerOnly>
      <FlowPage
        title="Request a correction"
        onBack={backTo(paymentPath(id, ref))}
        query={both}
        needs="Sending a correction"
        journey={({ b }) => ({ booking: b, turn: reviewTurn(b) })}
        footer={(_, online) => (
          <View className="gap-3">
            <AppButton
              label={
                reject.pending
                  ? 'Sending…'
                  : last
                    ? 'Reject and cancel booking'
                    : 'Send correction request'
              }
              actor="store-owner"
              variant={last ? 'destructive' : 'primary'}
              icon={last ? XCircle : ArrowCounterClockwise}
              loading={reject.pending}
              disabled={!online || reject.blocked}
              onPress={send}
            />
            <AppButton
              label="Cancel"
              actor="store-owner"
              variant="secondary"
              disabled={reject.pending}
              onPress={backTo(paymentPath(id, ref))}
            />
          </View>
        )}
      >
        {({ b, r }) => (
          <>
            <LookBanner
              look={reject.look}
              refusedTitle="This proof can’t be returned"
              onRefresh={() => {
                reject.clear();
                void both.refetch();
              }}
            />
            {last && (
              <Callout
                tone="danger"
                icon={WarningCircle}
                title="Sending this cancels the booking"
                body={copy(
                  '{{name}} already had one correction. Rejecting this proof cancels the booking.',
                  { name },
                )}
              />
            )}
            <View className="gap-1 rounded-panel border border-border bg-surface p-4">
              <Text className="font-jakarta-bold text-ink-secondary type-caption">
                Returning this proof
              </Text>
              <Text
                translate={false}
                className="font-jakarta-extrabold text-section-title text-ink-primary"
              >
                {copy('{{method}} {{amount}}', {
                  method: methodName(r.payment_method),
                  amount: peso(r.submitted_amount),
                })}
              </Text>
              <Text
                translate={false}
                className="text-ink-secondary type-caption"
              >
                {r.external_reference
                  ? copy('Ref. {{ref}}, submitted {{time}}', {
                      ref: grouped(r.external_reference),
                      time: clock(r.submitted_at),
                    })
                  : copy('No reference, submitted {{time}}', {
                      time: clock(r.submitted_at),
                    })}
              </Text>
              <CornerStamp label="Returning" tone="hold" />
            </View>
            <TapedSlip>
              <Text
                accessibilityRole="header"
                className="font-jakarta-extrabold text-section-title text-ink-primary"
              >
                {copy('Tell {{name}} what to fix', { name })}
              </Text>
              <ReasonChips
                chips={CORRECTION_CHIPS}
                picked={picked}
                onPick={(chip) => {
                  setPicked(chip);
                  edit(chipText(chip));
                  field.current?.focus();
                }}
              />
              <FormField
                ref={field}
                label="What needs correcting?"
                helper={copy(
                  '{{name}} sees this message. 3 to 500 characters.',
                  {
                    name,
                  },
                )}
                actor="store-owner"
                value={reason}
                onChangeText={edit}
                error={error}
                multiline
                maxLength={500}
                editable={!reject.pending}
              />
            </TapedSlip>
            {!last && (
              <Steps
                title="After you send it"
                items={[
                  {
                    title: copy('{{name}} is asked for a corrected proof', {
                      name,
                    }),
                    body: 'The booking stays reserved and inactive.',
                  },
                  {
                    title: 'One correction window',
                    body: 'It opens when you send this, and the booking page shows when it closes.',
                  },
                ]}
                last={{
                  title: 'This is the last chance',
                  body: 'If the corrected proof is also wrong, rejecting it cancels the booking.',
                }}
              />
            )}
          </>
        )}
      </FlowPage>
    </OwnerOnly>
  );
}
