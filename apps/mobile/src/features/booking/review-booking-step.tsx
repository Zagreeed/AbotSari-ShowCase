import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  ArrowClockwise,
  CaretDown,
  CaretUp,
  PencilSimple,
  Plus,
  Receipt,
  ShieldCheck,
  Trash,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { InlineNotice } from '@/components/ui/inline-notice';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { Quote } from './booking-api';
import { BoardLine, ParcelBox, Stamp, unavailableCopy } from './booking-line';
import { BoardNotice, wholePeso } from './booking-setup';
import {
  cents,
  dateRangeLabel,
  decimal,
  deferredCashFee,
  groupedQuote,
  methodName,
  peso,
  type Draft,
  type ParcelDraft,
} from './draft';
import { parcelCategory } from './parcel-category';

type Props = {
  draft: Draft;
  storeName: string;
  quote?: Quote;
  valid: boolean;
  refreshing: boolean;
  quoteError?: string;
  /** The server refused this booking as it stands (4xx), so `quoteError` is its reason. */
  quoteRejected?: boolean;
  /** Over the store's online-COD cap: the quote is not even asked for. */
  codLimit?: string;
  /** The quote moved after the policy was ticked, so the tick was cleared. */
  changed: boolean;
  submitting: boolean;
  terms?: string;
  acknowledged: boolean;
  acknowledgementDisabled: boolean;
  onAcknowledgement: (checked: boolean) => void;
  onEditPayment: () => void;
  onEditParcel: (index: number) => void;
  onRemoveParcel: (index: number) => void;
  onAddParcel: () => void;
  onEditNote: () => void;
  onRefreshQuote: () => void;
};

function Chip({ children, cod = false }: { children: string; cod?: boolean }) {
  return (
    <View
      className={`rounded-pill px-2 py-[2px] ${cod ? 'border border-booking-scheduled bg-warning-surface' : 'bg-sand-well'}`}
    >
      <Text
        translate={false}
        className={`font-jakarta-semibold type-metadata ${cod ? 'text-booking-scheduled' : 'text-ink-primary'}`}
      >
        {children}
      </Text>
    </View>
  );
}

const funding = (p: ParcelDraft) =>
  p.funding === 'deferred'
    ? 'Store pays first'
    : p.funding === 'cash'
      ? 'Cash at the counter'
      : p.funding === 'digital'
        ? copy('By {{wallet}}', { wallet: methodName(p.provider) })
        : p.funding === 'mixed'
          ? copy('Cash and {{wallet}}', { wallet: methodName(p.provider) })
          : null;

export function ReviewBookingStep({
  draft,
  storeName,
  quote,
  valid,
  refreshing,
  quoteError,
  quoteRejected = false,
  codLimit,
  changed,
  submitting,
  terms,
  acknowledged,
  acknowledgementDisabled,
  onAcknowledgement,
  onEditPayment,
  onEditParcel,
  onRemoveParcel,
  onAddParcel,
  onEditNote,
  onRefreshQuote,
}: Props) {
  const [policyOpen, setPolicyOpen] = useState(false);
  const cashAtClaim = deferredCashFee(draft);
  // On-Demand ends on one figure: the server's grand total plus each Deferred repayment due at the
  // counter, which the grand total leaves out. The lines above it stop being big.
  const onDemand = draft.type === 'on_demand';
  const total = quote
    ? cents(quote.payment_breakdown.totals.grand_total) +
      quote.deferred_reimbursement_estimates.reduce(
        (sum, estimate) => sum + cents(estimate.cash.total_due ?? '0'),
        0,
      )
    : 0;
  const unavailable = !!quote && !quote.is_available;
  const room = 5 - draft.parcels.length;
  return (
    <View className="gap-5">
      <View className="gap-1">
        <Text
          accessibilityRole="header"
          className="font-jakarta-bold text-ink-primary type-screen-title"
        >
          Check your parcels
        </Text>
        <Text translate={false} className="text-ink-secondary type-caption">
          {copy(
            'This is what {{store}} will see. Tap Edit to change a parcel.',
            {
              store: storeName,
            },
          )}
        </Text>
      </View>
      {changed ? (
        <BoardNotice
          tone="warn"
          title="The prices changed while you were here"
          body="The price board below has the new prices. Check them, then tick the box under it to send."
        />
      ) : null}
      {unavailable ? (
        <BoardNotice
          tone="danger"
          title="This store can’t take this booking right now"
          body={unavailableCopy(quote.unavailable_reasons).join(' ')}
        />
      ) : null}
      {!valid && !codLimit ? (
        <InlineNotice
          tone="warning"
          message="Complete all parcel details and payment choices to get an estimate."
        />
      ) : null}

      <View className="gap-3">
        {draft.parcels.map((parcel, index) => {
          const fee = quote?.line_items[index]?.allocated_fee;
          const when =
            draft.type === 'pre_scheduled' && parcel.expectedUntil
              ? dateRangeLabel(parcel.expectedFrom, parcel.expectedUntil)
              : null;
          return (
            <View
              key={index}
              className="gap-2 rounded-panel border border-border-sand-edge bg-surface p-3"
            >
              <View className="flex-row items-start gap-3">
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <ParcelBox n={index + 1} />
                </View>
                <View className="min-w-0 flex-1 gap-2">
                  <Text
                    accessibilityRole="header"
                    className="font-jakarta-bold text-ink-primary type-card-title"
                  >
                    {copy('Parcel {{n}}: {{what}}', {
                      n: index + 1,
                      what: parcelCategory(parcel.category).label,
                    })}
                  </Text>
                  <View className="flex-row flex-wrap gap-1">
                    <Chip>{parcel.size === 'medium' ? 'Medium' : 'Small'}</Chip>
                    {parcel.isCod ? (
                      <Chip cod>{`COD ${peso(parcel.codAmount || '0')}`}</Chip>
                    ) : (
                      <Chip>Prepaid</Chip>
                    )}
                    {parcel.isCod && funding(parcel) ? (
                      <Chip>{funding(parcel)!}</Chip>
                    ) : null}
                    {when ? <Chip>{when}</Chip> : null}
                  </View>
                  {/* Short words in one row under the parcel, as on the board; "Edit parcel 2"
                      plus "Remove parcel 2" wrapped to two rows at Large text. */}
                  <View className="flex-row items-center gap-2 pt-1">
                    <AppButton
                      label="Edit"
                      accessibilityLabel={copy('Edit parcel {{n}}', {
                        n: index + 1,
                      })}
                      variant="tonal"
                      size="compact"
                      icon={PencilSimple}
                      disabled={submitting}
                      onPress={() => onEditParcel(index)}
                    />
                    {draft.parcels.length > 1 ? (
                      <AppButton
                        label="Remove"
                        accessibilityLabel={copy('Remove parcel {{n}}', {
                          n: index + 1,
                        })}
                        variant="ghost"
                        tone="danger"
                        size="compact"
                        icon={Trash}
                        disabled={submitting}
                        onPress={() => onRemoveParcel(index)}
                      />
                    ) : null}
                  </View>
                </View>
                {fee ? (
                  <View className="rounded-control bg-accent-peach px-2">
                    <Text
                      translate={false}
                      className="font-jakarta-extrabold text-ink-primary type-caption"
                    >
                      {wholePeso(fee)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
        {room > 0 && !unavailable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy(
              'Add another parcel ({{room}} more allowed)',
              {
                room,
              },
            )}
            accessibilityState={{ disabled: submitting }}
            disabled={submitting}
            onPress={onAddParcel}
            className="min-h-target flex-row items-center justify-center gap-2 rounded-panel border border-dashed border-border-add-edge active:opacity-80"
          >
            <Plus size={theme.icon.medium} color={theme.color.action.shopper} />
            <Text className="font-jakarta-semibold text-action-shopper type-label">
              {copy('Add another parcel ({{room}} more allowed)', { room })}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View
        accessibilityState={{ busy: refreshing }}
        className="gap-2 rounded-panel border-2 border-action-shopper bg-canvas px-4 pb-3 pt-4"
      >
        <View className="flex-row items-center gap-2">
          <Receipt
            size={theme.icon.medium}
            color={theme.color.action.shopper}
          />
          <Text
            accessibilityRole="header"
            className="min-w-0 flex-1 font-jakarta-bold text-ink-primary type-label"
          >
            What you’ll pay
          </Text>
          {refreshing ? (
            <Text
              accessibilityLiveRegion="polite"
              className="font-jakarta-semibold text-ink-secondary type-metadata"
            >
              Updating prices…
            </Text>
          ) : null}
        </View>
        {unavailable ? (
          <Stamp label="Can’t send now" tone="hold" small />
        ) : null}
        {codLimit ? (
          <BoardNotice
            tone="danger"
            title="Too much COD sent online for this store"
            body={codLimit}
          >
            <AppButton
              label="Edit how you’ll pay"
              variant="secondary"
              size="compact"
              icon={PencilSimple}
              onPress={onEditPayment}
            />
          </BoardNotice>
        ) : quoteError && quoteRejected ? (
          <BoardNotice
            tone="danger"
            title="This booking can’t be priced as it is"
            body={quoteError}
          >
            <AppButton
              label="Edit how you’ll pay"
              variant="secondary"
              size="compact"
              icon={PencilSimple}
              onPress={onEditPayment}
            />
          </BoardNotice>
        ) : quoteError ? (
          <BoardNotice
            tone="danger"
            title="We couldn’t price this booking"
            body="Check your connection, then try again. Sending stays off until the prices load."
          >
            <AppButton
              label="Try again"
              variant="secondary"
              size="compact"
              icon={ArrowClockwise}
              onPress={onRefreshQuote}
            />
          </BoardNotice>
        ) : quote && draft.method ? (
          <View className={refreshing ? 'gap-2 opacity-40' : 'gap-2'}>
            <BoardLine
              label="Service fee"
              sub={
                quote.line_items.length > 1
                  ? copy('{{count}} parcels: {{fees}}', {
                      count: quote.line_items.length,
                      fees: quote.line_items
                        .map((item) => wholePeso(item.allocated_fee))
                        .join(' + '),
                    })
                  : undefined
              }
              amount={peso(quote.combined_service_fee)}
            />
            {cashAtClaim
              ? null
              : quote.payment_breakdown.cod.parcels.map((cod, i) => {
                  const principal =
                    cents(cod.cash_cod_amount) + cents(cod.digital_cod_amount);
                  if (principal <= 0) return null;
                  return (
                    <BoardLine
                      key={i}
                      label={copy('COD for parcel {{n}}', {
                        n: cod.parcel_index + 1,
                      })}
                      sub={
                        cents(cod.digital_cod_amount) > 0
                          ? copy('Sent online, by {{wallet}}', {
                              wallet: methodName(cod.digital_payment_provider),
                            })
                          : 'Handed over in cash'
                      }
                      amount={peso(decimal(principal))}
                    />
                  );
                })}
            {cents(quote.payment_breakdown.totals.cod_conversion_fee) > 0 ? (
              <BoardLine
                label="Conversion fee"
                amount={peso(quote.payment_breakdown.totals.cod_conversion_fee)}
              />
            ) : null}
            <View className="my-1 border-t-[1.5px] border-dashed border-border-add-edge" />
            {cashAtClaim ? (
              <BoardLine
                big={!onDemand}
                label="At the counter when you claim"
                sub="Service fee, in cash"
                amount={peso(quote.payment_breakdown.totals.grand_total)}
              />
            ) : (
              Object.entries(groupedQuote(quote, draft.method))
                .filter(([, amount]) => amount > 0)
                .map(([method, amount]) => (
                  <BoardLine
                    key={method}
                    big={!onDemand}
                    label={
                      method === 'cash'
                        ? 'In cash at the counter'
                        : copy('By {{wallet}}, after the store accepts', {
                            wallet: methodName(method),
                          })
                    }
                    sub="Estimated total"
                    amount={peso(decimal(amount))}
                  />
                ))
            )}
            {quote.deferred_reimbursement_estimates.map((estimate) => (
              <BoardLine
                key={estimate.parcel_index}
                label={copy('Also at the counter: parcel {{n}}', {
                  n: estimate.parcel_index + 1,
                })}
                sub={
                  cents(estimate.cash.premium_fee ?? '0') > 0
                    ? copy(
                        '{{cod}} COD the store paid + {{premium}} premium ({{rate}}%)',
                        {
                          cod: peso(estimate.principal_amount),
                          premium: peso(estimate.cash.premium_fee),
                          rate: Number(estimate.cash.premium_rate),
                        },
                      )
                    : copy('{{cod}} COD the store paid', {
                        cod: peso(estimate.principal_amount),
                      })
                }
                amount={peso(estimate.cash.total_due)}
              />
            ))}
            {onDemand ? (
              <>
                <View className="my-1 border-t-[1.5px] border-dashed border-border-add-edge" />
                <BoardLine
                  big
                  label="Total amount to pay"
                  sub="Estimated total"
                  amount={peso(decimal(total))}
                />
              </>
            ) : null}
            <Text className="text-ink-secondary type-caption">
              {cashAtClaim
                ? 'Separate cash amounts at the counter. Nothing is paid online.'
                : 'Estimate from the store’s prices now. The store’s acceptance confirms the final amount.'}
            </Text>
          </View>
        ) : (
          <View className="gap-2" accessibilityElementsHidden>
            <View className="h-4 w-3/4 rounded-control bg-border-progress-idle" />
            <View className="h-4 w-1/2 rounded-control bg-border-progress-idle" />
          </View>
        )}
        <View className="items-start">
          <AppButton
            label="Edit how you’ll pay"
            variant="tonal"
            size="compact"
            icon={PencilSimple}
            disabled={submitting}
            onPress={onEditPayment}
          />
        </View>
      </View>

      <View
        className="gap-2 rounded-card bg-surface px-4 pb-3 pt-6"
        style={{ boxShadow: theme.shadow.pinnedNote }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute -top-2 h-4 w-4 self-center rounded-pill bg-action-shopper"
        />
        <CheckboxField
          label="I’ve checked the charges and agree to the booking policy"
          checked={acknowledged}
          disabled={acknowledgementDisabled}
          onChange={onAcknowledgement}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: policyOpen }}
          onPress={() => setPolicyOpen((open) => !open)}
          className="min-h-target flex-row items-center gap-2 self-start active:opacity-80"
        >
          <ShieldCheck
            size={theme.icon.medium}
            color={theme.color.action.shopper}
          />
          <Text className="font-jakarta-semibold text-action-shopper type-label">
            Read the booking policy
          </Text>
          {policyOpen ? (
            <CaretUp
              size={theme.icon.small}
              color={theme.color.action.shopper}
            />
          ) : (
            <CaretDown
              size={theme.icon.small}
              color={theme.color.action.shopper}
            />
          )}
        </Pressable>
        {policyOpen ? (
          <Text translate={false} className="text-ink-secondary type-caption">
            {terms}
          </Text>
        ) : null}
      </View>

      <View
        className="gap-2 rounded-card bg-surface px-4 pb-3 pt-6"
        style={{
          boxShadow: theme.shadow.pinnedNote,
          transform: [{ rotate: '0.6deg' }],
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="absolute -top-2 h-4 w-4 self-center rounded-pill bg-action-owner"
        />
        <Text className="text-ink-primary type-label">
          {copy('Note for the store (all parcels)')}
        </Text>
        {draft.notes.trim() ? (
          <Text
            translate={false}
            selectable
            className="text-ink-primary type-body-shopper"
          >{`“${draft.notes.trim()}”`}</Text>
        ) : (
          <Text className="text-ink-secondary type-caption">
            No note for the store.
          </Text>
        )}
        <View className="items-start">
          <AppButton
            label={draft.notes.trim() ? 'Edit note' : 'Add a note'}
            variant="tonal"
            size="compact"
            icon={draft.notes.trim() ? PencilSimple : Plus}
            disabled={submitting}
            onPress={onEditNote}
          />
        </View>
      </View>
    </View>
  );
}
