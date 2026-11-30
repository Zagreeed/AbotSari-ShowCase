import type { UseQueryResult } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Money, Prohibit } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { type TextInput, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { InlineNotice } from '@/components/ui/inline-notice';
import { Text } from '@/components/ui/app-text';
import { cents, decimal, methodName, peso } from '@/features/booking/draft';
import { copy } from '@/i18n/copy';
import { warn } from '@/stores/alert-store';
import { OwnerOnly, backTo } from '../application-ui';
import { useOwnerBooking, type OwnerBooking } from '../scan/scan-api';
import { clock, TickRow } from '../scan/scan-ui';
import {
  Clipboard,
  Crate,
  InkLine,
  Kaha,
  OwedTag,
} from '../journey/journey-kit';
import { cashAllocations, centsOf, flowApi } from './flow-api';
import { confirmedCents, owedBy } from './flow-state';
import {
  bookingPath,
  Callout,
  CountedField,
  firstName,
  FlowPage,
  GateReason,
  LookBanner,
} from './flow-ui';
import { recheckBooking } from './recheck';
import { useFlowMutation } from './use-flow-mutation';

/** `/store-owner/booking/{id}/cash`: the cash half of a mixed Walk-In, opened from its Cash row. */
export function CashScreen() {
  const { booking } = useLocalSearchParams<{ booking: string }>();
  const id = Number(booking);
  const query = useOwnerBooking(id);
  if (query.data && owedBy(query.data).cash === 0)
    return <Redirect href={bookingPath(id)} />;
  return (
    <OwnerOnly>
      <CashBody query={query} routed />
    </OwnerOnly>
  );
}

/** A counted amount: digits with at most two decimals, more than zero. `null` when it is not one. */
const counted = (text: string) => {
  try {
    const amount = cents(text.trim());
    return amount > 0 ? amount : null;
  } catch {
    return null;
  }
};

/**
 * awaiting-walk-in and payment-cash-due. The owner types the cash they actually counted; nothing is
 * filled in for them. A short count confirms only what was counted, and the rest stays due.
 */
export function CashBody({
  query,
  routed = false,
}: {
  query: UseQueryResult<OwnerBooking, Error>;
  routed?: boolean;
}) {
  const b = query.data;
  const [text, setText] = useState('');
  const field = useRef<TextInput>(null);
  const [error, setError] = useState<string>();
  const [ticked, setTicked] = useState(false);
  const amount = counted(text);
  const cash = useFlowMutation({
    scope: 'cash',
    run: (key) =>
      flowApi.cash(
        b!.id,
        key,
        decimal(amount ?? 0),
        cashAllocations(b!, amount ?? 0),
      ),
    recheck: recheckBooking(query),
    onLanded: () => {
      setText('');
      setTicked(false);
      if (routed && b) router.replace(bookingPath(b.id));
    },
    onFields: (fields) => {
      const message = fields.submitted_amount?.[0] ?? fields.allocations?.[0];
      if (message) setError(message);
      return !!message;
    },
  });

  const owed = b ? owedBy(b) : { cash: 0, wallets: [] };
  const confirmed = b ? confirmedCents(b) : 0;
  const split = confirmed > 0; // payment-cash-due: the wallet part is already confirmed
  const allowed =
    !!b && (b.allowed_actions as string[]).includes('confirm_cash_payment');
  const feeOnly =
    !!b &&
    owed.cash === centsOf(b.service_fee) &&
    b.service_fee_payment_method === 'cash';
  const due = peso(decimal(owed.cash));

  const send = () => {
    if (amount === null) {
      const message = 'Enter the cash you counted, like 25.00.';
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
    cash.submit();
  };
  const reason = !allowed
    ? null
    : amount === null
      ? 'Enter the amount you counted first.'
      : !ticked
        ? 'Tick the box after counting the cash.'
        : null;
  const label = split ? 'Confirm cash received' : 'Confirm cash & activate';

  return (
    <FlowPage
      title={split ? 'Confirm the cash' : 'Confirm Walk-In payment'}
      onBack={
        routed
          ? backTo(b ? bookingPath(b.id) : '/store-owner/bookings')
          : backTo('/store-owner/bookings')
      }
      query={query}
      needs="Confirming cash"
      journey={(b) => ({
        booking: b,
        turn: {
          tone: 'act',
          title: split
            ? 'Collect the cash'
            : copy('Count {{name}}’s cash', { name: firstName(b) }),
          line: split
            ? copy('{{method}} part confirmed', {
                method: methodName(confirmedWallet(b)),
              })
            : allowed && b.payment_due_at
              ? copy('Pay by {{time}}', { time: clock(b.payment_due_at) })
              : undefined,
        },
      })}
      footer={(_, online) => (
        <View className="gap-2">
          <GateReason
            text={online ? reason : 'Reconnect to confirm the cash.'}
          />
          <AppButton
            label={cash.pending ? 'Confirming cash…' : label}
            actor="store-owner"
            icon={Money}
            loading={cash.pending}
            disabled={
              !online || !allowed || !ticked || amount === null || cash.blocked
            }
            onPress={send}
          />
        </View>
      )}
    >
      {(b) => (
        <>
          <LookBanner
            look={cash.look}
            refusedTitle="This payment can’t be confirmed"
            onRefresh={() => {
              cash.clear();
              void query.refetch();
            }}
          />
          <OwedTag
            cash
            label={split ? 'Cash still due' : 'Collect at the counter'}
            amount={due}
            method="cash"
            sub={
              split
                ? undefined
                : feeOnly
                  ? 'Parcel service fee'
                  : 'Cash at your store. Confirming activates the booking.'
            }
          />
          {split ? (
            <View className="gap-2 rounded-panel border border-border bg-surface p-4">
              <InkLine
                text={copy('{{method}} {{amount}} confirmed', {
                  method: methodName(confirmedWallet(b)),
                  amount: peso(decimal(confirmed)),
                })}
              />
              <Text
                translate={false}
                className="text-ink-secondary type-caption"
              >
                {copy('Total for this booking {{amount}}.', {
                  amount: peso(decimal(confirmed + owed.cash)),
                })}
              </Text>
            </View>
          ) : (
            <Crate booking={b} />
          )}
          {!allowed ? (
            <Callout
              tone="danger"
              icon={Prohibit}
              title="Cash can’t be confirmed now"
              body="The payment window for this booking has closed. Refresh it to see where it stands."
            />
          ) : (
            <>
              <Kaha
                title="Cash you received"
                sub={
                  split
                    ? 'Count it at the counter'
                    : 'Count it before you confirm'
                }
              >
                <CountedField
                  inputRef={field}
                  value={text}
                  onChange={(next) => {
                    // A different amount is a different request: it gets its own key.
                    cash.rekey();
                    setText(next);
                    // The tick vouches for the amount on screen, so a new amount needs a new tick.
                    setTicked(false);
                    if (error) setError(undefined);
                  }}
                  error={error}
                  helper={copy(
                    'Due: {{amount}}. Enter what you actually counted.',
                    { amount: due },
                  )}
                  editable={!cash.pending}
                />
                {amount !== null && amount < owed.cash && (
                  <InlineNotice
                    tone="warning"
                    message={copy(
                      '{{left}} stays due. Only the cash you counted is confirmed, and the booking activates once the rest is paid.',
                      {
                        left: peso(decimal(owed.cash - amount)),
                      },
                    )}
                  />
                )}
                {amount !== null && amount > owed.cash && (
                  <InlineNotice
                    tone="warning"
                    message={copy(
                      'That is {{over}} more than the {{due}} due. Enter only what you keep after giving change.',
                      {
                        over: peso(decimal(amount - owed.cash)),
                        due,
                      },
                    )}
                  />
                )}
              </Kaha>
              <Clipboard head="Check before you confirm" all={ticked}>
                <TickRow
                  lead={
                    amount === null
                      ? 'I counted the cash I received.'
                      : amount === owed.cash
                        ? feeOnly
                          ? copy('I received the {{amount}} parcel fee.', {
                              amount: due,
                            })
                          : copy('I received the full {{amount}} in cash.', {
                              amount: due,
                            })
                        : copy('I received {{amount}} in cash.', {
                            amount: peso(decimal(amount)),
                          })
                  }
                  checked={ticked}
                  disabled={cash.pending}
                  onToggle={() => setTicked((t) => !t)}
                />
              </Clipboard>
            </>
          )}
        </>
      )}
    </FlowPage>
  );
}

/** The wallet the confirmed part came in, from the allocations. */
const confirmedWallet = (b: OwnerBooking) =>
  (b.payment_obligations ?? []).find(
    (o) =>
      o.direction === 'inbound' &&
      o.due_stage === 'activation' &&
      o.payment_method !== 'cash' &&
      centsOf(o.allocated_amount) > 0,
  )?.payment_method ?? 'cash';
