import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  ArrowClockwise,
  CalendarCheck,
  CaretRight,
  Clock,
  Hourglass,
  Image as ImageIcon,
  Lightning,
  Money,
  Package,
  ShieldCheck,
  Tray,
  Wallet,
  type IconProps,
} from 'phosphor-react-native';
import { useState, type ComponentType } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import {
  AmountTag,
  BareLine,
  EmptyClipboard,
  GroupHead,
  TabEmpty,
  TabFade,
  TagTabs,
  type Count,
} from '@/components/ui/tab-kit';
import { signInset } from '@/features/auth/components/auth-sign';
import { useSession } from '@/features/auth/session-provider';
import type { BookingApiError } from '@/features/booking/booking-api';
import {
  BottleCap,
  Hidden,
  isBookingType,
  ParcelBox,
  Stamp,
  TYPE_LABEL,
} from '@/features/booking/booking-line';
import {
  DecorIcon,
  useLiveScreen,
  useOnline,
  WalletMark,
} from '@/features/booking/booking-ui';
import type { BookingType } from '@/features/booking/draft';
import {
  methodName,
  peso,
  philippineTime,
  remainingTime,
  sizeNames,
} from '@/features/booking/draft';
import { isWallet } from '@/features/booking/wallets';
import {
  OfflineNotice,
  OfflineStrip,
  useNow,
} from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { useOwnerBookingList } from './owner-api';
import {
  codFunding,
  expected,
  isZero,
  onlyCashOwed,
  owedBesides,
  requestedAdvance,
  splitPayments,
  submitted,
  wallets,
  type Wallet as WalletKind,
} from './owner-bookings';
import { OwnerAwning, Problem } from './owner-chrome';
import { useOwnerNavClearance } from './owner-nav';
import { correcting } from './booking-flow/flow-state';
import { bookingPath } from './booking-flow/flow-ui';
import { bandFor } from './parcels/parcels';
import { clock, shopperName } from './scan/scan-ui';
import type { OwnerBooking } from './scan/scan-api';

const goHome = () => router.dismissTo('/store-owner/home');

type Tab = 'requests' | 'payments';

/**
 * Label/value rows keep the mock's side-by-side arrangement until Large text: the widest pair,
 * "Requested advance" beside "₱650.00", is 263 of 294pt at 360 and 300 of 327pt at 393 and 1.15.
 */
const useLargeText = () =>
  useWindowDimensions().fontScale >= theme.layout.largeFontScale;
type List = ReturnType<typeof useOwnerBookingList>;

/** The Store Owner's Bookings tab. A shopper who lands here is sent to their own Home. */
export function OwnerBookingsScreen() {
  const session = useSession();
  if (session.actor && session.actor !== 'store-owner')
    return <Redirect href="/shopper/home" />;
  return <OwnerBookings />;
}

function OwnerBookings() {
  const live = useLiveScreen();
  const online = useOnline();
  // `?tab=payments` opens on Payments (Earnings' "payments to confirm" tag).
  const { tab: start } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(
    start === 'payments' ? 'payments' : 'requests',
  );
  const lists = {
    requests: useOwnerBookingList('pending', live),
    payments: useOwnerBookingList('payment_required', live),
  };
  const q = lists[tab];
  const clearance = useOwnerNavClearance();
  // A refetch can move a row across a page boundary, so a booking is drawn once whichever page has it.
  const rows = [
    ...new Map(
      (q.data?.pages ?? []).flatMap((p) => p.data).map((b) => [b.id, b]),
    ).values(),
  ];
  const total = q.data?.pages[0]?.meta.total;
  const empty = total === 0;
  // The clock only ticks while a reply deadline on screen could be counting down.
  const now = useNow(
    online && tab === 'requests' && rows.some((b) => b.response_deadline_at),
  );
  const updated = philippineTime(new Date(q.dataUpdatedAt).toISOString());

  return (
    <AppScreen
      testID="bookings-store-owner"
      inset={signInset('store-owner')}
      // Both tabs' counts show at once, so a pull refreshes both lists.
      onRefresh={() =>
        Promise.all([lists.requests.refetch(), lists.payments.refetch()])
      }
    >
      <OwnerAwning
        title={copy('Bookings')}
        sub={
          empty
            ? copy('A little breathing room.')
            : tab === 'requests'
              ? copy('Make room for your neighbors.')
              : copy('A quick check before the next step.')
        }
        offline={
          q.data && !online ? (
            <OfflineStrip
              updatedAt={q.dataUpdatedAt}
              consequence={copy(
                empty
                  ? 'New bookings need a connection.'
                  : tab === 'requests'
                    ? 'Accepting and verifying need a connection.'
                    : 'Confirming payments needs a connection.',
              )}
            />
          ) : undefined
        }
      />
      <View className="gap-4 py-2">
        <TagTabs
          actor="store-owner"
          tabs={TABS}
          accessibilityLabel="Bookings view"
          tab={tab}
          onChange={setTab}
          counts={{
            requests: countOf(lists.requests, online),
            payments: countOf(lists.payments, online),
          }}
        />
        {q.data && online && q.isRefetchError && (
          <View className="gap-2">
            <InlineNotice
              tone="warning"
              message={
                tab === 'requests'
                  ? copy(
                      "Couldn't refresh bookings. Showing what loaded at {{time}}.",
                      { time: updated },
                    )
                  : copy(
                      "Couldn't refresh payments. Showing what loaded at {{time}}.",
                      { time: updated },
                    )
              }
            />
            <AppButton
              label="Retry"
              actor="store-owner"
              variant="sand"
              icon={ArrowClockwise}
              onPress={() => void q.refetch()}
            />
          </View>
        )}
        <TabFade tab={tab}>
          {!q.data ? (
            q.error ? (
              <Problem
                title="Bookings didn't load"
                body={
                  // No status means no answer at all; otherwise the server said why.
                  (q.error as BookingApiError).status === 0
                    ? copy('Check your connection, then try again.')
                    : q.error.message
                }
                retryLabel="Try again"
                retry={() => void q.refetch()}
              >
                <AppButton
                  label="Go to Home"
                  actor="store-owner"
                  variant="sand"
                  onPress={goHome}
                />
              </Problem>
            ) : !online ? (
              <OfflineNotice consequence="Reconnect to load your bookings." />
            ) : (
              <ListSkeleton />
            )
          ) : empty ? (
            <EmptyLead tab={tab} />
          ) : tab === 'requests' ? (
            <Requests rows={rows} now={now} online={online} />
          ) : (
            <Payments rows={rows} online={online} />
          )}
        </TabFade>
        {q.data && q.isFetchNextPageError && (
          <InlineNotice
            tone="warning"
            message={copy(
              "More bookings didn't load. Press Show more to try again.",
            )}
          />
        )}
        {q.hasNextPage && (
          <AppButton
            label="Show more bookings"
            actor="store-owner"
            variant="sand"
            loading={q.isFetchingNextPage}
            disabled={!online}
            onPress={() => void q.fetchNextPage()}
          />
        )}
        <View style={{ height: clearance }} />
      </View>
    </AppScreen>
  );
}

// --- The two tags: Requests / Payments, each with the server's count ---

const countOf = (list: List, online: boolean): Count => {
  const total = list.data?.pages[0]?.meta.total;
  if (total !== undefined) return total;
  // A count that never arrived is not zero: it is drawn as a warning, never as "0".
  return list.error || !online ? 'unknown' : 'loading';
};

const TABS: { key: Tab; label: string; icon: ComponentType<IconProps> }[] = [
  { key: 'requests', label: 'Requests', icon: Tray },
  { key: 'payments', label: 'Payments', icon: Wallet },
];

// --- Requests: bookings waiting for the owner's decision ---

function Requests({
  rows,
  now,
  online,
}: {
  rows: OwnerBooking[];
  now: number;
  online: boolean;
}) {
  return (
    <View className="gap-3">
      {rows.some((b) => b.booking_type === 'on_demand') && (
        <View className="flex-row items-center gap-2">
          <DecorIcon
            icon={Lightning}
            size={theme.icon.medium}
            color={theme.color.text.ownerAccent}
          />
          <Text className="min-w-0 flex-1 font-jakarta-bold text-caption text-ink-primary">
            On-Demand requests need your decision first.
          </Text>
        </View>
      )}
      {rows.map((b) => (
        <RequestCard key={b.id} booking={b} now={now} online={online} />
      ))}
    </View>
  );
}

/**
 * A request as the shopper's order slip: the reply band only when `response_deadline_at` is set, the
 * courier window for Pre-Scheduled, then who, and the money. Money leaving the drawer (the requested
 * advance) sits alone on the warning wash.
 */
function RequestCard({
  booking: b,
  now,
  online,
}: {
  booking: OwnerBooking;
  now: number;
  online: boolean;
}) {
  const parcels = b.parcels ?? [];
  const advance = requestedAdvance(b);
  const funding = codFunding(b);
  const wallet = b.service_fee_payment_method;
  const single = parcels.length === 1 ? parcels[0] : undefined;
  const first = b.shopper?.first_name;
  const type = b.booking_type as BookingType;
  const band = b.response_deadline_at ? null : bandFor(b);
  return (
    <View
      className="overflow-hidden rounded-panel bg-surface"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      {b.response_deadline_at ? (
        <ReplyBand deadline={b.response_deadline_at} now={now} live={online} />
      ) : band?.kind === 'window' ? (
        <View className="flex-row items-center gap-2 bg-booking-scheduledTint px-4 py-3">
          <DecorIcon
            icon={CalendarCheck}
            size={theme.icon.medium}
            color={theme.booking.color.scheduled}
          />
          <Text
            translate={false}
            className="min-w-0 flex-1 font-jakarta-semibold text-ink-primary type-caption"
          >
            {copy('Courier window {{dates}}', { dates: band.label })}
          </Text>
        </View>
      ) : null}
      <View className="gap-3 p-4">
        <View className="flex-row items-center gap-3">
          {isBookingType(type) ? (
            <Hidden>
              <BottleCap type={type} label={false} />
            </Hidden>
          ) : null}
          <View className="min-w-0 flex-1">
            <Text
              translate={false}
              className="font-jakarta-extrabold text-section-title text-ink-primary"
            >
              {shopperName(b)}
            </Text>
            <Text translate={false} className="text-ink-secondary type-caption">
              {copy('#{{id}} · {{type}}', {
                id: b.id,
                type: TYPE_LABEL[type] ?? '',
              })}
            </Text>
          </View>
          <View
            accessible
            accessibilityLabel={
              parcels.length === 1
                ? copy('1 parcel')
                : copy('{{count}} parcels', { count: parcels.length })
            }
            className="flex-row items-center"
          >
            <Hidden className="flex-row">
              {parcels.slice(0, 3).map((p, i) => (
                <View
                  key={p.id}
                  style={{ marginLeft: i ? -theme.space[3] : 0 }}
                >
                  <ParcelBox n="" size={theme.space[8]} />
                </View>
              ))}
            </Hidden>
            {parcels.length > 3 ? (
              <Text className="ml-1 font-jakarta-extrabold text-ink-secondary type-metadata">
                {`+${parcels.length - 3}`}
              </Text>
            ) : null}
          </View>
        </View>
        <View className="gap-2 border-t border-border pt-3">
          {!isZero(advance) && (
            <View className="-mx-4 gap-1 bg-warning-surface px-4 py-3">
              <Ledger
                label="Requested advance"
                value={peso(advance)}
                featured
              />
              <Text
                translate={false}
                className="text-ink-secondary type-caption"
              >
                {first
                  ? copy(
                      'You pay the courier; {{name}} repays you at pickup.',
                      {
                        name: first,
                      },
                    )
                  : copy(
                      'You pay the courier; the shopper repays you at pickup.',
                    )}
              </Text>
            </View>
          )}
          <Ledger
            label={parcels.length === 1 ? 'Parcel fee' : 'Parcel fees'}
            value={peso(b.service_fee)}
          />
          {single && (
            <View className="flex-row items-center gap-2">
              <DecorIcon
                icon={Package}
                size={theme.icon.small}
                color={theme.color.text.secondary}
              />
              <Text
                translate={false}
                className="min-w-0 flex-1 font-jakarta-semibold text-ink-secondary type-caption"
              >
                {single.courier_name
                  ? copy('1 {{size}} · {{courier}}', {
                      size: (
                        sizeNames[single.size_category] ?? ''
                      ).toLowerCase(),
                      courier: single.courier_name,
                    })
                  : copy('1 {{size}}', {
                      size: (
                        sizeNames[single.size_category] ?? ''
                      ).toLowerCase(),
                    })}
              </Text>
            </View>
          )}
        </View>
        {isWallet(wallet) && (
          <View className="flex-row flex-wrap items-center gap-2">
            <WalletChip wallet={wallet} />
            {!isZero(funding) && (
              <Text
                translate={false}
                className="min-w-0 shrink text-ink-secondary type-caption"
              >
                {copy('Includes {{amount}} COD funding.', {
                  amount: peso(funding),
                })}
              </Text>
            )}
          </View>
        )}
        <AppButton
          label={
            first
              ? copy("Review {{name}}'s request", { name: first })
              : 'Review request'
          }
          actor="store-owner"
          variant={b.booking_type === 'on_demand' ? 'primary' : 'sand'}
          arrow
          disabled={!online}
          onPress={() => router.push(bookingPath(b.id))}
        />
      </View>
    </View>
  );
}

/** The On-Demand reply window, from the server's `response_deadline_at` and nothing else. */
function ReplyBand({
  deadline,
  now,
  live,
}: {
  deadline: string;
  now: number;
  live: boolean;
}) {
  const left = Date.parse(deadline) - now;
  // Offline the clock would count down a window the server may already have closed, so it
  // states the deadline itself instead.
  const text = !live
    ? copy('Reply by {{time}}', { time: clock(deadline) })
    : left > 0
      ? copy('Reply in {{time}}', { time: remainingTime(left) })
      : copy('Reply window closed');
  return (
    <View className="flex-row items-center gap-2 bg-booking-urgentTint px-4 py-3">
      <DecorIcon
        icon={Clock}
        size={theme.icon.medium}
        color={theme.color.text.ownerAccent}
      />
      <Text
        translate={false}
        className="min-w-0 flex-1 font-jakarta-extrabold text-section-title text-ink-owner"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {text}
      </Text>
    </View>
  );
}

function Ledger({
  label,
  value,
  text,
  featured = false,
}: {
  label: string;
  value?: string;
  text?: string;
  featured?: boolean;
}) {
  const stacked = useLargeText();
  return (
    <View
      className={
        stacked ? 'gap-1' : 'flex-row items-baseline justify-between gap-3'
      }
    >
      <Text
        className={`min-w-0 shrink ${featured ? 'font-jakarta-bold text-body-owner text-ink-primary' : 'text-ink-secondary type-caption'}`}
      >
        {label}
      </Text>
      {value ? (
        <Text
          translate={false}
          className={`shrink-0 text-ink-primary ${featured ? 'type-money-tabular' : 'font-jakarta-extrabold text-body-owner'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {value}
        </Text>
      ) : (
        <Text
          translate={false}
          className={`min-w-0 shrink font-jakarta-semibold text-caption text-ink-primary ${stacked ? '' : 'text-right'}`}
        >
          {text}
        </Text>
      )}
    </View>
  );
}

// --- Payments: accepted bookings whose payment is still due ---

function Payments({ rows, online }: { rows: OwnerBooking[]; online: boolean }) {
  const { ready, waiting } = splitPayments(rows);
  return (
    <View className="gap-3">
      <View className="flex-row items-start gap-2">
        <DecorIcon
          icon={ShieldCheck}
          size={theme.icon.medium}
          color={theme.color.text.ownerAccent}
        />
        <Text className="min-w-0 flex-1 text-ink-primary type-caption">
          <Text className="font-jakarta-bold">
            {copy('Check your wallet first.')}
          </Text>{' '}
          {copy(
            'A payment screenshot is evidence. Confirm the actual transfer in your wallet app.',
          )}
        </Text>
      </View>
      {ready.length > 0 && (
        <View className="gap-3">
          <GroupHead title={copy('Ready to verify')} count={ready.length} />
          {ready.map((b) => (
            <PaymentCard key={b.id} booking={b} online={online} />
          ))}
        </View>
      )}
      {waiting.length > 0 && (
        <View className="gap-3">
          <GroupHead
            title={copy('Waiting for shopper')}
            count={waiting.length}
            tone="sand"
          />
          {waiting.map((b) => (
            <PaymentCard key={b.id} booking={b} online={online} waiting />
          ))}
        </View>
      )}
    </View>
  );
}

type Proof = 'shot' | 'ref' | 'cash' | 'none';

/**
 * What came in, clipped to the card: a proof photo is a mini polaroid, a typed reference a slip, cash
 * a coin, nothing yet an empty frame. Decorative: the status line beside it says the same thing.
 */
function MiniProof({ kind, wallet }: { kind: Proof; wallet?: string }) {
  const clip = (
    <View
      className="absolute -top-2 h-4 w-5 self-center rounded-control"
      style={{ backgroundColor: theme.color.border.addEdge }}
    />
  );
  if (kind === 'none')
    return (
      <Hidden>
        <View className="h-20 w-16 items-center justify-center rounded-control border-2 border-dashed border-border-add-edge bg-canvas">
          <Hourglass
            size={theme.icon.standard}
            color={theme.color.text.secondary}
          />
        </View>
      </Hidden>
    );
  if (kind === 'cash')
    return (
      <Hidden>
        <View
          className="h-20 w-16 items-center justify-center rounded-control bg-surface"
          style={{ boxShadow: theme.shadow.hangingTag }}
        >
          <View
            className="h-10 w-10 items-center justify-center rounded-pill border-2 bg-capacity-reservedSurface"
            style={{ borderColor: theme.color.decor.kraft.edge }}
          >
            <Text className="font-jakarta-extrabold text-decor-onCoin type-caption">
              ₱
            </Text>
          </View>
        </View>
      </Hidden>
    );
  return (
    <Hidden>
      <View
        className="h-20 w-16 gap-1 rounded-control bg-surface p-2"
        style={{
          boxShadow: theme.shadow.hangingTag,
          transform: [{ rotate: '-3deg' }],
        }}
      >
        {kind === 'shot' ? (
          <View className="flex-1 items-center justify-center rounded-control bg-photo-well">
            {isWallet(wallet) ? (
              <WalletMark provider={wallet} />
            ) : (
              <ImageIcon
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
            )}
          </View>
        ) : (
          <>
            <View className="h-1 rounded-pill bg-border" />
            <View className="h-1 w-3/4 rounded-pill bg-border" />
            <View className="h-1 rounded-pill bg-border" />
            {isWallet(wallet) ? (
              <View className="mt-auto">
                <WalletMark provider={wallet} size={theme.icon.medium} />
              </View>
            ) : null}
          </>
        )}
      </View>
      {clip}
    </Hidden>
  );
}

/**
 * One booking whose payment is still due. A submitted receipt makes it a proof to verify; only
 * cash still owed makes it cash at the counter; anything else is still waiting on the shopper.
 * The whole card is one control. Amounts are expected or still due, never "paid".
 */
function PaymentCard({
  booking: b,
  online,
  waiting = false,
}: {
  booking: OwnerBooking;
  online: boolean;
  waiting?: boolean;
}) {
  const stacked = useLargeText();
  const sent = submitted(b);
  const cash = onlyCashOwed(b);
  const amount = expected(b);
  // A ready row can still owe another wallet or cash; its clock then keeps running.
  const besides = waiting ? [] : owedBesides(b);
  const parcels = b.parcels?.length ?? 0;
  const shot = sent.some((r) => r.proof_available);
  const status = !waiting
    ? shot
      ? 'Proof submitted'
      : 'Reference submitted'
    : cash
      ? 'Cash at counter'
      : correcting(b)
        ? 'Correction requested'
        : 'No proof yet';
  const proof: Proof = !waiting
    ? shot
      ? 'shot'
      : 'ref'
    : cash
      ? 'cash'
      : 'none';
  const deadline = b.payment_deadline_at ? clock(b.payment_deadline_at) : null;
  const list = wallets(b);
  const name = [
    shopperName(b),
    ...list.map((w) => methodName(w)),
    amount
      ? waiting
        ? copy('{{amount}} still due', { amount: peso(amount) })
        : copy('expected {{amount}}', { amount: peso(amount) })
      : null,
    copy(status),
    ...besides.map((o) =>
      copy('{{method}} {{amount}} still due', {
        method: methodName(o.payment_method),
        amount: peso(o.amount),
      }),
    ),
    deadline ? copy('Payment deadline {{time}}', { time: deadline }) : null,
    waiting ? null : copy('Verify payment'),
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: !online }}
      disabled={!online}
      onPress={() => router.push(bookingPath(b.id))}
      className="flex-row gap-3 rounded-panel bg-surface p-4 active:bg-pressed-row"
      style={{ boxShadow: theme.shadow.pinnedNote }}
    >
      <View className="pt-2">
        <MiniProof kind={proof} wallet={list[0]} />
      </View>
      <View className="min-w-0 flex-1 gap-2">
        <Text translate={false} className="text-ink-secondary type-caption">
          <Text className="font-jakarta-extrabold text-ink-primary type-card-title">
            {shopperName(b)}
          </Text>
          {'  '}
          {parcels === 1
            ? copy('#{{id}} · 1 parcel', { id: b.id })
            : copy('#{{id}} · {{count}} parcels', { id: b.id, count: parcels })}
        </Text>
        <View className="flex-row items-center gap-2">
          <DecorIcon
            icon={waiting ? (cash ? Money : Hourglass) : ImageIcon}
            size={theme.icon.medium}
            color={
              waiting
                ? theme.booking.color.scheduled
                : theme.color.text.ownerAccent
            }
          />
          <Text className="min-w-0 flex-1 font-jakarta-bold text-ink-primary type-caption">
            {copy(status)}
          </Text>
        </View>
        <View
          className={
            stacked
              ? 'gap-2'
              : 'flex-row flex-wrap items-center justify-between gap-2'
          }
        >
          {amount ? (
            <AmountTag
              amount={peso(amount)}
              label={copy(waiting ? 'still due' : 'expected')}
              tone={waiting ? 'wait' : 'peach'}
            />
          ) : null}
          <View className="flex-row flex-wrap gap-2">
            {list.map((w) => (
              <WalletChip key={w} wallet={w} />
            ))}
          </View>
        </View>
        {besides.map((o) => (
          <Text
            key={o.payment_method}
            translate={false}
            className="font-jakarta-semibold text-caption text-booking-scheduled"
          >
            {copy('{{method}} {{amount}} still due', {
              method: methodName(o.payment_method),
              amount: peso(o.amount),
            })}
          </Text>
        ))}
        <View className="flex-row items-center gap-2">
          <DecorIcon
            icon={Clock}
            size={theme.icon.small}
            color={theme.color.text.secondary}
          />
          <Text
            translate={false}
            className="min-w-0 flex-1 text-ink-secondary type-caption"
          >
            {deadline
              ? copy('Payment deadline {{time}}', { time: deadline })
              : copy('No payment deadline')}
          </Text>
        </View>
        {/* The card is the one control; this is its label, drawn as the board's button. */}
        {!waiting && (
          <View
            className={`min-h-target flex-row items-center justify-center gap-2 rounded-card px-3 ${online ? 'bg-action-owner' : 'bg-disabled-surface'}`}
          >
            <Text
              className={`font-jakarta-bold type-label ${online ? 'text-ink-action' : 'text-disabled-foreground'}`}
            >
              Verify payment
            </Text>
            {online ? (
              <DecorIcon
                icon={CaretRight}
                size={theme.icon.small}
                color={theme.color.text.onAction}
              />
            ) : null}
          </View>
        )}
      </View>
    </Pressable>
  );
}

// --- Small pieces ---

type ChipStyle = {
  box: string;
  text: string;
  color: string;
  icon: ComponentType<IconProps>;
};
// A wallet with no brand colour of its own wears the neutral wallet chip, still named.
const OTHER_WALLET: ChipStyle = {
  box: 'bg-wallet-otherTint',
  text: 'text-wallet-other',
  color: theme.color.wallet.other,
  icon: Wallet,
};
const WALLETS: Partial<Record<WalletKind, ChipStyle>> = {
  gcash: {
    box: 'bg-wallet-gcashTint',
    text: 'text-wallet-gcash',
    color: theme.color.wallet.gcash,
    icon: Wallet,
  },
  maya: {
    box: 'bg-wallet-mayaTint',
    text: 'text-wallet-maya',
    color: theme.color.wallet.maya,
    icon: Wallet,
  },
  cash: {
    box: 'bg-disabled-surface',
    text: 'text-ink-secondary',
    color: theme.color.text.secondary,
    icon: Money,
  },
};

/**
 * The Wallet Mark Rule: a wallet's own colour lives only in this small, non-interactive chip, and
 * the chip always names the wallet. Status is a separate pill, so Maya's green never reads as paid.
 */
export function WalletChip({ wallet }: { wallet: WalletKind }) {
  const { box, text, color, icon } = WALLETS[wallet] ?? OTHER_WALLET;
  return (
    <View
      className={`flex-row items-center gap-1 self-start rounded-pill px-2 py-1 ${box}`}
    >
      <DecorIcon icon={icon} size={theme.icon.small} color={color} />
      <Text className={`font-jakarta-extrabold text-metadata ${text}`}>
        {methodName(wallet)}
      </Text>
    </View>
  );
}

function EmptyLead({ tab }: { tab: Tab }) {
  const requests = tab === 'requests';
  return (
    <TabEmpty
      art={
        requests ? (
          <BareLine />
        ) : (
          <EmptyClipboard stamp={<Stamp label="Checked" tone="ok" />} />
        )
      }
      title={copy(requests ? 'No requests right now' : 'All payments checked')}
      body={copy(
        requests
          ? 'New booking requests will appear here. Your store is ready for the next one.'
          : 'Accepted bookings will appear here while payment is still due.',
      )}
    >
      <AppButton
        label="Go to Home"
        actor="store-owner"
        variant="sand"
        onPress={goHome}
      />
    </TabEmpty>
  );
}

/** Two card-shaped placeholders while a tab first loads. No shimmer, so nothing to reduce. */
export function ListSkeleton({
  label = 'Loading bookings',
}: {
  label?: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={copy(label)}
      accessibilityState={{ busy: true }}
      className="gap-3"
    >
      {[0, 1].map((i) => (
        <View
          key={i}
          className="gap-3 rounded-panel border border-border bg-surface p-4"
        >
          <View className="h-4 w-1/2 rounded-control bg-disabled-surface" />
          <View className="h-3 w-2/3 rounded-control bg-disabled-surface" />
          <View className="h-3 rounded-control bg-disabled-surface" />
          <View className="min-h-prominent rounded-pill bg-disabled-surface" />
        </View>
      ))}
    </View>
  );
}
