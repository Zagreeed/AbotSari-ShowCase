import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CaretRight } from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { useSession } from '@/features/auth/session-provider';
import { BookingApiError } from '@/features/booking/booking-api';
import { useOnline } from '@/features/booking/booking-ui';
import { wholePeso } from '@/features/booking/booking-setup';
import { manilaToday, peso } from '@/features/booking/draft';
import { Bunting } from '@/features/welcome/duo-awning';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { useOwnerSettings } from '../application-api';
import { backTo, OfflineLine, OwnerOnly } from '../application-ui';
import {
  pendingStart,
  unknownResult,
  useAccessStatus,
  useCreditPlans,
  useCreditPurchases,
  useEarnings,
  useStartTopUp,
} from '../my-store-api';
import { weekRange } from '../owner-home';
import { Problem, Skeleton } from '../owner-chrome';
import { openCheckout, openerNavigates } from './checkout';
import { CREDITS, purchasePath, waitingOf } from './credits-screens';
import {
  BackBar,
  Facts,
  LoadCard,
  packOf,
  perCredit,
  planArt,
  Rail,
  SecureLine,
  shortPeso,
  WaitTag,
  type Pack,
} from './credits-ui';

/**
 * What a card's credits could bring in after paying for the card. An estimate from the store's own
 * service fees, never a promise. `average` is this week's service fees per parcel, in whole pesos.
 */
function estimate(
  pack: Pack,
  fees: { small: number; medium: number } | undefined,
  average: number | undefined,
) {
  if (!fees || fees.small <= 0) return undefined;
  const price = Number(pack.price);
  const each = average ?? fees.small;
  const payback = each > 0 ? Math.ceil(price / each) : Infinity;
  return {
    price,
    small: pack.credits * fees.small - price,
    medium: pack.credits * fees.medium - price,
    average: average === undefined ? undefined : pack.credits * average - price,
    payback: payback <= pack.credits ? payback : undefined,
    fees,
    perParcel: average,
  };
}

/** "₱840", or "−₱150" when the fees fall short of the card (wholePeso would print "₱-150"). */
const signedPeso = (amount: number) =>
  amount < 0
    ? `−${wholePeso(Math.abs(Math.round(amount)))}`
    : wholePeso(Math.round(amount));

function Column({
  amount,
  label,
  sum,
  less,
  mid = false,
}: {
  amount: number;
  label: string;
  sum: string;
  less: string;
  mid?: boolean;
}) {
  return (
    <View
      className={`min-w-0 flex-1 items-center gap-1 rounded-panel px-1 py-2 ${mid ? 'bg-surface' : ''}`}
    >
      <Text
        translate={false}
        className="font-jakarta-extrabold text-section-title text-ink-primary"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {signedPeso(amount)}
      </Text>
      <Text className="text-center font-jakarta-bold text-caption text-ink-primary">
        {label}
      </Text>
      <Text
        translate={false}
        className="text-center text-ink-secondary type-metadata"
      >
        {sum}
      </Text>
      <Text
        translate={false}
        className="text-center text-ink-secondary type-metadata"
      >
        {less}
      </Text>
    </View>
  );
}

/** "About ₱840 left after the ₱245 card, at your average", with the full estimate folded under it. */
function Potential({
  pack,
  guess,
}: {
  pack: Pack;
  guess: NonNullable<ReturnType<typeof estimate>>;
}) {
  const [open, setOpen] = useState(false);
  const price = wholePeso(guess.price);
  const line =
    guess.average !== undefined
      ? guess.average > 0
        ? copy(
            'About {{amount}} left after the {{price}} card, at your average.',
            { amount: wholePeso(Math.round(guess.average)), price },
          )
        : copy(
            'At your average, this card’s fees don’t cover its {{price}} price yet.',
            { price },
          )
      : guess.medium > 0
        ? copy(
            'About {{low}} to {{high}} left after the {{price}} card, at your current rates.',
            {
              low: signedPeso(guess.small),
              high: wholePeso(Math.round(guess.medium)),
              price,
            },
          )
        : copy(
            'At your current rates, this card’s fees don’t cover its {{price}} price yet.',
            { price },
          );
  const back = guess.payback
    ? copy('The first {{count}} parcels pay it back.', {
        count: guess.payback,
      })
    : '';
  const rest = guess.payback ? pack.credits - guess.payback : 0;
  const less = `− ${price}`;
  return (
    <View className="rounded-panel border border-border-sand-edge bg-panel-owner">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[line, back].filter(Boolean).join(' ')}
        accessibilityState={{ expanded: open }}
        accessibilityHint={copy('Shows how this estimate is worked out')}
        onPress={() => setOpen((was) => !was)}
        testID="see-estimate"
        className="min-h-target gap-2 p-4"
      >
        <Text translate={false} className="text-ink-primary type-body-owner">
          {[line, back].filter(Boolean).join(' ')}
        </Text>
        <View className="flex-row items-center gap-1">
          <Text className="font-jakarta-bold text-caption text-ink-owner">
            {open ? copy('Hide the estimate') : copy('See the estimate')}
          </Text>
          <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
            <CaretRight
              size={theme.icon.small}
              color={theme.color.text.ownerAccent}
            />
          </View>
        </View>
      </Pressable>
      {open ? (
        <View className="gap-3 px-4 pb-4" testID="estimate">
          <Text className="text-ink-secondary type-caption">
            {copy(
              '{{count}} credits means {{count}} parcels. Here is what their fees add up to, less the {{price}} card.',
              { count: pack.credits, price },
            )}
          </Text>
          <View className="flex-row items-end gap-2">
            <Column
              amount={guess.small}
              label={copy('All small')}
              sum={`${pack.credits} × ${wholePeso(guess.fees.small)}`}
              less={less}
            />
            {guess.average !== undefined && guess.perParcel !== undefined ? (
              <Column
                mid
                amount={guess.average}
                label={copy('Your average')}
                sum={`${pack.credits} × ${wholePeso(guess.perParcel)}`}
                less={less}
              />
            ) : null}
            <Column
              amount={guess.medium}
              label={copy('All medium')}
              sum={`${pack.credits} × ${wholePeso(guess.fees.medium)}`}
              less={less}
            />
          </View>
          {guess.payback ? (
            <View className="gap-2">
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className="h-4 flex-row overflow-hidden rounded-control border border-border"
              >
                <View
                  className="bg-decor-kraft-right"
                  style={{ flex: guess.payback }}
                />
                <View className="bg-accent-peach" style={{ flex: rest }} />
              </View>
              <View className="flex-row flex-wrap gap-x-4 gap-y-1">
                <Text className="font-jakarta-bold text-caption text-ink-primary">
                  {copy('First {{count}} parcels pay back {{price}}', {
                    count: guess.payback,
                    price,
                  })}
                </Text>
                {rest > 0 ? (
                  <Text className="font-jakarta-bold text-caption text-ink-primary">
                    {copy('Next {{count}} are yours', { count: rest })}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}
          <Text className="text-ink-secondary type-metadata">
            {guess.perParcel !== undefined
              ? copy(
                  'Estimates from this card’s {{price}} price, your current fees ({{small}} small, {{medium}} medium) and your average this week of {{average}} per parcel. What you earn depends on the parcels you receive. COD conversion fees would be extra.',
                  {
                    price,
                    small: wholePeso(guess.fees.small),
                    medium: wholePeso(guess.fees.medium),
                    average: wholePeso(guess.perParcel),
                  },
                )
              : copy(
                  'Estimates from this card’s {{price}} price and your current fees ({{small}} small, {{medium}} medium). What you earn depends on the parcels you receive. COD conversion fees would be extra.',
                  {
                    price,
                    small: wholePeso(guess.fees.small),
                    medium: wholePeso(guess.fees.medium),
                  },
                )}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * One card's page: what it holds, what it could earn, and Pay. Pay starts one top-up on the server
 * and opens its PayMongo checkout; whatever the tab does, the top-up's own page reads the result.
 */
export function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();
  const owner = String(session.user?.id ?? '');
  const plans = useCreditPlans();
  const access = useAccessStatus();
  const purchases = useCreditPurchases();
  const settings = useOwnerSettings();
  const earnings = useEarnings(weekRange(manilaToday()));
  const start = useStartTopUp(owner);
  const online = useOnline();
  const [problem, setProblem] = useState<string>();
  // A start left unanswered (even before a remount) keeps its key, and says so until settled.
  const [unknown, setUnknown] = useState(() => pendingStart(owner, Number(id)));
  const plan = plans.data?.find((p) => String(p.id) === id);
  const waiting = waitingOf(purchases.data?.pages);
  const leave = backTo(CREDITS);

  if (!plan)
    return (
      <OwnerOnly>
        <AppScreen
          testID="credit-plan"
          header={<BackBar onBack={leave} brand />}
        >
          <View className="gap-6 py-4">
            {plans.error && !plans.data ? (
              <Problem
                title={copy('This card didn’t load')}
                body={plans.error.message}
                retry={() => void plans.refetch()}
                retryLabel={copy('Reload credit packs')}
              />
            ) : !plans.data ? (
              <Skeleton />
            ) : (
              <Problem
                title={copy('This card isn’t on sale now')}
                body={copy('Pick another card from the rack.')}
              >
                <AppButton
                  label="Pick a card"
                  actor="store-owner"
                  onPress={() => router.replace(CREDITS)}
                />
              </Problem>
            )}
          </View>
        </AppScreen>
      </OwnerOnly>
    );

  const pack = packOf(plan);
  const art = planArt(plan.code);
  const ready = access.data?.available_credits;
  const parcels = earnings.data?.completed_parcels ?? 0;
  const guess = estimate(
    pack,
    settings.data
      ? {
          small: Number(settings.data.small_parcel_fee),
          medium: Number(settings.data.medium_parcel_fee),
        }
      : undefined,
    // Service fees only (the footnote says conversion fees are extra), in whole pesos so the line
    // and its "35 × ₱31" working agree.
    earnings.data && parcels > 0
      ? Math.round(Number(earnings.data.service_fee_total) / parcels)
      : undefined,
  );
  const paused = access.data?.credit_checkout_available === false;

  function pay() {
    if (start.isPending || !plan) return;
    setProblem(undefined);
    start.mutate(plan.id, {
      onSuccess: async (purchase) => {
        setUnknown(false);
        // A replayed start can come back already settled: its page says how.
        if (purchase.status !== 'pending' || !purchase.checkout_url) {
          router.replace(purchasePath(purchase.id));
          return;
        }
        try {
          const exit = await openCheckout(purchase.checkout_url);
          if (!openerNavigates(exit)) return;
          router.replace({
            pathname: '/store-owner/credits/purchases/[id]',
            params: {
              id: String(purchase.id),
              via: exit === 'returned' ? 'return' : 'dismissed',
            },
          });
        } catch (error) {
          // The top-up exists and waits: its tag appears above, and Continue picks it up.
          setProblem((error as Error).message);
        }
      },
      onError: (caught) => {
        const error = caught as BookingApiError;
        if (unknownResult(error)) {
          setUnknown(true);
          void purchases.refetch();
          return;
        }
        setUnknown(false);
        if (error.code === 'CREDIT_PURCHASE_OPEN') void purchases.refetch();
        setProblem(
          error.status === 429
            ? copy('Too many tries just now. Wait a minute, then pay again.')
            : error.code
              ? error.message
              : (Object.values(error.fields).flat()[0] ?? error.message),
        );
      },
    });
  }

  // The end of the page, not a pinned bar: Pay comes after the card's facts.
  const actions = (
    <View className="gap-2 pt-2">
      {waiting ? (
        <>
          {problem ? <InlineNotice tone="danger" message={problem} /> : null}
          <WaitTag
            flat
            purchase={waiting}
            onContinue={() => router.push(purchasePath(waiting.id))}
          />
          <AppButton
            label={copy('Pay {{amount}}', { amount: peso(plan.price) })}
            actor="store-owner"
            disabled
            onPress={() => undefined}
            testID="pay"
          />
          <Text className="text-center text-ink-secondary type-caption">
            {copy('Finish or cancel {{plan}} #{{id}} first.', {
              plan: waiting.plan_name,
              id: waiting.id,
            })}
          </Text>
        </>
      ) : paused ? (
        <>
          <AppButton
            label="Buying credits is paused"
            actor="store-owner"
            disabled
            onPress={() => undefined}
            testID="pay"
          />
          <Text className="text-center text-ink-secondary type-caption">
            {copy(
              'Credit checkout isn’t available right now. Your ready credits still work.',
            )}
          </Text>
        </>
      ) : (
        <>
          {unknown ? (
            <View className="gap-2">
              <InlineNotice
                tone="warning"
                message={copy('We couldn’t confirm your top-up started')}
                detail={copy(
                  'Check your top-ups first. Pay sends this same top-up again, so it can’t open twice.',
                )}
              />
              <AppButton
                label="Check my top-ups"
                actor="store-owner"
                variant="sand"
                size="compact"
                loading={purchases.isFetching}
                onPress={() => void purchases.refetch()}
                testID="check-topups"
              />
            </View>
          ) : problem ? (
            <InlineNotice tone="danger" message={problem} />
          ) : access.error && !access.data ? (
            // Pay waits on whether checkout is open; without that answer it stays off, and says why.
            <View className="gap-2">
              <InlineNotice
                tone="warning"
                message={copy('Your credit counts didn’t load')}
                detail={copy('Pay opens once they do.')}
              />
              <AppButton
                label="Reload credits"
                actor="store-owner"
                variant="sand"
                size="compact"
                loading={access.isFetching}
                onPress={() => void access.refetch()}
                testID="reload-access"
              />
            </View>
          ) : (
            <Text className="text-center text-ink-secondary type-caption">
              {copy(
                'GCash or Maya. Credits are added as soon as payment goes through.',
              )}
            </Text>
          )}
          <AppButton
            label={copy('Pay {{amount}}', { amount: peso(plan.price) })}
            actor="store-owner"
            loading={start.isPending}
            // After an unknown start, Pay waits for the top-ups to be re-read before it can resend.
            disabled={
              start.isPending ||
              !online ||
              !access.data ||
              (unknown && purchases.isFetching)
            }
            onPress={pay}
            testID="pay"
          />
          <SecureLine />
        </>
      )}
    </View>
  );

  return (
    <OwnerOnly>
      <AppScreen testID="credit-plan" header={<BackBar onBack={leave} brand />}>
        <View className="gap-6 pb-4">
          <View className="items-center pt-10">
            <Bunting compact />
            <Rail short />
            <View
              className="h-4 rounded-control bg-ink-secondary"
              style={{ width: theme.border.focus }}
            />
            <View style={{ transform: [{ rotate: '-2deg' }] }}>
              <LoadCard pack={pack} size="big" />
            </View>
            <Text
              accessibilityRole="header"
              accessibilityLabel={
                art.gloss ? `${plan.name}: ${copy(art.gloss)}` : plan.name
              }
              translate={false}
              className="mt-4 text-center font-jakarta-bold text-ink-secondary type-body-owner"
            >
              {art.gloss ? copy(art.gloss) : plan.name}
            </Text>
          </View>
          <OfflineLine
            consequence={copy('You can pay once you’re back online.')}
          />
          <View
            accessible
            accessibilityLabel={
              ready === undefined
                ? copy('{{count}} credits from {{plan}}', {
                    count: plan.parcel_credits,
                    plan: plan.name,
                  })
                : copy(
                    '{{ready}} ready now plus {{count}} from {{plan}} makes {{total}} once paid',
                    {
                      ready,
                      count: plan.parcel_credits,
                      plan: plan.name,
                      total: ready + plan.parcel_credits,
                    },
                  )
            }
            className="flex-row items-center justify-between gap-1 rounded-panel bg-tint-owner px-3 py-3"
            testID="ticket-math"
          >
            {[
              [ready === undefined ? '–' : String(ready), copy('ready now')],
              ['+', ''],
              [
                String(plan.parcel_credits),
                copy('from {{plan}}', { plan: plan.name }),
              ],
              ['=', ''],
              [
                ready === undefined ? '–' : String(ready + plan.parcel_credits),
                copy('once paid'),
              ],
            ].map(([value, label], i) =>
              label ? (
                <View key={i} className="min-w-0 flex-1 items-center">
                  <Text
                    translate={false}
                    className={`font-jakarta-extrabold text-tally-count ${i === 4 ? 'text-ink-owner' : 'text-ink-primary'}`}
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {value}
                  </Text>
                  <Text
                    translate={false}
                    className="text-center font-jakarta-bold text-ink-on-owner-tint type-metadata"
                  >
                    {label}
                  </Text>
                </View>
              ) : (
                <Text
                  key={i}
                  className="font-jakarta-extrabold text-section-title text-ink-on-owner-tint"
                >
                  {value}
                </Text>
              ),
            )}
          </View>
          {guess ? <Potential pack={pack} guess={guess} /> : null}
          <Facts
            rows={[
              [copy('Credits on this card'), String(plan.parcel_credits)],
              [
                copy('Covers'),
                copy('your next {{count}} parcels', {
                  count: plan.parcel_credits,
                }),
              ],
              [
                copy('One-time price'),
                copy('{{price}}, {{each}} per credit', {
                  price: wholePeso(plan.price),
                  each: shortPeso(perCredit(pack)),
                }),
              ],
              [copy('Expiry'), copy('Never')],
              [copy('Renewal'), copy('No automatic renewal')],
            ]}
          />
          {actions}
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}
