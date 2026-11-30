import type { UseQueryResult } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  HandCoins,
  Info,
  Lock,
  Package,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'phosphor-react-native';
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { ParcelBox } from '@/features/booking/booking-line';
import {
  decimal,
  methodName,
  peso,
  remainingTime,
} from '@/features/booking/draft';
import { useNow } from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { Bunting } from '@/features/welcome/duo-awning';
import { OwnerOnly, backTo } from '../application-ui';
import { Resibo } from '../earnings/earnings-ui';
import {
  CornerStamp,
  Crate,
  FallenBoxes,
  FeeLine,
  HoldChip,
  holdChips,
  OutcomeSlip,
  OwedTag,
  ResiboGroup,
  ResiboTotal,
  ShelfStrip,
  SplitBar,
  WaitingHero,
} from '../journey/journey-kit';
import { submitted } from '../owner-bookings';
import { ShopperNote } from '../parcels/parcel-ui';
import { parcelsPath } from '../parcels/parcels';
import { useOwnerBooking, type OwnerBooking } from '../scan/scan-api';
import { useScanSession } from '../scan/scan-session';
import { Actions, CentredResult, clock, Facts } from '../scan/scan-ui';
import { CashBody } from './cash-screen';
import {
  centsOf,
  flowApi,
  useReturnedProof,
  type OwnerReference,
} from './flow-api';
import {
  confirmedCents,
  correcting,
  flowState,
  owedBy,
  settlesAtClaim,
  type FlowState,
} from './flow-state';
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
  type Journey,
  type MoneyRow,
} from './flow-ui';
import {
  advanceCents,
  collectGroup,
  holdsLine,
  reimbursement,
  stillDue,
  walletBreakdown,
} from './money';
import { recheckBooking } from './recheck';
import {
  correctionClock,
  parcelTurn,
  payClock,
  replyClock,
  shopperTurn,
} from './turns';
import { useFlowMutation } from './use-flow-mutation';

type Query = UseQueryResult<OwnerBooking, Error>;
const toBookingsBack = backTo('/store-owner/bookings');

/** Money rows as fee lines on the resibo. */
export const FeeLines = ({ rows }: { rows: MoneyRow[] }) => (
  <>
    {rows.map((r) => (
      <FeeLine key={r.label} label={r.label} sub={r.sub} value={r.value} />
    ))}
  </>
);

/** A titled heading for the record under the turn band. */
export function Heading({ title, body }: { title: string; body?: string }) {
  return (
    <View className="gap-1">
      <Text
        accessibilityRole="header"
        className="text-ink-primary type-screen-title"
      >
        {title}
      </Text>
      {body ? (
        <Text className="text-ink-secondary type-body-owner">{body}</Text>
      ) : null}
    </View>
  );
}

/** `/store-owner/booking/{id}`: the booking, on whichever flow screen its server state puts it. */
export function BookingScreen() {
  const { booking, urgent } = useLocalSearchParams<{
    booking: string;
    urgent?: string;
  }>();
  return (
    <OwnerOnly>
      <Booking id={Number(booking)} urgent={urgent === '1'} />
    </OwnerOnly>
  );
}

function Booking({ id, urgent }: { id: number; urgent: boolean }) {
  const query = useOwnerBooking(id);
  const b = query.data;
  if (!b)
    return (
      <FlowPage
        title="Booking"
        onBack={toBookingsBack}
        query={query}
        needs="This step"
        journey={(b) => ({ booking: b, turn: { tone: 'act', title: '' } })}
      >
        {() => null}
      </FlowPage>
    );
  const state = flowState(b);
  switch (state) {
    case 'review':
      return <Review query={query} urgent={urgent} />;
    case 'no-credits':
      return <NoCredits query={query} />;
    case 'expired':
    case 'declined':
    case 'cancelled':
      return <Ended query={query} state={state} />;
    case 'proof': {
      // A submitted wallet payment is reviewed on its own page; the booking has nothing else to do.
      const sent = submitted(b)[0];
      return sent ? (
        <Redirect href={paymentPath(b.id, sent.id)} />
      ) : (
        <Status query={query} state="awaiting" />
      );
    }
    case 'cash':
      return <CashBody query={query} />;
    default:
      return <Status query={query} state={state} />;
  }
}

/** "If you accept": what accepting holds, what leaves the drawer, and what comes back. */
export function Commitment({
  b,
  title,
  sub,
  holds = true,
  breakdown = false,
  stamp,
}: {
  b: OwnerBooking;
  title: string;
  sub: string;
  holds?: boolean;
  /** The wallet payment's own lines and total, for a booking paid before arrival. */
  breakdown?: boolean;
  stamp?: ReactNode;
}) {
  const count = b.parcels?.length ?? 0;
  const advance = advanceCents(b);
  const collect = collectGroup(b, ArrowDownLeft);
  return (
    <Resibo title={title} sub={sub} testID="commitment">
      {holds ? (
        <ResiboGroup label="Holds now" icon={Lock} first>
          {holdChips(count)}
        </ResiboGroup>
      ) : null}
      {advance > 0 ? (
        <ResiboGroup label="You pay out" icon={ArrowUpRight} out first={!holds}>
          <FeeLine
            label="Cash advance to the courier"
            sub="When the parcel arrives"
            value={peso(decimal(advance))}
          />
        </ResiboGroup>
      ) : null}
      {collect.rows?.length ? (
        <ResiboGroup
          label={collect.label}
          icon={Wallet}
          first={!holds && advance === 0}
        >
          {breakdown ? (
            <>
              <FeeLines rows={walletBreakdown(b)} />
              <ResiboTotal
                label={copy('{{name}} pays you', { name: firstName(b) })}
                value={peso(
                  b.payment_breakdown?.totals.digital_due ?? b.service_fee,
                )}
              />
            </>
          ) : (
            <FeeLines rows={collect.rows} />
          )}
        </ResiboGroup>
      ) : null}
      {stamp}
    </Resibo>
  );
}

/** The reply clock as the page's hero, for the urgent emphasis. */
function UrgentHero({
  deadline,
  online,
  name,
}: {
  deadline: string;
  online: boolean;
  name: string;
}) {
  const now = useNow(online);
  const left = Date.parse(deadline) - now;
  return (
    <WaitingHero
      kind="clock"
      timer={
        !online
          ? copy('By {{time}}', { time: clock(deadline) })
          : left > 0
            ? copy('{{time}} left', { time: remainingTime(left) })
            : 'Closed'
      }
      title={copy('{{name}} needs an answer first', { name })}
      sub="On-Demand requests need your decision first."
    />
  );
}

// --- review-single, request-urgent, review-bulk, review-walk-in ---

function Review({ query, urgent }: { query: Query; urgent: boolean }) {
  const b = query.data as OwnerBooking;
  const walkIn = b.decision_requires_booking_qr;
  const qr = useScanSession((s) => s.bookingQr[b.id]);
  const forgetQr = useScanSession((s) => s.forgetBookingQr);
  const accept = useFlowMutation({
    scope: 'accept',
    run: (key) => flowApi.accept(b.id, key, walkIn ? qr : undefined),
    recheck: recheckBooking(query),
    onLanded: () => walkIn && forgetQr(b.id),
  });
  const spent =
    accept.look.kind === 'refused' && accept.look.code === 'BOOKING_QR_INVALID';
  useEffect(() => {
    if (spent) forgetQr(b.id);
  }, [spent, b.id, forgetQr]);
  const back = walkIn ? backTo('/store-owner/scan') : toBookingsBack;
  const rescan = () =>
    router.replace({
      pathname: '/store-owner/scan/camera',
      params: { mode: 'booking' },
    });
  const name = firstName(b);

  if (walkIn && !qr)
    return (
      <FlowPage
        title="Scan the booking QR"
        onBack={back}
        query={query}
        needs="Scanning"
        journey={(b) => ({
          booking: b,
          turn: {
            tone: 'act',
            title: 'Scan the booking QR',
            line: copy('{{name}} shows it at your counter', { name }),
          },
        })}
        footer={() => (
          <Actions
            primary={{ label: 'Scan booking QR', onPress: rescan }}
            secondary={{ label: 'Back to bookings', onPress: toBookings }}
          />
        )}
      >
        {() => (
          <CentredResult
            disc="found"
            title={
              spent
                ? 'That booking QR is no longer valid'
                : 'Scan the booking QR again'
            }
            body={
              spent
                ? 'It expired or was already used. Ask the shopper to show the current booking QR.'
                : 'Walk-In requests are accepted or declined with the shopper’s booking QR, and it is not kept once the app closes.'
            }
          />
        )}
      </FlowPage>
    );

  const count = b.parcels?.length ?? 0;
  const confirmStep = settlesAtClaim(b);
  const advance = advanceCents(b);
  const back$ = reimbursement(b);
  return (
    <FlowPage
      title={walkIn ? 'Review Walk-In booking' : 'Review booking'}
      onBack={back}
      query={query}
      needs="Accepting"
      journey={(b) => ({
        booking: b,
        turn: {
          tone: 'act',
          title: urgent
            ? 'Reply first'
            : walkIn
              ? copy('{{name}} is at your counter', { name })
              : 'Review request',
          line:
            urgent && b.response_deadline_at
              ? copy('before {{time}}', { time: clock(b.response_deadline_at) })
              : walkIn
                ? 'Booking QR scanned'
                : undefined,
          clock: urgent ? undefined : replyClock(b),
        },
      })}
    >
      {(b, online) => (
        <>
          <LookBanner
            look={accept.look}
            refusedTitle="This booking can’t be accepted"
            onRefresh={() => {
              accept.clear();
              void query.refetch();
            }}
          />
          {urgent && b.response_deadline_at ? (
            <UrgentHero
              deadline={b.response_deadline_at}
              online={online}
              name={name}
            />
          ) : null}
          <Crate booking={b} openFirst />
          <ShopperNote
            pinned
            label={
              b.booking_type === 'on_demand'
                ? 'Urgent instructions'
                : 'Booking note'
            }
            booking={b}
            text={b.notes}
            appliesTo={copy('#{{id}}, applies to every parcel', { id: b.id })}
            emptyText={copy('No booking note from {{name}}', { name })}
          />
          <Commitment
            b={b}
            title="If you accept"
            sub={copy('#{{id}} · nothing changes until you do', { id: b.id })}
            breakdown={!confirmStep && !walkIn}
          />
          {advance > 0 && (
            <Callout
              tone="warning"
              icon={HandCoins}
              title="You decide each advance"
              body="Only accept if your store has enough cash, space, and credits."
            />
          )}
          {confirmStep && (
            <Steps
              title="Who pays, and when"
              items={[
                {
                  title: 'When you accept',
                  body: 'The booking goes active. Nothing is paid yet.',
                },
                ...(advance > 0
                  ? [
                      {
                        title: 'When the parcel arrives',
                        body: copy('You pay the courier {{amount}} cash.', {
                          amount: peso(decimal(advance)),
                        }),
                      },
                    ]
                  : []),
                {
                  title: copy('Before {{name}} picks up', { name }),
                  body:
                    back$.cash > 0
                      ? back$.digital !== null
                        ? copy(
                            '{{name}} pays the {{fee}} fee and repays {{cash}} cash, or {{digital}} digitally.',
                            {
                              name,
                              fee: peso(b.service_fee),
                              cash: peso(decimal(back$.cash)),
                              digital: peso(decimal(back$.digital)),
                            },
                          )
                        : copy(
                            '{{name}} pays the {{fee}} fee and repays {{cash}} in cash.',
                            {
                              name,
                              fee: peso(b.service_fee),
                              cash: peso(decimal(back$.cash)),
                            },
                          )
                      : copy('{{name}} pays the {{fee}} fee in cash.', {
                          name,
                          fee: peso(b.service_fee),
                        }),
                },
              ]}
            />
          )}
          {/* In the flow of the page, read after the commitment, not pinned over it. */}
          <View className="gap-2 pb-2">
            <GateReason text={holdsLine(count)} />
            <AppButton
              label={
                accept.pending
                  ? 'Accepting booking…'
                  : count > 1
                    ? copy('Accept {{count}}-parcel booking', { count })
                    : 'Accept booking'
              }
              actor="store-owner"
              icon={Check}
              arrow={confirmStep}
              loading={accept.pending}
              disabled={!online || accept.blocked}
              onPress={
                confirmStep
                  ? () => router.push(`${bookingPath(b.id)}/accept`)
                  : accept.submit
              }
            />
            <AppButton
              label={walkIn ? 'Decline request' : 'Decline with a reason'}
              actor="store-owner"
              variant="secondary"
              icon={XCircle}
              disabled={accept.blocked}
              onPress={() => router.push(`${bookingPath(b.id)}/decline`)}
            />
          </View>
        </>
      )}
    </FlowPage>
  );
}

// --- request-no-credits ---

/** Spaces as boxes, credits as coins: the ones the store has, and dashed places for the ones it lacks. */
function Meter({
  title,
  kind,
  available,
  required,
  note,
}: {
  title: string;
  kind: 'space' | 'credit';
  available: number;
  required: number;
  note?: string;
}) {
  const short = available < required;
  const shown = Math.min(required, 6);
  return (
    <View
      className={`gap-3 rounded-panel bg-surface p-4 ${short ? 'border-focus border-danger-foreground' : 'border border-border'}`}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-jakarta-extrabold text-card-title text-ink-primary">
          {title}
        </Text>
        <Text
          translate={false}
          className={`font-jakarta-bold type-caption ${short ? 'text-danger-ink' : 'text-ink-primary'}`}
        >
          {copy('{{available}} available, {{needed}} needed', {
            available,
            needed: required,
          })}
        </Text>
      </View>
      <View
        className="flex-row flex-wrap gap-2"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from({ length: shown }, (_, i) =>
          kind === 'space' ? (
            <ParcelBox
              key={i}
              n={i + 1}
              state={i < available ? 'filled' : 'blank'}
            />
          ) : (
            <View
              key={i}
              className={`h-10 w-10 items-center justify-center rounded-pill ${i < available ? 'border-focus border-decor-kraft-edge bg-accent-peach' : 'border-focus border-dashed border-border-add-edge bg-canvas'}`}
            >
              <Text
                className={`font-jakarta-extrabold type-caption ${i < available ? 'text-decor-onCoin' : 'text-ink-secondary'}`}
              >
                {String(i + 1)}
              </Text>
            </View>
          ),
        )}
      </View>
      {note ? (
        <Text className="text-ink-secondary type-caption">{note}</Text>
      ) : null}
    </View>
  );
}

function NoCredits({ query }: { query: Query }) {
  const b = query.data as OwnerBooking;
  const check = b.acceptance_check;
  const creditsShort = check
    ? check.credits.required - check.credits.available
    : 0;
  const spacesShort = check
    ? check.capacity.required - check.capacity.available
    : 0;
  const credits = creditsShort > 0;
  const shortBy = credits
    ? creditsShort === 1
      ? 'You’re 1 credit short'
      : copy('You’re {{count}} credits short', { count: creditsShort })
    : spacesShort === 1
      ? 'You’re 1 parcel space short'
      : copy('You’re {{count}} parcel spaces short', { count: spacesShort });
  return (
    <FlowPage
      title={credits ? 'More credits needed' : 'More space needed'}
      onBack={toBookingsBack}
      query={query}
      needs="This step"
      journey={(b) => ({
        booking: b,
        turn: {
          tone: 'act',
          title: 'Can’t accept yet',
          line: credits ? 'Credits short' : 'Space short',
          clock: replyClock(b),
        },
      })}
      footer={(b) => (
        <View className="gap-3">
          <AppButton
            label="Go to My store"
            actor="store-owner"
            arrow
            onPress={() => router.push('/store-owner/store')}
          />
          <AppButton
            label="Decline this request"
            actor="store-owner"
            variant="secondary"
            tone="danger"
            icon={XCircle}
            onPress={() => router.push(`${bookingPath(b.id)}/decline`)}
          />
        </View>
      )}
    >
      {() =>
        check ? (
          <>
            <Heading
              title={shortBy}
              body={
                credits
                  ? copy(
                      'This booking needs {{needed}} available credits. Your store has {{available}}.',
                      {
                        needed: check.credits.required,
                        available: check.credits.available,
                      },
                    )
                  : copy(
                      'This booking needs {{needed}} free parcel spaces. Your store has {{available}}.',
                      {
                        needed: check.capacity.required,
                        available: check.capacity.available,
                      },
                    )
              }
            />
            <Meter
              title="Parcel spaces"
              kind="space"
              available={check.capacity.available}
              required={check.capacity.required}
            />
            <Meter
              title="Parcel credits"
              kind="credit"
              available={check.credits.available}
              required={check.credits.required}
              note="One credit is used for each parcel you receive."
            />
            <Callout
              tone="info"
              icon={Info}
              title="Space and credits are separate"
              body="A top-up stays pending until its payment is reviewed."
            />
          </>
        ) : null
      }
    </FlowPage>
  );
}

// --- request-expired, declined, payment-deadline ---

function Ended({
  query,
  state,
}: {
  query: Query;
  state: 'expired' | 'declined' | 'cancelled';
}) {
  const b = query.data as OwnerBooking;
  const name = firstName(b);
  const count = b.parcels?.length ?? 0;
  const payments = state === 'cancelled';
  // `payment_expired` is the only reason the server writes itself; anything else is the shopper's own words.
  const lapsed = b.cancellation_reason === 'payment_expired';
  const twice = (b.payment_review_state?.rejected_attempts ?? 0) >= 2;
  const reserved = !!b.accepted_at;
  const footer = () => (
    <Actions
      primary={{
        label: payments ? 'Back to payments' : 'Back to requests',
        onPress: toBookings,
      }}
    />
  );
  const turn: Journey['turn'] =
    state === 'expired'
      ? {
          tone: 'ended',
          whose: 'Expired',
          title: 'Reply window ended',
          line: b.expired_at
            ? copy('at {{time}}', { time: clock(b.expired_at) })
            : undefined,
        }
      : state === 'declined'
        ? {
            tone: 'ended',
            whose: 'Declined',
            title: 'You said no',
            line: b.declined_at
              ? copy('at {{time}}', { time: clock(b.declined_at) })
              : undefined,
          }
        : {
            tone: 'ended',
            whose: 'Cancelled',
            title: lapsed && !twice ? 'Window closed' : 'Booking cancelled',
            line: b.cancelled_at
              ? copy('at {{time}}', { time: clock(b.cancelled_at) })
              : undefined,
          };
  return (
    <FlowPage
      title={
        state === 'expired'
          ? 'Request expired'
          : state === 'declined'
            ? 'Request declined'
            : 'Booking cancelled'
      }
      onBack={toBookingsBack}
      query={query}
      needs="This step"
      footer={footer}
      journey={(b) => ({ booking: b, turn })}
    >
      {(b) => (
        <View className="grow justify-center gap-5">
          <FallenBoxes count={count} />
          {state === 'expired' ? (
            <>
              <OutcomeSlip
                head="The response window ended"
                said="This request closed without an acceptance. No space or credit was reserved."
                stamp={{ label: 'Expired', tone: 'bad' }}
              />
              <Steps
                title="What’s next"
                items={[
                  {
                    title: 'The shopper can make another request',
                    body: 'It will appear in Requests if they still need a pickup store.',
                  },
                  { title: 'Nothing to undo on your side' },
                ]}
              />
            </>
          ) : state === 'declined' ? (
            <>
              <OutcomeSlip
                from={copy('You told {{name}}', { name })}
                said={b.decision_reason ?? 'Not recorded'}
                quote={!!b.decision_reason}
                stamp={{ label: 'Declined', tone: 'bad' }}
              />
              <Callout
                tone="info"
                icon={Lock}
                title="Request closed"
                body="No parcel space or credit was reserved."
              />
            </>
          ) : (
            <>
              <OutcomeSlip
                head={
                  lapsed
                    ? twice
                      ? 'The corrected proof was rejected'
                      : 'The payment window closed'
                    : 'This booking was cancelled'
                }
                said={
                  lapsed
                    ? twice
                      ? 'Corrected proof rejected'
                      : 'Payment deadline passed'
                    : (b.cancellation_reason ?? 'Not recorded')
                }
                stamp={{ label: 'Cancelled', tone: 'bad' }}
              />
              {reserved ? (
                <View className="flex-row flex-wrap gap-2">
                  <HoldChip
                    kind="released"
                    label={
                      count === 1
                        ? '1 space released'
                        : copy('{{count}} spaces released', { count })
                    }
                  />
                  <HoldChip
                    kind="released"
                    label="Credit reservations released"
                  />
                </View>
              ) : (
                <Text className="text-ink-secondary type-body-owner">
                  No space or credit was reserved.
                </Text>
              )}
              {reserved ? (
                <Callout
                  tone="info"
                  icon={ShieldCheck}
                  title="Evidence is kept"
                  body="Previous payment evidence remains in the booking record."
                />
              ) : null}
            </>
          )}
        </View>
      )}
    </FlowPage>
  );
}

// --- awaiting, awaiting-liza, awaiting-juan, awaiting-mixed, payment-partial, proof-returned, activated ---

const TITLES: Partial<Record<FlowState, string>> = {
  awaiting: 'Waiting for payment',
  active: 'Booking is active',
  partial: 'Payment still due',
  mixed: 'Two payments to check',
  returned: 'Correction requested',
};

function statusTurn(b: OwnerBooking, state: FlowState): Journey['turn'] {
  switch (state) {
    case 'awaiting':
      return {
        tone: 'wait',
        whose: shopperTurn(b),
        title: 'Waiting for payment',
        line: b.payment_review_state?.is_paused ? 'Deadline paused' : undefined,
        clock: payClock(b),
      };
    case 'active':
      return parcelTurn(b);
    case 'partial':
      return {
        tone: 'wait',
        whose: shopperTurn(b),
        title: 'Still due',
        line: 'Not active yet',
        clock: payClock(b),
      };
    case 'mixed':
      return { tone: 'act', title: 'Two payments', line: 'Check each one' };
    case 'returned':
      return {
        tone: 'wait',
        whose: shopperTurn(b),
        title: 'Correction requested',
        clock: correctionClock(b),
      };
    default:
      return { tone: 'neutral', title: 'Booking' };
  }
}

function Status({ query, state }: { query: Query; state: FlowState }) {
  const b = query.data as OwnerBooking;
  // A returned proof is read for the return page, and for a Walk-In whose wallet part was returned
  // while its cash part is still owed: that one stays on the two-portion page.
  const returned = useReturnedProof(
    b.id,
    state === 'returned' || (state === 'mixed' && correcting(b)),
  );
  const proof = submitted(b)[0];
  const footer = () => {
    if (state === 'partial' && proof)
      return (
        <Actions
          primary={{
            label: 'Review submitted proof',
            onPress: () => router.push(paymentPath(b.id, proof.id)),
          }}
          secondary={{ label: 'Back to payments', onPress: toBookings }}
        />
      );
    if (state === 'active')
      return (
        <Actions
          primary={{
            label:
              b.status === 'completed'
                ? 'View booking record'
                : (b.parcels?.length ?? 0) === 1
                  ? 'View expected parcel'
                  : 'View parcels',
            onPress: () => router.push(parcelsPath(b.id)),
          }}
          secondary={{ label: 'Back to bookings', onPress: toBookings }}
        />
      );
    if (state === 'mixed')
      return (
        <Actions primary={{ label: 'Review payments', onPress: toBookings }} />
      );
    return (
      <Actions primary={{ label: 'Back to payments', onPress: toBookings }} />
    );
  };
  return (
    <FlowPage
      title={TITLES[state] ?? 'Booking'}
      onBack={toBookingsBack}
      query={query}
      needs="This step"
      footer={footer}
      journey={(b) => ({ booking: b, turn: statusTurn(b, state) })}
    >
      {(b) => {
        switch (state) {
          case 'awaiting':
            return <Awaiting b={b} />;
          case 'active':
            return settlesAtClaim(b) ? (
              <ActiveAtPickup b={b} />
            ) : (
              <Activated b={b} />
            );
          case 'partial':
            return <Partial b={b} />;
          case 'mixed':
            return <Mixed b={b} returned={returned.data} />;
          case 'returned':
            return <Returned b={b} reason={returned.data?.rejection_reason} />;
          default:
            return (
              <CentredResult
                disc="blocked"
                title="This booking can’t be shown here"
                body="We can’t show this booking’s status yet. Update AbotSari, or open it from Bookings again."
              />
            );
        }
      }}
    </FlowPage>
  );
}

function Awaiting({ b }: { b: OwnerBooking }) {
  const due = stillDue(b);
  const count = b.parcels?.length ?? 0;
  const name = firstName(b);
  return (
    <>
      <WaitingHero
        kind="hourglass"
        title={copy('Waiting for {{name}}’s payment', { name })}
        sub="Nothing to do until the proof comes in. It lands in Payments."
      />
      <OwedTag
        label={copy('Expected in your {{method}}', {
          method: methodName(due.method),
        })}
        amount={peso(decimal(due.cents))}
        method={due.method}
      />
      <Facts
        rows={[
          ['Accepted', clock(b.accepted_at)],
          [
            'Payment deadline',
            b.payment_review_state?.is_paused
              ? 'Paused while a payment is reviewed'
              : b.payment_deadline_at
                ? clock(b.payment_deadline_at)
                : 'None',
          ],
        ]}
      />
      {holdChips(count, true)}
      <Callout
        tone="info"
        icon={Clock}
        title="Nothing to verify yet"
        body="You’ll see a payment proof here once it’s submitted."
      />
    </>
  );
}

function ActiveAtPickup({ b }: { b: OwnerBooking }) {
  const name = firstName(b);
  const count = b.parcels?.length ?? 0;
  const collect = collectGroup(b, ArrowDownLeft);
  const advance = advanceCents(b);
  return (
    <>
      <Resibo
        title={copy('{{name}}’s booking is active', { name })}
        sub={
          b.accepted_at
            ? copy('#{{id}} · accepted {{time}}', {
                id: b.id,
                time: clock(b.accepted_at),
              })
            : copy('#{{id}}', { id: b.id })
        }
        testID="commitment"
      >
        <ResiboGroup
          label={copy('Held for {{name}}', { name })}
          icon={Lock}
          first
        >
          {holdChips(count)}
        </ResiboGroup>
        {advance > 0 ? (
          <ResiboGroup label="You pay out at delivery" icon={ArrowUpRight} out>
            <FeeLine
              label="Cash advance to the courier"
              sub="From your drawer, before you receive it"
              value={peso(decimal(advance))}
            />
          </ResiboGroup>
        ) : null}
        <ResiboGroup label="Due at pickup" icon={Wallet}>
          {collect.rows?.length ? (
            <FeeLines rows={collect.rows} />
          ) : (
            <Text className="text-ink-primary type-caption">
              Everything due at pickup is collected
            </Text>
          )}
        </ResiboGroup>
        <CornerStamp label="Accepted" tone="ink" />
      </Resibo>
      <Callout
        tone="info"
        icon={Check}
        title="Settled at pickup"
        body={copy(
          'Nothing is paid before pickup. The fee and the advance are settled in cash when {{name}} claims.',
          { name },
        )}
      />
      <ShelfStrip booking={b} />
    </>
  );
}

const OBLIGATION_NAMES: Record<string, string> = {
  service_fee: 'Service fee',
  cod_principal: 'COD advance',
  cod_conversion_fee: 'Conversion fee',
};

/**
 * What was paid to activate this booking, line by line: the server's activation obligations and
 * what was allocated to each, grouped by what they were for and the wallet they came in. Nothing
 * here is computed beyond adding up the server's allocations.
 */
export function confirmedLines(b: OwnerBooking) {
  const lines = new Map<string, MoneyLine>();
  for (const o of b.payment_obligations ?? []) {
    const paid = centsOf(o.allocated_amount);
    if (o.direction !== 'inbound' || o.due_stage !== 'activation' || paid <= 0)
      continue;
    const key = `${o.type}:${o.payment_method ?? ''}`;
    const line = lines.get(key) ?? {
      label: OBLIGATION_NAMES[o.type] ?? 'Other charges',
      method: o.payment_method,
      cents: 0,
    };
    line.cents += paid;
    lines.set(key, line);
  }
  return [...lines.values()];
}
type MoneyLine = { label: string; method?: string | null; cents: number };

/** The activation run of banderitas: a milestone, so no green flag (green waits for the handover). */
const MILESTONE = [
  theme.color.action.owner,
  theme.color.accent.peach,
  theme.color.accent.amber,
];

/** An active (or completed) booking: the confirmed payment, its shelf, and what comes next. */
function Activated({ b }: { b: OwnerBooking }) {
  const count = b.parcels?.length ?? 0;
  const completed = b.status === 'completed';
  const lines = confirmedLines(b);
  const confirmed = lines.reduce((sum, l) => sum + l.cents, 0);
  const name = firstName(b);
  const method = lines.find((l) => l.method)?.method;
  return (
    <>
      {lines.length > 0 ? (
        <View className={completed ? '' : 'pt-12'}>
          {completed ? null : <Bunting compact colors={MILESTONE} />}
          <OwedTag
            label="Payment confirmed"
            amount={peso(decimal(confirmed))}
            method={method}
            sub={
              b.activated_at
                ? copy('Confirmed {{time}}', { time: clock(b.activated_at) })
                : undefined
            }
            stamp={{ label: 'Confirmed', tone: 'ink' }}
          />
        </View>
      ) : null}
      <Heading
        title={
          completed
            ? 'Booking completed'
            : copy('{{name}}’s booking is active', { name })
        }
        body={
          completed
            ? 'Every parcel in this booking has left the store.'
            : count === 1
              ? 'Payment is confirmed. You’re now expecting one parcel.'
              : copy(
                  'Payment is confirmed. You’re now expecting {{count}} parcels.',
                  { count },
                )
        }
      />
      <ShelfStrip booking={b} />
      {lines.length > 0 && (
        <Resibo title="Confirmed payment" sub={copy('#{{id}}', { id: b.id })}>
          <ResiboGroup label="Into your account" icon={Wallet} first>
            {lines.map((l) => (
              <FeeLine
                key={`${l.label}${l.method ?? ''}`}
                label={l.label}
                sub={l.method ? methodName(l.method) : undefined}
                value={peso(decimal(l.cents))}
              />
            ))}
            <ResiboTotal
              label="Confirmed total"
              value={peso(decimal(confirmed))}
            />
          </ResiboGroup>
        </Resibo>
      )}
      {!completed && (
        <Steps
          title="What happens next"
          items={[
            {
              title: 'Receive each parcel with a photo',
              body: 'Match each parcel, take a clear photo, then record its receipt.',
            },
            {
              title: copy('Scan {{name}}’s QR for each parcel at pickup', {
                name,
              }),
            },
          ]}
        />
      )}
      <Facts
        rows={[
          ...(b.accepted_at
            ? ([['Accepted', clock(b.accepted_at)]] as [string, string][])
            : []),
          [
            'Reserved',
            count === 1
              ? 'One space and one parcel credit'
              : copy('{{count}} spaces and {{count}} parcel credits', {
                  count,
                }),
          ],
        ]}
      />
    </>
  );
}

function Partial({ b }: { b: OwnerBooking }) {
  const due = stillDue(b);
  const confirmed = confirmedCents(b);
  return (
    <>
      <OwedTag
        label="Remaining amount"
        amount={peso(decimal(due.cents))}
        method={due.method}
        stamp={{ label: 'Not active yet', tone: 'ink' }}
      />
      <View className="rounded-panel border border-border bg-surface p-4">
        <SplitBar
          confirmed={confirmed}
          due={due.cents}
          rows={[
            {
              label: 'Confirmed so far',
              value: peso(decimal(confirmed)),
              swatch: 'ink',
            },
            {
              label: 'Still due',
              value: peso(decimal(due.cents)),
              swatch: 'due',
            },
            {
              label: 'Expected total',
              value: peso(decimal(confirmed + due.cents)),
              swatch: 'total',
            },
          ]}
        />
      </View>
      <Callout
        tone="info"
        icon={Info}
        title="Only confirmed amounts count"
        body="Keep the booking reserved until its remaining payments are confirmed."
      />
    </>
  );
}

function Mixed({
  b,
  returned,
}: {
  b: OwnerBooking;
  returned?: OwnerReference | null;
}) {
  const { cash, wallets } = owedBy(b);
  const sent = submitted(b);
  const back = correcting(b) ? returned : null;
  const total = cash + wallets.reduce((s, w) => s + centsOf(w.amount), 0);
  const cashOpen = (b.allowed_actions as string[]).includes(
    'confirm_cash_payment',
  );
  return (
    <>
      <Heading
        title="Two payments to check"
        body="Confirm each one separately. The booking activates after the wallet and cash portions are confirmed."
      />
      <View className="flex-row gap-3">
        {wallets.map((w) => {
          const proof = sent.find((r) => r.payment_method === w.payment_method);
          const status = proof
            ? 'Awaiting verification'
            : back?.payment_method === w.payment_method
              ? copy('Correction requested · by {{deadline}}', {
                  deadline: clock(b.payment_correction_due_at),
                })
              : 'No proof yet';
          return (
            <View key={w.payment_method} className="min-w-0 flex-1">
              <OwedTag
                compact
                label={copy('{{method}} part', {
                  method: methodName(w.payment_method),
                })}
                amount={peso(decimal(centsOf(w.amount)))}
                method={w.payment_method}
                sub={status}
                onPress={
                  proof
                    ? () => router.push(paymentPath(b.id, proof.id))
                    : undefined
                }
                accessibilityHint={status}
              />
            </View>
          );
        })}
        <View className="min-w-0 flex-1">
          <OwedTag
            compact
            cash
            label="Cash part"
            amount={peso(decimal(cash))}
            method="cash"
            sub="Awaiting receipt"
            onPress={
              cashOpen
                ? () => router.push(`${bookingPath(b.id)}/cash`)
                : undefined
            }
            accessibilityHint="Awaiting receipt"
          />
        </View>
      </View>
      <Text
        translate={false}
        className="text-center text-ink-secondary type-caption"
      >
        {copy('Total expected {{amount}}. Tap a tag to check it.', {
          amount: peso(decimal(total)),
        })}
      </Text>
      {back && (
        <Callout
          tone="warning"
          icon={Info}
          title="Waiting for corrected proof"
          body={
            back.rejection_reason
              ? copy(
                  'You wrote: “{{reason}}” This booking is still reserved.',
                  {
                    reason: back.rejection_reason,
                  },
                )
              : 'This booking is still reserved.'
          }
        />
      )}
    </>
  );
}

function Returned({ b, reason }: { b: OwnerBooking; reason?: string | null }) {
  const due = stillDue(b);
  const name = firstName(b);
  return (
    <>
      <OutcomeSlip
        from={copy('You told {{name}}', { name })}
        said={reason ?? 'This booking is still reserved.'}
        quote={!!reason}
        stamp={{ label: 'Returned', tone: 'hold' }}
      />
      <OwedTag
        label="Still expecting"
        amount={peso(decimal(due.cents))}
        method={due.method}
      />
      <Facts
        rows={[
          // A part may already be confirmed when the rest was returned; say so, never net it out.
          ...(confirmedCents(b) > 0
            ? ([['Confirmed so far', peso(decimal(confirmedCents(b)))]] as [
                string,
                string,
              ][])
            : []),
          ['Correction deadline', clock(b.payment_correction_due_at)],
          ['Booking status', 'Payment required'],
        ]}
      />
      <Callout
        tone="warning"
        icon={Package}
        title="One more chance"
        body={copy(
          'If {{name}}’s next proof is wrong too, rejecting it cancels the booking.',
          { name },
        )}
      />
    </>
  );
}
