import type { ComponentType, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import {
  CalendarCheck,
  Check,
  Clock,
  Info,
  Lightning,
  Minus,
  PersonSimpleWalk,
  Plus,
  Receipt,
  Storefront,
  type IconProps,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { InlineNotice } from '@/components/ui/inline-notice';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import type { BookingType } from './draft';
import { BoardLine } from './booking-line';

const colors = theme.booking.color;
export const typeVisuals = {
  walk_in: {
    icon: PersonSimpleWalk,
    accent: colors.walk,
    idleIcon: colors.subtle,
    selected: 'border-booking-walk bg-booking-walkSurface',
    iconFill: 'bg-booking-walk',
    iconTint: 'bg-booking-muted',
    badgeStyle: 'rounded-pill bg-booking-mint px-2 py-[3px]',
    badgeText: 'text-booking-walk',
    button: 'bg-booking-walk',
    badge: 'BEST WHEN YOU’RE NEARBY',
  },
  pre_scheduled: {
    icon: CalendarCheck,
    accent: colors.scheduled,
    idleIcon: colors.scheduled,
    selected: 'border-booking-scheduledBorder bg-booking-scheduledSurface',
    iconFill: 'bg-booking-scheduled',
    iconTint: 'bg-booking-scheduledTint',
    // Not scheduledSurface: that is what the card itself turns when this type is selected, so the
    // pill drew #FFF7E7 on #FFF7E7 and stopped being a pill at all. scheduledTint keeps the badge
    // text at 4.58:1 and gives the same separation the walk-in and on-demand badges already have.
    badgeStyle: 'rounded-pill bg-booking-scheduledTint px-2 py-[3px]',
    badgeText: 'text-booking-scheduled',
    button: 'bg-booking-scheduled',
    badge: 'REQUIRES STORE APPROVAL',
  },
  on_demand: {
    icon: Lightning,
    accent: colors.urgent,
    idleIcon: colors.urgent,
    selected: 'border-booking-urgentBorder bg-booking-urgentSurface',
    iconFill: 'bg-booking-urgent',
    iconTint: 'bg-booking-urgentTint',
    badgeStyle: 'rounded-pill bg-booking-urgentTint px-2 py-[3px]',
    badgeText: 'text-ink-owner',
    button: 'bg-action-owner',
    badge: 'FAST RESPONSE TIMER',
  },
};
export const bookingLabels: Record<BookingType, string> = {
  walk_in: 'Walk-In',
  pre_scheduled: 'Pre-Scheduled',
  on_demand: 'On-Demand',
};

/** A catalogue fee stays whole: "₱20". Owed and sent amounts elsewhere keep their centavos. */
export const wholePeso = (amount: string | number | null | undefined) =>
  amount == null
    ? ''
    : `₱${Number(amount).toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;

function StepHeading({ title, help }: { title: string; help?: string }) {
  return (
    <View className="gap-1">
      <Text
        accessibilityRole="header"
        className="font-jakarta-bold text-ink-primary type-screen-title"
      >
        {title}
      </Text>
      {help ? (
        <Text className="text-ink-secondary type-caption">{help}</Text>
      ) : null}
    </View>
  );
}

/** A notice in the board's three tones: tint (information), warn and danger. */
export function BoardNotice({
  tone,
  title,
  body,
  icon: Icon = Info,
  children,
}: {
  tone: 'tint' | 'warn' | 'danger';
  title: string;
  body?: string;
  icon?: ComponentType<IconProps>;
  children?: ReactNode;
}) {
  const look = {
    tint: { box: 'bg-panel-shopper', icon: theme.color.action.shopper },
    warn: { box: 'bg-warning-surface', icon: colors.scheduled },
    danger: {
      box: 'bg-danger-surface',
      icon: theme.color.status.danger.foreground,
    },
  }[tone];
  return (
    <View
      className={`flex-row items-start gap-3 rounded-panel px-4 py-3 ${look.box}`}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon size={theme.icon.medium} color={look.icon} />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        {/* The words are one announcement; an action under them stays its own control. */}
        <View
          accessible
          accessibilityRole={tone === 'tint' ? 'text' : 'alert'}
          className="gap-1"
        >
          <Text className="font-jakarta-bold text-ink-primary type-label">
            {title}
          </Text>
          {body ? (
            <Text translate={false} className="text-ink-secondary type-caption">
              {body}
            </Text>
          ) : null}
        </View>
        {children ? <View className="mt-1 items-start">{children}</View> : null}
      </View>
    </View>
  );
}

const TYPE_COPY: Record<BookingType, string> = {
  walk_in: 'At the store? Show your booking QR, then pay at the counter.',
  pre_scheduled:
    'Book from anywhere, today or later. Pay online once accepted.',
  on_demand: 'Away? Ask the store to receive an urgent parcel.',
};

export function BookingTypeStep({
  selected,
  deferredCodEligible,
  responseMinutes,
  onSelect,
}: {
  selected: BookingType | null;
  deferredCodEligible: boolean;
  /** `on_demand_response_minutes` from the booking options. */
  responseMinutes: number;
  onSelect: (type: BookingType) => void;
}) {
  const when: Record<BookingType, { icon: typeof Clock; text: string }> = {
    walk_in: { icon: PersonSimpleWalk, text: 'You’re at the store' },
    pre_scheduled: { icon: Storefront, text: 'Store reviews it first' },
    on_demand: {
      icon: Clock,
      text: copy('Store answers within {{minutes}} min', {
        minutes: responseMinutes,
      }),
    },
  };
  return (
    <View className="gap-4">
      <StepHeading
        title="How should the store receive it?"
        help="Pick what matches where you’ll be."
      />
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Booking type"
        className="gap-3"
      >
        {(['walk_in', 'pre_scheduled', 'on_demand'] as const).map((type) => {
          const visual = typeVisuals[type];
          const on = selected === type;
          const Icon = visual.icon;
          const When = when[type].icon;
          return (
            <Pressable
              key={type}
              accessibilityRole="radio"
              accessibilityLabel={bookingLabels[type]}
              accessibilityHint={TYPE_COPY[type]}
              accessibilityState={{ checked: on }}
              onPress={() => onSelect(type)}
              className={`flex-row items-start gap-3 rounded-panel p-3 active:opacity-80 ${on ? 'border-2 border-action-shopper bg-booking-walkSurface' : 'border border-border-sand-edge bg-surface'}`}
            >
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className={`h-12 w-12 items-center justify-center rounded-pill ${on ? visual.iconFill : visual.iconTint}`}
              >
                <Icon
                  size={theme.icon.standard}
                  color={on ? theme.color.text.onAction : visual.accent}
                />
              </View>
              <View className="min-w-0 flex-1 gap-1">
                <Text className="font-jakarta-extrabold text-ink-primary type-section-title">
                  {bookingLabels[type]}
                </Text>
                <Text className="text-ink-secondary type-caption">
                  {TYPE_COPY[type]}
                </Text>
                <View
                  className={`mt-1 flex-row items-center gap-1 self-start ${visual.badgeStyle}`}
                >
                  <When size={theme.icon.small - 2} color={visual.accent} />
                  <Text
                    className={`font-jakarta-bold type-metadata ${visual.badgeText}`}
                  >
                    {when[type].text}
                  </Text>
                </View>
                {deferredCodEligible && type === 'on_demand' ? (
                  <View className="flex-row items-center gap-1">
                    <Check
                      size={theme.icon.small - 2}
                      color={theme.color.action.shopper}
                    />
                    <Text className="font-jakarta-semibold text-action-shopper type-metadata">
                      Deferred COD available to you
                    </Text>
                  </View>
                ) : null}
              </View>
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className={`h-6 w-6 items-center justify-center rounded-pill ${on ? 'bg-action-shopper' : 'border-2 border-border-field'}`}
              >
                {on ? (
                  <Check
                    size={theme.icon.small}
                    color={theme.color.text.onAction}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <BoardNotice
        tone="tint"
        title="Your courier won’t be redirected for you"
        body="Give the store’s address to your seller or courier yourself. AbotSari does not redirect parcels."
      />
    </View>
  );
}

function Disc({
  label,
  icon: Icon,
  primary = false,
  disabled,
  onPress,
}: {
  label: string;
  icon: typeof Plus;
  primary?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-prominent w-prominent items-center justify-center rounded-pill active:opacity-80 ${disabled ? 'bg-disabled-surface' : primary ? 'bg-action-shopper' : 'border border-action-shopper bg-surface'}`}
    >
      <Icon
        size={theme.icon.standard}
        color={
          disabled
            ? theme.color.state.disabled.foreground
            : primary
              ? theme.color.text.onAction
              : theme.color.action.shopper
        }
      />
    </Pressable>
  );
}

export function ParcelCountStep({
  count,
  max,
  storeName,
  smallFee,
  mediumFee,
  short = false,
  onCountChange,
}: {
  count: number;
  /** `maximum_parcels` from the booking options. */
  max: number;
  storeName: string;
  smallFee: string | null | undefined;
  mediumFee: string | null | undefined;
  /** The server says the store hasn't the credits or space for this many parcels right now. */
  short?: boolean;
  onCountChange: (count: number) => void;
}) {
  const word = count === 1 ? 'parcel' : 'parcels';
  return (
    <View className="gap-4">
      <StepHeading
        title="How many parcels?"
        help={copy(
          'Each box is one parcel. Up to {{max}} in one booking, each with its own details.',
          { max },
        )}
      />
      <View className="flex-row items-center justify-center gap-4 py-2">
        <Disc
          label="Remove one parcel"
          icon={Minus}
          disabled={count <= 1}
          onPress={() => onCountChange(count - 1)}
        />
        <View
          accessible
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${count} ${word}`}
          className="w-24 items-center rounded-card bg-surface pb-2 pt-5"
          style={{ boxShadow: theme.shadow.hangingTag }}
        >
          <View className="absolute top-2 h-2 w-2 self-center rounded-pill border-2 border-accent-peach bg-canvas" />
          <Text
            className="text-action-shopper type-credit-count"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {count}
          </Text>
          <Text className="font-jakarta-semibold text-ink-secondary type-caption">
            {word}
          </Text>
        </View>
        <Disc
          label="Add one parcel"
          icon={Plus}
          primary
          disabled={count >= max}
          onPress={() => onCountChange(count + 1)}
        />
      </View>
      {short ? (
        <InlineNotice
          tone="warning"
          message={
            count === 1
              ? copy('{{store}} can’t take a booking right now.', {
                  store: storeName,
                })
              : copy('{{store}} can’t take {{count}} parcels right now.', {
                  store: storeName,
                  count,
                })
          }
          detail={
            count === 1
              ? copy(
                  'Its parcel space or credits are used up. Try another store.',
                )
              : copy('Lower the number of parcels, or try another store.')
          }
        />
      ) : null}
      <Text className="text-center text-ink-secondary type-caption">
        {count === 1
          ? copy('Got more coming? Add up to {{more}} more.', { more: max - 1 })
          : copy('The store holds {{count}} spaces for you once it accepts.', {
              count,
            })}
      </Text>
      {smallFee != null && mediumFee != null ? (
        <View className="gap-2 rounded-panel border-2 border-action-shopper bg-canvas px-4 pb-3 pt-4">
          <View className="flex-row items-center gap-2">
            <Receipt
              size={theme.icon.medium}
              color={theme.color.action.shopper}
            />
            <Text
              accessibilityRole="header"
              translate={false}
              className="min-w-0 flex-1 font-jakarta-bold text-ink-primary type-label"
            >
              {copy('{{store}}’s fees', { store: storeName })}
            </Text>
          </View>
          <BoardLine
            label="Small"
            sub="Envelope, pouch"
            amount={wholePeso(smallFee)}
          />
          <BoardLine
            label="Medium"
            sub="Standard box"
            amount={wholePeso(mediumFee)}
          />
          <Text className="text-ink-secondary type-caption">
            {
              'Each parcel pays its own size fee. You’ll see the exact total before you send.'
            }
          </Text>
        </View>
      ) : null}
    </View>
  );
}
