import { useState, type ComponentType, type PropsWithChildren } from 'react';
import { Keyboard, Pressable, useWindowDimensions, View } from 'react-native';
import {
  ArrowRight,
  CalendarCheck,
  CaretDown,
  CaretUp,
  Check,
  Coins,
  CopySimple,
  EnvelopeSimple,
  Hash,
  NotePencil,
  Package,
  Receipt,
  Truck,
  WarningCircle,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { FormField } from '@/components/ui/form-field';
import { AppButton } from '@/components/ui/app-button';
import { InlineNotice } from '@/components/ui/inline-notice';
import { theme } from '@/theme/tokens';
import { copy } from '@/i18n/copy';
import { HungCard } from './booking-line';
import { wholePeso } from './booking-setup';
import {
  calendarDate,
  cents,
  decimal,
  expectedWindowMaxDays,
  parcelErrors,
  type Draft,
  type ParcelDraft,
} from './draft';
import { parcelCategories } from './parcel-category';
import type { ParcelControl, ParcelKeyboard } from './use-parcel-keyboard';
import type { Store } from './booking-api';

/**
 * A COD amount set against the store's own COD limits, while it is typed. The limits and which
 * services the store offers are the server's; steps 4 and 5 still hold the booking to them. Null
 * when the amount fits, or does not parse yet (that is the field's own error).
 */
export function codLimitWarning(
  amount: string,
  type: Draft['type'],
  cod: Store['cod_options'] | undefined,
): { message: string; detail: string } | null {
  if (!cod) return null;
  let typed: number;
  try {
    typed = cents(amount.trim());
  } catch {
    return null;
  }
  const limit = (max: string | null | undefined) => {
    try {
      return cents(max ?? '0');
    } catch {
      return 0;
    }
  };
  // Prepay COD online works for any type; Deferred COD only On-Demand.
  const prepay = cod.digital_prefunding_enabled
    ? limit(cod.max_digital_cod_amount)
    : null;
  const deferred =
    type === 'on_demand' && cod.deferred_cod_enabled
      ? limit(cod.max_deferred_cod_amount)
      : null;
  const over = [
    prepay !== null && typed > prepay
      ? copy('{{max}} for Prepay COD online', {
          max: wholePeso(decimal(prepay)),
        })
      : null,
    deferred !== null && typed > deferred
      ? copy('{{max}} for Deferred COD', { max: wholePeso(decimal(deferred)) })
      : null,
  ].filter((line): line is string => !!line);
  if (over.length === 0) return null;
  // Walk-In can still hand cash to the courier at the counter; the others pay COD only those ways.
  const fits =
    type === 'walk_in' ||
    (prepay !== null && typed <= prepay) ||
    (deferred !== null && typed <= deferred);
  return {
    message: copy('This is over the store’s COD limit: {{limits}}.', {
      limits: over.join(' and '),
    }),
    detail: fits
      ? copy('You can still choose another way to pay the courier next.')
      : copy('Lower the amount, or pick a store that takes larger COD.'),
  };
}

export type ParcelTouched = Partial<
  Record<ParcelControl | 'attempted', boolean>
>;
export type ParcelValidation = Record<number, ParcelTouched>;
export function visibleParcelErrors(
  draft: Draft,
  index: number,
  horizon: number,
  touched: ParcelTouched = {},
) {
  const all = parcelErrors(draft.parcels[index]!, draft.type, horizon);
  const visible: Partial<Record<ParcelControl, string>> = {};
  for (const [field, error] of Object.entries(all)) {
    if (touched.attempted || touched[field as ParcelControl])
      visible[field as ParcelControl] = error;
  }
  if ((touched.attempted || touched.notes) && draft.notes.length > 2000)
    visible.notes = 'Keep booking notes within 2,000 characters.';
  return visible;
}

/** "OCT · FRI" and "16" for a calendar page, from a Manila calendar date. */
const page = (date: string) => {
  const at = new Date(`${date}T12:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', ...options }).format(
      at,
    );
  return {
    head: `${part({ month: 'short' }).toUpperCase()} · ${part({ weekday: 'short' }).toUpperCase()}`,
    day: part({ day: 'numeric' }),
  };
};

/** A section of the tag, under a perforation. */
function TagSection({
  title,
  first = false,
  children,
}: PropsWithChildren<{ title: string; first?: boolean }>) {
  return (
    <View
      className={`gap-3 ${first ? '' : 'border-t-2 border-dashed border-border-progress-idle pt-4'}`}
    >
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-ink-primary type-card-title"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A big choice tile with a tick in its corner. */
function Pick({
  label,
  detail,
  icon: Icon,
  selected,
  bad = false,
  fee,
  onPress,
}: {
  label: string;
  detail: string;
  icon: ComponentType<IconProps>;
  selected: boolean;
  bad?: boolean;
  fee?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={fee ? `${label}, ${fee}` : label}
      accessibilityHint={detail}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`min-h-prominent min-w-0 flex-1 gap-1 rounded-panel px-3 pb-3 pt-3 active:opacity-80 ${selected ? 'border-2 border-action-shopper bg-booking-walkSurface' : bad ? 'border border-danger-foreground bg-canvas' : 'border border-border-sand-edge bg-canvas'}`}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="flex-row items-start justify-between"
      >
        <Icon
          size={theme.icon.large - 4}
          color={
            selected ? theme.color.action.shopper : theme.color.text.secondary
          }
        />
        <View
          className={`h-6 w-6 items-center justify-center rounded-pill ${selected ? 'bg-action-shopper' : 'border-2 border-border-field'}`}
        >
          {selected ? (
            <Check size={theme.icon.small} color={theme.color.text.onAction} />
          ) : null}
        </View>
      </View>
      <Text className="font-jakarta-bold text-ink-primary type-card-title">
        {label}
      </Text>
      <Text className="text-ink-secondary type-caption">{detail}</Text>
      {fee ? (
        <View className="mt-1 self-start rounded-control bg-accent-peach px-2">
          <Text
            translate={false}
            className="font-jakarta-extrabold text-ink-primary type-caption"
          >
            {fee}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function ParcelDetailsStep({
  draft,
  index,
  horizon,
  validation,
  keyboard,
  fees,
  cod,
  onTouch,
  onPatch,
  onCopyPrevious,
  onNotes,
  onPickDate,
  onApplySchedule,
}: {
  draft: Draft;
  index: number;
  horizon: number;
  validation: ParcelValidation;
  keyboard: ParcelKeyboard;
  /** The store's catalogue fees, whole pesos. */
  fees: { small?: string | null; medium?: string | null };
  /** The store's COD limits, so an amount over them is flagged as it is typed. */
  cod?: Store['cod_options'];
  onTouch: (field: ParcelControl) => void;
  onPatch: (changes: Partial<ParcelDraft>) => void;
  onCopyPrevious: () => void;
  onNotes: (notes: string) => void;
  onPickDate: (end: 'from' | 'until') => void;
  onApplySchedule: () => void;
}) {
  const parcel = draft.parcels[index]!;
  const errors = visibleParcelErrors(draft, index, horizon, validation[index]);
  const codWarning =
    parcel.isCod && !errors.codAmount
      ? codLimitWarning(parcel.codAmount, draft.type, cod)
      : null;
  const { width, fontScale } = useWindowDimensions();
  const stackPairs = width < 360 || fontScale >= theme.layout.largeFontScale;
  // Courier and tracking start open (the shopper may fold them), and cannot be folded while one of
  // them shows an error, so Show me can always reach the field it names.
  const [optionalOpen, setOptionalOpen] = useState<Record<number, boolean>>({});
  const optionalFilled = [
    parcel.courier,
    parcel.tracking,
    parcel.description,
  ].filter((value) => value.trim()).length;
  const optionalError = !!(
    errors.courier ||
    errors.tracking ||
    errors.description
  );
  const optionalExpanded = optionalError || (optionalOpen[index] ?? true);
  const input = (field: ParcelControl) => ({
    ref: (node: import('react-native').TextInput | null) =>
      keyboard.registerInput(field, node),
    onFocus: () => keyboard.onFocus(field),
    onBlur: () => {
      keyboard.onBlur(field);
      onTouch(field);
    },
    onSubmitEditing: () => keyboard.nextInput(field),
    returnKeyType: field === 'notes' ? ('done' as const) : ('next' as const),
    submitBehavior:
      field === 'notes' ? ('blurAndSubmit' as const) : ('submit' as const),
    variant: 'parcel' as const,
    error: errors[field],
  });
  const icon = (Icon: ComponentType<IconProps>) => (
    <Icon size={theme.icon.medium} color={theme.color.text.secondary} />
  );
  // Plain wrappers keep refs stable while controlled field values change.
  const control = (field: ParcelControl) => ({
    ref: (node: View | null) => keyboard.registerControl(field, node),
    collapsable: false,
    onLayout: keyboard.reveal,
  });
  const total = draft.parcels.length;
  const sameDates =
    total > 1 &&
    draft.parcels.every(
      (p) =>
        p.expectedFrom === parcel.expectedFrom &&
        p.expectedUntil === parcel.expectedUntil,
    );
  return (
    <View className="gap-5">
      <HungCard className="gap-4">
        <View className="flex-row flex-wrap items-baseline gap-2">
          <Text
            accessibilityRole="header"
            className="font-jakarta-extrabold text-ink-primary type-screen-title"
          >
            {copy('Parcel {{n}}', { n: index + 1 })}
          </Text>
          <Text className="text-ink-secondary type-caption">
            {copy('of {{total}}, saved as you go', { total })}
          </Text>
        </View>
        {index > 0 ? (
          <View className="items-start gap-1">
            <AppButton
              label={copy('Same as parcel {{n}}', { n: index })}
              variant="secondary"
              size="compact"
              icon={CopySimple}
              onPress={onCopyPrevious}
            />
            <Text className="text-ink-secondary type-caption">
              {
                'Copies what’s inside, the size and the payment. You can still change each one.'
              }
            </Text>
          </View>
        ) : null}

        <View {...control('category')}>
          <TagSection title="What’s inside?" first>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="What’s inside"
              className="flex-row flex-wrap gap-2"
            >
              {parcelCategories.map(({ key, label, Icon }) => {
                const on = parcel.category === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      Keyboard.dismiss();
                      onTouch('category');
                      onPatch({ category: key });
                    }}
                    className={`min-h-target flex-row items-center gap-2 rounded-pill pl-3 pr-4 active:opacity-80 ${on ? 'bg-action-shopper' : errors.category ? 'border border-danger-foreground bg-surface' : 'border border-border-sand-edge bg-surface'}`}
                    style={
                      on ? { transform: [{ rotate: '-2deg' }] } : undefined
                    }
                  >
                    <Icon
                      size={theme.icon.medium - 2}
                      color={
                        on
                          ? theme.color.accent.peach
                          : theme.color.text.secondary
                      }
                    />
                    <Text
                      className={`font-jakarta-semibold type-caption ${on ? 'text-ink-action' : 'text-ink-primary'}`}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {errors.category ? (
              <ParcelError>{errors.category}</ParcelError>
            ) : (
              <Text className="text-ink-secondary type-caption">
                Helps the store handle and keep it safely.
              </Text>
            )}
          </TagSection>
        </View>

        <View {...control('size')}>
          <TagSection title="Size">
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Parcel size"
              className={stackPairs ? 'gap-3' : 'flex-row gap-3'}
            >
              <Pick
                label="Small"
                detail="Envelope, pouch"
                icon={EnvelopeSimple}
                fee={wholePeso(fees.small) || undefined}
                selected={parcel.size === 'small'}
                bad={!!errors.size}
                onPress={() => onPatch({ size: 'small' })}
              />
              <Pick
                label="Medium"
                detail="Standard box"
                icon={Package}
                fee={wholePeso(fees.medium) || undefined}
                selected={parcel.size === 'medium'}
                bad={!!errors.size}
                onPress={() => onPatch({ size: 'medium' })}
              />
            </View>
            {errors.size ? <ParcelError>{errors.size}</ParcelError> : null}
          </TagSection>
        </View>

        <TagSection title="Payment for this parcel">
          <View
            {...control('isCod')}
            accessibilityRole="radiogroup"
            accessibilityLabel="Parcel payment"
            className={stackPairs ? 'gap-3' : 'flex-row gap-3'}
          >
            <Pick
              label="Prepaid"
              detail="Already paid to the seller"
              icon={Receipt}
              selected={!parcel.isCod}
              onPress={() => {
                if (parcel.isCod) Keyboard.dismiss();
                onPatch({ isCod: false });
              }}
            />
            <Pick
              label="Cash on delivery"
              detail="Paid when it’s delivered"
              icon={Coins}
              selected={parcel.isCod}
              onPress={() => onPatch({ isCod: true })}
            />
          </View>
          {errors.isCod ? <ParcelError>{errors.isCod}</ParcelError> : null}
          {parcel.isCod ? (
            <View {...control('codAmount')} className="gap-1">
              <FormField
                {...input('codAmount')}
                label="COD amount the courier collects"
                required
                keyboardType="number-pad"
                value={parcel.codAmount}
                placeholder="0"
                leftAccessory={
                  <Text className="font-jakarta-bold text-ink-secondary type-label">
                    ₱
                  </Text>
                }
                onChangeText={(codAmount) => onPatch({ codAmount })}
              />
              {codWarning ? (
                <InlineNotice
                  tone="warning"
                  message={codWarning.message}
                  detail={codWarning.detail}
                />
              ) : (
                <Text className="text-ink-secondary type-caption">
                  {
                    'You choose who pays the courier in the next step. Nothing is paid here.'
                  }
                </Text>
              )}
            </View>
          ) : (
            <Text className="text-ink-secondary type-caption">
              Nothing is paid here. Fees come after the store accepts.
            </Text>
          )}
        </TagSection>

        {draft.type === 'pre_scheduled' ? (
          <TagSection title="When will it arrive?">
            <Text className="text-ink-secondary type-caption">
              {copy(
                'The dates your courier gave, up to {{window}} days apart, within {{horizon}} days. The store holds your spot until a day after the last date.',
                { window: expectedWindowMaxDays, horizon },
              )}
            </Text>
            <View className="flex-row items-center gap-2">
              {(
                [
                  ['from', 'expectedFrom', 'From', 'Earliest'],
                  ['until', 'expectedUntil', 'To', 'Latest'],
                ] as const
              ).map(([end, field, label, word], i) => {
                const value = parcel[field];
                const shown = value ? page(value) : null;
                return (
                  <View
                    key={end}
                    className="min-w-0 flex-1 flex-row items-center gap-2"
                  >
                    {i === 1 ? (
                      <View
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                      >
                        <ArrowRight
                          size={theme.icon.medium}
                          color={theme.color.text.secondary}
                        />
                      </View>
                    ) : null}
                    <View {...control(field)} className="min-w-0 flex-1 gap-1">
                      <Pressable
                        ref={(node) => keyboard.registerTarget(field, node)}
                        accessibilityRole="button"
                        accessibilityLabel={copy('{{word}} arrival, {{date}}', {
                          word,
                          date: value
                            ? calendarDate(value)
                            : copy('not chosen'),
                        })}
                        accessibilityHint={errors[field]}
                        onPress={() => {
                          Keyboard.dismiss();
                          onTouch(field);
                          onPickDate(end);
                        }}
                        className={`min-h-target items-center overflow-hidden rounded-card bg-surface active:opacity-80 ${errors[field] ? 'border-2 border-danger-foreground' : 'border border-action-shopper'}`}
                      >
                        <View className="w-full items-center bg-action-shopper py-[2px]">
                          <Text className="font-jakarta-bold text-canvas type-metadata">
                            {shown?.head ?? copy('PICK A DATE')}
                          </Text>
                        </View>
                        <Text
                          className="pt-1 font-jakarta-extrabold text-ink-primary type-screen-title"
                          style={{ fontVariant: ['tabular-nums'] }}
                        >
                          {shown?.day ?? '–'}
                        </Text>
                        <Text className="pb-2 font-jakarta-semibold text-ink-secondary type-caption">
                          {label}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
            {errors.expectedFrom ? (
              <ParcelError>{errors.expectedFrom}</ParcelError>
            ) : null}
            {errors.expectedUntil ? (
              <ParcelError>{errors.expectedUntil}</ParcelError>
            ) : null}
            {parcel.expectedFrom && parcel.expectedUntil && total > 1 ? (
              // Read from the draft, not remembered: once every parcel shares these dates the
              // button has done its job and says so, and any later date change brings it back.
              sameDates ? (
                <InlineNotice
                  tone="success"
                  message={copy('All {{count}} parcels use these dates.', {
                    count: total,
                  })}
                />
              ) : (
                <View className="items-start">
                  <AppButton
                    label={copy('Use these dates for all {{count}} parcels', {
                      count: total,
                    })}
                    variant="secondary"
                    size="compact"
                    icon={CalendarCheck}
                    onPress={onApplySchedule}
                  />
                </View>
              )
            ) : null}
          </TagSection>
        ) : null}

        <View className="border-t-2 border-dashed border-border-progress-idle pt-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Courier and tracking"
            accessibilityState={{ expanded: optionalExpanded }}
            onPress={() => {
              Keyboard.dismiss();
              setOptionalOpen((current) => ({
                ...current,
                [index]: !optionalExpanded,
              }));
            }}
            className="min-h-target flex-row items-center gap-3 active:opacity-80"
          >
            {icon(Truck)}
            <View className="min-w-0 flex-1">
              <Text className="text-ink-primary type-label">
                Courier and tracking
              </Text>
              <Text className="text-ink-secondary type-caption">
                {optionalExpanded
                  ? 'Optional. Anything that helps the store spot it.'
                  : optionalFilled
                    ? copy('Optional · {{count}} of 3 added', {
                        count: optionalFilled,
                      })
                    : 'Optional · courier, tracking number, description'}
              </Text>
            </View>
            {optionalExpanded ? (
              <CaretUp
                size={theme.icon.medium}
                color={theme.color.text.primary}
              />
            ) : (
              <CaretDown
                size={theme.icon.medium}
                color={theme.color.text.primary}
              />
            )}
          </Pressable>
          {optionalExpanded ? (
            <View className="gap-4 pb-2 pt-2">
              <View {...control('courier')}>
                <FormField
                  {...input('courier')}
                  label="Courier"
                  value={parcel.courier}
                  maxLength={100}
                  placeholder="e.g. J&T Express"
                  leftAccessory={icon(Truck)}
                  onChangeText={(courier) => onPatch({ courier })}
                />
              </View>
              <View {...control('tracking')}>
                <FormField
                  {...input('tracking')}
                  label="Tracking number"
                  value={parcel.tracking}
                  maxLength={100}
                  autoCorrect={false}
                  autoCapitalize="none"
                  placeholder="Enter the tracking number"
                  leftAccessory={icon(Hash)}
                  onChangeText={(tracking) => onPatch({ tracking })}
                />
              </View>
              <View {...control('description')}>
                <FormField
                  {...input('description')}
                  label="What it looks like"
                  value={parcel.description}
                  multiline
                  maxLength={1000}
                  placeholder="e.g. Blue pouch with a pair of shoes"
                  leftAccessory={icon(Package)}
                  onContentSizeChange={keyboard.reveal}
                  onChangeText={(description) => onPatch({ description })}
                />
              </View>
            </View>
          ) : null}
        </View>
      </HungCard>

      <View
        {...control('notes')}
        className="gap-2 rounded-card bg-surface px-4 pb-4 pt-6"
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
        <FormField
          {...input('notes')}
          label={copy('Note for the store (all parcels)')}
          value={draft.notes}
          multiline
          maxLength={2000}
          placeholder="Anything else the store should know?"
          leftAccessory={icon(NotePencil)}
          onContentSizeChange={keyboard.reveal}
          onChangeText={onNotes}
        />
      </View>
    </View>
  );
}

function ParcelError({ children }: PropsWithChildren) {
  return (
    <View className="flex-row items-start gap-2">
      <WarningCircle
        size={theme.icon.medium}
        color={theme.color.status.danger.foreground}
      />
      <Text
        accessibilityLiveRegion="polite"
        className="flex-1 text-danger-foreground type-caption"
      >
        {children}
      </Text>
    </View>
  );
}
