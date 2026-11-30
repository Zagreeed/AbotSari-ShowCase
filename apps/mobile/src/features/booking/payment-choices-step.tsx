import { useEffect, useRef, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  View,
  type View as ViewNode,
} from 'react-native';
import {
  Clock,
  HandCoins,
  Lock,
  Money,
  PersonSimpleWalk,
  Storefront,
  Wallet,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { InlineNotice } from '@/components/ui/inline-notice';
import { AppButton } from '@/components/ui/app-button';
import { Choice, SelectionIndicator, WalletMark } from './booking-ui';
import { BoardNotice } from './booking-setup';
import { ParcelBox } from './booking-line';
import type { Method, Store } from './booking-api';
import {
  cents,
  decimal,
  deferredCashFee,
  methodName,
  peso,
  type Draft,
  type ParcelDraft,
} from './draft';
import { isWallet, WALLETS, type EWallet } from './wallets';

type Provider = EWallet;

// Stable components, one per wallet, so `Choice` does not remount its icon on every render.
const WALLET_ICONS = {} as Record<EWallet, () => ReactElement>;
for (const wallet of WALLETS) {
  const Icon = () => <WalletMark provider={wallet} />;
  Icon.displayName = `${wallet}Icon`;
  WALLET_ICONS[wallet] = Icon;
}
const methodIcon = (method: Method) =>
  method === 'cash' ? Money : WALLET_ICONS[method];

// A sub-option of the selected funding choice: lighter border, radius and height than
// the parent `Choice`, so the nesting reads without relying on indentation alone.
function ProviderChoice({
  provider,
  accessibilityLabel,
  selected,
  onPress,
}: {
  provider: Provider;
  accessibilityLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`min-h-target flex-row items-center gap-3 rounded-card border p-3 active:opacity-80 ${selected ? 'border-action-shopper bg-booking-walkSurface' : 'border-booking-storeBorder bg-surface'}`}
    >
      <WalletMark provider={provider} />
      <Text className="min-w-0 flex-1 font-jakarta-semibold text-label text-ink-primary">
        {methodName(provider)}
      </Text>
      <SelectionIndicator selected={selected} />
    </Pressable>
  );
}

// Deferred COD is the one place cash still belongs on an On-Demand booking: the shopper is at the
// counter by then. The copy has to separate that from the fee, which is always paid online first.
function deferredDetail(cod: NonNullable<Store['cod_options']>): string {
  const limit = `Shared booking limit: ${peso(cod.max_deferred_cod_amount)}.`;
  const premium = Number(cod.deferred_cod_premium_rate);
  return Number.isFinite(premium) && premium > 0
    ? `Deferred COD. The store pays the courier for you; when you claim, you repay it plus a ${premium}% premium, in cash. ${limit}`
    : `Deferred COD. The store pays the courier for you; when you claim, you repay it in cash. ${limit}`;
}

export const CASH_UNSUPPORTED =
  'This store does not take cash, so it cannot settle a Deferred COD booking at the counter. Fund the parcel online instead, or pick another store.';

export const CASH_ONLY_STORE =
  'This store takes cash only, so it can only take Walk-In bookings. Change to Walk-In, or pick another store.';

/**
 * The service fee when the whole booking settles at the counter. It is a statement, not a control:
 * cash is the only method the server accepts here, so offering a radio group would be offering a
 * choice that does not exist.
 *
 * The group sits above the COD funding rows that cause the lock, so a screen-reader user can pass
 * it before the answer changes underneath them. That is why the change is announced.
 */
function LockedCashFee() {
  const announced = useRef(false);
  useEffect(() => {
    if (announced.current) return;
    announced.current = true;
    AccessibilityInfo.announceForAccessibility(
      copy(
        'Service fee set to cash, paid at the store when you claim, because this booking uses Deferred COD.',
      ),
    );
  }, []);
  return (
    <View
      accessible
      accessibilityLabel={copy(
        'Service-fee payment: Cash. Paid at the store when you claim, together with the COD amount. This cannot be changed while every COD parcel uses Deferred COD.',
      )}
      className="min-h-target flex-row items-center gap-3 rounded-card border border-booking-storeBorder bg-disabled-surface p-3"
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Money size={theme.icon.standard} color={theme.color.text.secondary} />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <Text className="font-jakarta-semibold text-label text-ink-primary">
          Cash · paid at the counter
        </Text>
        <Text className="font-jakarta text-caption text-ink-secondary">
          {
            'With the COD, when you claim. It stays cash while every COD parcel uses Deferred COD.'
          }
        </Text>
      </View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Lock size={theme.icon.medium} color={theme.color.text.secondary} />
      </View>
    </View>
  );
}

/**
 * Whether this store leaves the shopper any COD funding option at all. Only Walk-In has a cash path,
 * so a store with digital prefunding disabled and Deferred COD unavailable offers a remote booking
 * nothing — and a group that renders empty while Continue still demands an answer is a dead end.
 */
export function hasCodFunding(
  draft: Draft,
  methods: Method[],
  cod: Store['cod_options'] | undefined,
  deferredCodEligible: boolean,
): boolean {
  return (['cash', 'digital', 'deferred'] as const).some((funding) =>
    offersFunding(funding, draft, methods, cod, deferredCodEligible),
  );
}

/**
 * The store's cap on COD sent online, summed over the whole booking. `CodPricingService` refuses
 * any quote over it (DIGITAL_COD_MAXIMUM_EXCEEDED), so without this mirror the wizard let a
 * booking reach the review with a price that could never load. Null when within the cap.
 */
export function digitalCodOverLimit(
  draft: Draft,
  cod: Store['cod_options'] | undefined,
): { message: string; first: number } | null {
  if (!cod) return null;
  let total = 0;
  let first = -1;
  draft.parcels.forEach((p, i) => {
    if (!p.isCod) return;
    const online =
      p.funding === 'digital'
        ? p.codAmount
        : p.funding === 'mixed'
          ? p.digitalAmount
          : '';
    try {
      const amount = online.trim() ? cents(online.trim()) : 0;
      if (amount <= 0) return;
      total += amount;
      if (first < 0) first = i;
    } catch {
      // An amount that does not parse is the parcel step's error to show, not this one's.
    }
  });
  let max = 0;
  try {
    max = cents(cod.max_digital_cod_amount ?? '0');
  } catch {
    max = 0;
  }
  if (total <= max) return null;
  return {
    first,
    message: copy(
      'This store takes up to {{max}} of COD sent online per booking, and this booking sends {{total}}. Lower a COD amount, or book some parcels separately.',
      { max: peso(decimal(max)), total: peso(decimal(total)) },
    ),
  };
}

/**
 * Whether this store offers that COD funding mode right now: the same conditions that draw its
 * radio. A choice restored from an earlier draft can outlive the store setting that allowed it.
 */
export function offersFunding(
  funding: NonNullable<ParcelDraft['funding']>,
  draft: Draft,
  methods: Method[],
  cod: Store['cod_options'] | undefined,
  deferredCodEligible: boolean,
): boolean {
  switch (funding) {
    case 'cash':
      return methods.includes('cash') && draft.type === 'walk_in';
    case 'digital':
      return !!cod?.digital_prefunding_enabled;
    case 'mixed':
      // No radio offers mixed funding, so a mixed choice can only be stale.
      return false;
    case 'deferred':
      return (
        draft.type === 'on_demand' &&
        !!cod?.deferred_cod_enabled &&
        deferredCodEligible
      );
  }
}

export function PaymentChoicesStep({
  draft,
  methods,
  cod,
  deferredCodEligible,
  onMethod,
  onPatch,
  onChangeToWalkIn,
  showUnanswered = false,
  onRegisterFunding,
}: {
  draft: Draft;
  methods: Method[];
  cod?: Store['cod_options'];
  deferredCodEligible: boolean;
  onMethod: (method: Method) => void;
  onPatch: (index: number, changes: Partial<ParcelDraft>) => void;
  /** A cash-only store can only take Walk-In: this goes back through the change-type sheet. */
  onChangeToWalkIn: () => void;
  /** Set once Continue has found an unanswered group; before that the rows are simply open. */
  showUnanswered?: boolean;
  onRegisterFunding?: (index: number, node: ViewNode | null) => void;
}) {
  const onDemand = draft.type === 'on_demand';
  const cashAtClaim = deferredCashFee(draft);
  const fundingAvailable = hasCodFunding(
    draft,
    methods,
    cod,
    deferredCodEligible,
  );
  const rate = Number(cod?.effective_conversion_rate ?? 0);
  const overLimit = digitalCodOverLimit(draft, cod);
  return (
    <View className="gap-5">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-ink-primary type-screen-title"
      >
        How will you pay?
      </Text>
      <View className="gap-3">
        <Text
          accessibilityRole="header"
          className="font-jakarta-bold text-ink-primary type-section-title"
        >
          The service fee
        </Text>
        {cashAtClaim ? (
          // The fee is cash here, so a store that does not take cash cannot settle this booking at
          // all. Say so where the choice was made rather than letting creation fail at the server.
          methods.includes('cash') ? (
            <LockedCashFee />
          ) : (
            <InlineNotice tone="danger" message={CASH_UNSUPPORTED} />
          )
        ) : methods.length === 0 ? (
          <BoardNotice
            tone="danger"
            title="This store takes cash only"
            body="So it can only take Walk-In bookings. Change to Walk-In, or pick another store."
          >
            <AppButton
              label="Change to Walk-In"
              variant="secondary"
              size="compact"
              icon={PersonSimpleWalk}
              onPress={onChangeToWalkIn}
            />
          </BoardNotice>
        ) : (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Service-fee payment"
            className="gap-2 rounded-panel border-frame border-border-sand-edge bg-surface p-3"
          >
            {methods.map((method) => (
              <Choice
                key={method}
                presentation="booking"
                icon={methodIcon(method)}
                label={methodName(method)}
                detail={
                  method === 'cash'
                    ? 'At the counter. The owner confirms the cash before your booking starts.'
                    : 'Transfer, then send the receipt. After the store accepts.'
                }
                selected={draft.method === method}
                onPress={() => onMethod(method)}
              />
            ))}
          </View>
        )}
        {/* Under the fee it qualifies, as on the board. */}
        <BoardNotice
          tone="tint"
          icon={Clock}
          title="Nothing is paid now"
          body={
            cashAtClaim
              ? 'With Deferred COD, everything is paid in cash at the counter when you claim.'
              : 'You pay after the store accepts. Here you only choose how.'
          }
        />
      </View>
      {draft.parcels.some((p) => p.isCod) ? (
        <Text
          accessibilityRole="header"
          className="font-jakarta-bold text-ink-primary type-section-title"
        >
          Who pays the courier?
        </Text>
      ) : null}
      {draft.parcels.map(
        (parcel, index) =>
          parcel.isCod && (
            <View
              key={index}
              ref={(node) => onRegisterFunding?.(index, node)}
              collapsable={false}
              className="gap-3"
            >
              <View className="flex-row items-center gap-3">
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <ParcelBox n={index + 1} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="text-ink-secondary type-metadata">
                    {copy('Parcel {{n}} · cash on delivery', { n: index + 1 })}
                  </Text>
                  <Text
                    translate={false}
                    className="font-jakarta-extrabold text-ink-primary type-section-title"
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {peso(parcel.codAmount || '0')}
                  </Text>
                </View>
              </View>
              {!fundingAvailable && (
                <InlineNotice
                  tone="danger"
                  message={
                    draft.type === 'walk_in'
                      ? 'This store cannot fund a COD parcel. Pick another store.'
                      : `This store cannot fund a COD parcel for ${onDemand ? 'an On-Demand' : 'a Pre-Scheduled'} booking. Go back and choose Walk-In, or pick another store.`
                  }
                />
              )}
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={`COD funding for parcel ${index + 1}`}
                className="gap-3"
              >
                {methods.includes('cash') && draft.type === 'walk_in' && (
                  <Choice
                    presentation="booking"
                    icon={HandCoins}
                    label="You hand it over in cash"
                    detail="At the counter, with the store owner."
                    selected={parcel.funding === 'cash'}
                    onPress={() => onPatch(index, { funding: 'cash' })}
                  />
                )}
                {cod?.digital_prefunding_enabled && (
                  <View className="gap-3">
                    <Choice
                      presentation="booking"
                      icon={Wallet}
                      label="You send it online first"
                      detail={copy('By {{wallets}}, after the store accepts.', {
                        wallets: cod.supported_digital_providers
                          .map(methodName)
                          .join(' or '),
                      })}
                      selected={parcel.funding === 'digital'}
                      onPress={() =>
                        onPatch(index, {
                          funding: 'digital',
                          provider:
                            cod.supported_digital_providers.find(isWallet) ??
                            parcel.provider,
                        })
                      }
                    />
                    {parcel.funding === 'digital' && (
                      <View className="ml-4 gap-3 border-l-2 border-action-shopper pb-2 pl-4">
                        <Text className="text-ink-primary type-label">
                          Send it by
                        </Text>
                        <View
                          accessibilityRole="radiogroup"
                          accessibilityLabel={`Digital provider for parcel ${index + 1}`}
                          className="gap-2"
                        >
                          {cod.supported_digital_providers.map((provider) => (
                            <ProviderChoice
                              key={provider}
                              provider={provider as Provider}
                              accessibilityLabel={`${methodName(provider)} for parcel ${index + 1}`}
                              selected={parcel.provider === provider}
                              onPress={() =>
                                onPatch(index, {
                                  provider: provider as Provider,
                                })
                              }
                            />
                          ))}
                        </View>
                        <Text className="font-jakarta text-caption text-ink-secondary">
                          {rate > 0
                            ? copy(
                                'A {{rate}}% conversion fee applies to COD sent online. The price board shows it.',
                                { rate },
                              )
                            : 'No conversion fee at this store. The price board shows the total.'}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
                {onDemand &&
                  cod?.deferred_cod_enabled &&
                  deferredCodEligible && (
                    <Choice
                      presentation="booking"
                      icon={Storefront}
                      label="The store pays first"
                      detail={deferredDetail(cod)}
                      selected={parcel.funding === 'deferred'}
                      onPress={() => onPatch(index, { funding: 'deferred' })}
                    />
                  )}
              </View>
              {showUnanswered && !parcel.funding && fundingAvailable && (
                <InlineNotice
                  tone="danger"
                  message={`Choose who pays the courier for parcel ${index + 1}.`}
                />
              )}
            </View>
          ),
      )}
      {overLimit ? (
        <InlineNotice tone="danger" message={overLimit.message} />
      ) : null}
    </View>
  );
}
