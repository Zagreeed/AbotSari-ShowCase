import { useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import {
  ArrowLineLeft,
  ArrowLineRight,
  ArrowRight,
  CaretRight,
  Check,
  Clock,
  Coins,
  GearSix,
  Minus,
  Money,
  Package,
  PencilSimple,
  Plus,
  Receipt,
  SignOut,
  Star,
  Storefront,
  Tag,
  WarningCircle,
  type IconProps,
} from 'phosphor-react-native';
import Svg, { Polygon } from 'react-native-svg';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import {
  CornerPencil,
  DoorSign,
  FeeLine,
  HoursList,
  Placard,
  SignFoot,
  type DoorKind,
} from '@/components/ui/storefront';
import { methodName, peso } from '@/features/booking/draft';
import { wholePeso } from '@/features/booking/booking-setup';
import { StorePhoto } from '@/features/discovery/store-photo';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';
import { useBleed } from '@/features/auth/components/auth-sign';
import type { Settings } from './application';
import type { CreditPurchase, OwnerStore } from './my-store-api';

const owner = theme.color.text.ownerAccent;

/** The settings disc: alone in the sign's top-right, it opens the account sheet. */
export function AccountDisc({
  name,
  onPress,
}: {
  name: string | undefined;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('Account and settings, {{name}}', {
        name: name ?? '',
      })}
      accessibilityHint={copy('Opens your account and Log out')}
      onPress={onPress}
      testID="account-disc"
      className="h-target w-target items-center justify-center rounded-pill border-2 border-accent-peach bg-canvas active:opacity-80"
    >
      <GearSix size={theme.icon.medium} color={owner} weight="bold" />
    </Pressable>
  );
}

/** The store's own medallion: its photo, or the storefront glyph on a photo well. */
function Medallion({ store, version }: { store: OwnerStore; version: number }) {
  const fallback = (
    <View className="h-full w-full items-center justify-center">
      <Storefront size={theme.icon.large} color={theme.color.text.secondary} />
    </View>
  );
  return (
    <View
      className="h-16 w-16 overflow-hidden rounded-pill border-2 border-accent-peach bg-photo-well"
      style={{ boxShadow: theme.shadow.hangingTag }}
    >
      <StorePhoto
        storeId={store.id}
        name={store.name}
        hasPhoto={store.has_photo}
        path={`/store-owner/store/photo?v=${version}`}
        style={{ width: '100%', height: '100%' }}
        fallback={fallback}
      />
    </View>
  );
}

export type SignState =
  | { kind: 'ready'; store: OwnerStore; door: StoreDoor; version: number }
  | { kind: 'loading' }
  | { kind: 'error' };

/** A store's own door: the server decides open or closed, setup decides soon. */
type StoreDoor = Exclude<DoorKind, 'wait' | 'blank'>;
const DOOR_CAPTION: Record<StoreDoor, string> = {
  open: 'Taking bookings',
  closed: 'Not taking bookings',
  soon: 'Not open yet',
};

/**
 * The owner's painted sign. The account disc works in every state, so Log out is always one tap
 * away; "Edit store" sits at the sign's foot, apart from it, so a mis-tap never logs anyone out.
 */
export function OwnerSign({
  state,
  account,
  rating,
  under,
  onEdit,
}: {
  state: SignState;
  account: ReactNode;
  rating: string | null;
  under?: ReactNode;
  onEdit: () => void;
}) {
  const bleed = useBleed();
  if (state.kind !== 'ready') {
    const loading = state.kind === 'loading';
    const fill = loading ? 'bg-disabled-surface' : 'bg-photo-well';
    return (
      <View className={`${bleed} mb-2`} accessibilityState={{ busy: loading }}>
        <View className={`gap-3 px-4 pb-4 pt-1 ${fill}`}>
          <View className="min-h-target flex-row items-center justify-between gap-3">
            <View className="h-16 w-16 items-center justify-center rounded-pill bg-photo-well">
              {loading ? null : (
                <Storefront
                  size={theme.icon.large}
                  color={theme.color.text.secondary}
                />
              )}
            </View>
            {account}
          </View>
          {loading ? (
            <View
              accessible
              accessibilityLabel={copy('Loading your store')}
              className="gap-2"
            >
              <View className="h-8 w-2/3 rounded-control bg-border-progress-idle" />
              <View className="h-4 w-1/2 rounded-control bg-border-progress-idle" />
            </View>
          ) : (
            <View className="gap-1">
              <Text
                accessibilityRole="header"
                className="font-jakarta-extrabold text-display text-ink-primary"
              >
                My store
              </Text>
              <Text className="text-ink-secondary type-body-owner">
                Your store details didn’t load.
              </Text>
            </View>
          )}
        </View>
        <SignFoot actor="store-owner" fill={fill} />
      </View>
    );
  }
  const { store, door } = state;
  return (
    <View className={`${bleed} mb-2`}>
      <View className="gap-3 bg-action-owner px-4 pb-4 pt-1">
        <View className="min-h-target flex-row items-center justify-between gap-3">
          <Medallion store={store} version={state.version} />
          {account}
        </View>
        <View className="gap-1">
          <Text
            accessibilityRole="header"
            translate={false}
            className="font-jakarta-extrabold text-display text-ink-action"
          >
            {store.name}
          </Text>
          <Text
            translate={false}
            className="font-jakarta-semibold text-body-owner text-ink-action"
          >
            {copy('Sari-sari store · {{area}}', {
              area: [store.barangay, store.city].filter(Boolean).join(', '),
            })}
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center gap-x-3 gap-y-2">
          {rating ? (
            <View className="flex-row items-center gap-1">
              <Star
                size={theme.icon.medium}
                weight="fill"
                color={theme.color.accent.peach}
              />
              <Text className="font-jakarta-semibold text-caption text-ink-action">
                {rating}
              </Text>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('Edit store name, photo and description')}
            onPress={onEdit}
            className="ml-auto min-h-target flex-row items-center gap-2 rounded-pill border-2 border-sign-frame px-4 active:opacity-80"
          >
            <PencilSimple
              size={theme.icon.small}
              color={theme.color.text.onAction}
            />
            <Text className="font-jakarta-bold text-caption text-ink-action">
              Edit store
            </Text>
          </Pressable>
        </View>
      </View>
      <SignFoot
        actor="store-owner"
        door={<DoorSign kind={door} caption={copy(DOOR_CAPTION[door])} />}
      >
        {under}
      </SignFoot>
    </View>
  );
}

/** The line under the valance, beside the door sign: an icon and two short lines. */
export function UnderLine({
  icon: Icon,
  lead,
  strong,
}: {
  icon: ComponentType<IconProps>;
  lead: string;
  strong: string;
}) {
  return (
    <View className="flex-row items-start gap-2">
      <Icon size={theme.icon.medium} color={owner} />
      <Text className="min-w-0 flex-1 font-jakarta-semibold text-caption text-ink-secondary">
        {`${lead}\n`}
        <Text className="font-jakarta-bold text-ink-primary">{strong}</Text>
      </Text>
    </View>
  );
}

const SLOT = {
  held: 'bg-action-owner',
  reserved: 'border-2 border-booking-scheduled bg-capacity-reservedSurface',
  free: 'border-2 border-capacity-freeBorder bg-surface',
} as const;

/** Above this many spaces the shelf would be crumbs, so it is drawn as one proportional bar. */
const MAX_SLOTS = 24;

/**
 * Parcel space: the free count leads, the shelf explains it. The counts are the server's; free is
 * only what is left of them and never goes below zero.
 */
export function SpaceShelf({
  space,
  onPress,
}: {
  space: { max: number; held: number; reserved: number; free: number };
  onPress: () => void;
}) {
  const kinds = [
    ...Array<keyof typeof SLOT>(Math.min(space.held, space.max)).fill('held'),
    ...Array<keyof typeof SLOT>(
      Math.max(Math.min(space.reserved, space.max - space.held), 0),
    ).fill('reserved'),
    ...Array<keyof typeof SLOT>(space.free).fill('free'),
  ];
  // The board's grid: up to twelve equal cells a row, never wrapping mid-row. Sized from the row's
  // measured width; a percentage width with an aspect ratio wrapped and collapsed on Android.
  const cols = Math.min(space.max, 12);
  const gap = theme.space[1];
  const [rowWidth, setRowWidth] = useState(0);
  const cell = rowWidth ? (rowWidth - gap * (cols - 1)) / cols : 0;
  const rows = Array.from({ length: Math.ceil(kinds.length / cols) }, (_, r) =>
    kinds.slice(r * cols, r * cols + cols),
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy(
        'Parcel space: {{free}} free of {{max}}, {{held}} held, {{reserved}} reserved. Change capacity',
        space,
      )}
      onPress={onPress}
      testID="space-shelf"
      className="gap-3 rounded-panel border border-border bg-surface p-4 active:bg-pressed-row"
    >
      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <Text
            className="text-ink-owner type-credit-count"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {String(space.free)}
          </Text>
          <View className="min-w-0 flex-1">
            <Text className="font-jakarta-bold text-section-title text-ink-primary">
              {space.free === 1 ? copy('space free') : copy('spaces free')}
            </Text>
            <Text className="text-ink-secondary type-caption">
              {copy('of {{max}} in your store', space)}
            </Text>
          </View>
        </View>
        <CaretRight
          size={theme.icon.medium}
          color={theme.color.text.secondary}
        />
      </View>
      {space.max <= MAX_SLOTS ? (
        <View
          className="gap-1"
          onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
        >
          {cell
            ? rows.map((row, r) => (
                <View key={r} className="flex-row gap-1">
                  {row.map((kind, i) => (
                    <View
                      key={i}
                      className={`items-center justify-center rounded-control ${SLOT[kind]}`}
                      style={{ width: cell, height: (cell * 4) / 3 }}
                    >
                      {kind === 'held' ? (
                        <Package
                          size={Math.min(
                            theme.icon.small,
                            cell - theme.space[1],
                          )}
                          color={theme.color.text.onAction}
                        />
                      ) : null}
                    </View>
                  ))}
                </View>
              ))
            : null}
        </View>
      ) : (
        <View className="h-4 flex-row gap-1 overflow-hidden rounded-pill">
          {(['held', 'reserved', 'free'] as const).map((kind) =>
            space[kind] > 0 ? (
              <View
                key={kind}
                className={`h-full rounded-pill ${SLOT[kind]}`}
                style={{ flex: space[kind] }}
              />
            ) : null,
          )}
        </View>
      )}
      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        {(['held', 'reserved', 'free'] as const).map((kind) => (
          <View key={kind} className="flex-row items-center gap-2">
            <View className={`h-4 w-4 rounded-control ${SLOT[kind]}`} />
            <Text className="text-ink-secondary type-caption">
              <Text className="font-jakarta-extrabold text-ink-primary">
                {String(space[kind])}
              </Text>
              {` ${copy(kind)}`}
            </Text>
          </View>
        ))}
      </View>
      <Text className="text-ink-secondary type-caption">
        Accepting reserves a space. Receiving the parcel fills it.
      </Text>
    </Pressable>
  );
}

/** Parcel credits as a ticket stub: ready credits on the stub, the rest on the ticket. */
export function CreditTicket({
  credits,
  pending,
  onBuy,
}: {
  credits: { available: number; reserved: number; balance: number };
  pending: CreditPurchase | undefined;
  onBuy?: () => void;
}) {
  const empty = credits.available <= 0;
  return (
    <View
      testID="credit-ticket"
      className="flex-row overflow-hidden rounded-panel bg-tint-owner"
    >
      <View
        accessible
        accessibilityLabel={copy('{{count}} credits ready', {
          count: credits.available,
        })}
        // A floor, not a width: a three-digit count ("120") is wider than the stub was.
        className="items-center justify-center border-r-2 border-dashed border-border-add-edge px-3 py-4"
        style={{ minWidth: theme.space[16] + theme.space[10] }}
      >
        <Text
          className={`type-credit-count ${empty ? 'text-danger-foreground' : 'text-ink-owner'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {String(credits.available)}
        </Text>
        <Text className="text-center font-jakarta-semibold text-ink-on-owner-tint type-metadata">
          credits ready
        </Text>
      </View>
      <View className="min-w-0 flex-1 gap-1 px-4 py-3">
        <Text
          accessibilityRole="header"
          className="font-jakarta-bold text-section-title text-ink-primary"
        >
          Parcel credits
        </Text>
        <Text className="text-ink-on-owner-tint type-caption">
          {copy(
            '{{reserved}} reserved for accepted bookings. Balance {{balance}}.',
            credits,
          )}
        </Text>
        {pending ? (
          <View className="flex-row items-center gap-1">
            <Clock
              size={theme.icon.small}
              color={theme.booking.color.scheduled}
            />
            <Text
              translate={false}
              className="min-w-0 flex-1 font-jakarta-semibold text-caption text-ink-on-owner-tint"
            >
              {copy('{{plan}} #{{id}} is waiting for payment', {
                plan: pending.plan_name,
                id: pending.id,
              })}
            </Text>
          </View>
        ) : null}
        {onBuy ? (
          <Pressable
            accessibilityRole="link"
            onPress={onBuy}
            className="-mb-3 min-h-target flex-row items-center gap-1 self-start"
          >
            <Text className="font-jakarta-semibold text-caption text-ink-owner underline">
              Buy credits
            </Text>
            <ArrowRight size={theme.icon.small} color={owner} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** A whole-row link: icon disc, title and line, caret. */
export function LinkRow({
  icon: Icon,
  title,
  detail,
  onPress,
  divided = false,
  done,
  testID,
}: {
  icon: ComponentType<IconProps>;
  title: string;
  detail: string;
  onPress: () => void;
  divided?: boolean;
  /** A setup row the server counts as done: a check disc and a green word. */
  done?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      onPress={onPress}
      testID={testID}
      className={`min-h-16 flex-row items-center gap-3 py-3 ${PRESS_ROW} ${divided ? 'border-t border-border' : ''}`}
    >
      {({ pressed }) => (
        <>
          <View
            className={`h-10 w-10 items-center justify-center rounded-pill ${done ? 'bg-success-surface' : 'bg-tint-owner'}`}
          >
            {done ? (
              <Check
                size={theme.icon.medium}
                color={theme.color.status.success.foreground}
              />
            ) : (
              <Icon size={theme.icon.medium} color={owner} />
            )}
          </View>
          <View className="min-w-0 flex-1 gap-1">
            <Text className="text-ink-primary type-label">{title}</Text>
            <Text
              translate={false}
              className={`type-caption ${done ? 'font-jakarta-bold text-success-foreground' : 'text-ink-secondary'}`}
            >
              {detail}
            </Text>
          </View>
          <PressCaret pressed={pressed} />
        </>
      )}
    </Pressable>
  );
}

/**
 * A Panel row's press: the owner tint fills the row out to the panel's edges (the panel clips it to
 * its corners), and the caret steps toward where the row goes.
 */
const PRESS_ROW = '-mx-4 px-4 active:bg-tint-owner';

function PressCaret({ pressed }: { pressed: boolean }) {
  return (
    <View
      style={pressed ? { transform: [{ translateX: theme.space['1'] }] } : null}
    >
      <CaretRight
        size={theme.icon.medium}
        color={pressed ? owner : theme.color.text.secondary}
        weight={pressed ? 'bold' : 'regular'}
      />
    </View>
  );
}

export const Panel = ({ children }: { children: ReactNode }) => (
  <View className="overflow-hidden rounded-panel border border-border bg-surface px-4">
    {children}
  </View>
);

export function Group({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View className="gap-3">
      <View className="min-h-6 flex-row items-center justify-between gap-3">
        <Text
          accessibilityRole="header"
          className="min-w-0 flex-1 font-jakarta-bold text-section-title text-ink-primary"
        >
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

export function MoneyRows({
  onEarnings,
  onCredits,
}: {
  onEarnings: () => void;
  onCredits: () => void;
}) {
  return (
    <Panel>
      <LinkRow
        icon={Receipt}
        title={copy('Earnings')}
        detail={copy('Your fees, kept apart from COD money')}
        onPress={onEarnings}
        testID="earnings-row"
      />
      <LinkRow
        divided
        icon={Coins}
        title={copy('Credit history')}
        detail={copy('Top-ups and credits used')}
        onPress={onCredits}
        testID="credits-row"
      />
    </Panel>
  );
}

/** "••• 4567": an owner's own account number, shortened, never in full on a summary. */
const masked = (id: string | null | undefined) =>
  id ? `••• ${id.slice(-4)}` : '';

const DECAL: Record<string, string> = {
  gcash: 'bg-wallet-gcash',
  maya: 'bg-wallet-maya',
};

/** One way to pay, stuck on the door glass: green Cash, or the wallet's own colour with its number. */
export function Decal({
  method,
  account,
  index = 0,
  showMissing = false,
}: {
  method: string;
  account?: string | null;
  /** Its place on the glass: alternate stickers lean the other way. */
  index?: number;
  /** Say "No number yet" for a wallet without one (the setup door), rather than the name alone. */
  showMissing?: boolean;
}) {
  const tilt = method === 'cash' ? -3 : index % 2 ? -2 : 2;
  const style = {
    boxShadow: theme.shadow.hangingTag,
    transform: [{ rotate: `${tilt}deg` }],
  };
  if (method === 'cash')
    return (
      <View
        className="flex-row items-center gap-1 self-start rounded-card border-2 border-surface bg-success-surface px-3 py-1"
        style={style}
      >
        <Money
          size={theme.icon.small}
          color={theme.color.status.success.foreground}
        />
        <Text className="font-jakarta-extrabold text-caption text-success-foreground">
          Cash
        </Text>
      </View>
    );
  return (
    <View
      className={`self-start rounded-card border-2 border-surface px-3 py-1 ${DECAL[method] ?? 'bg-wallet-other'}`}
      style={style}
    >
      <Text
        translate={false}
        className="font-jakarta-extrabold text-caption text-ink-action"
      >
        {methodName(method)}
      </Text>
      {account || showMissing ? (
        <Text
          translate={false}
          className="font-jakarta-semibold text-ink-action type-metadata"
        >
          {account ? masked(account) : copy('No number yet')}
        </Text>
      ) : null}
    </View>
  );
}

/** The dashed sticker where a wallet the owner has not added yet would go. */
export function AddDecal({ method }: { method: string }) {
  return (
    <View className="flex-row items-center gap-1 self-start rounded-card border border-dashed border-border-add-edge bg-surface px-3 py-1">
      <Plus size={theme.icon.small} color={theme.color.text.secondary} />
      <Text className="font-jakarta-bold text-caption text-ink-secondary">
        {copy('Add {{wallet}}', { wallet: methodName(method) })}
      </Text>
    </View>
  );
}

/** Getting paid: the door glass with a decal for each way shoppers can pay. */
function WalletGlass({
  settings,
  onPress,
}: {
  settings: Settings;
  onPress: () => void;
}) {
  // Cash first, as the glass has always shown it, then the wallets in their saved order.
  const on = settings.payment_methods
    .filter((m) => m.is_enabled)
    .sort((a, b) => Number(b.method === 'cash') - Number(a.method === 'cash'));
  const wallets = on.filter((m) => m.method !== 'cash');
  const missing = (['gcash', 'maya'] as const).find(
    (m) => !wallets.some((w) => w.method === m),
  );
  const names = on.map((m) => methodName(m.method)).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('Change how shoppers pay you. {{methods}}', {
        methods: names || copy('None set'),
      })}
      onPress={onPress}
      testID="wallet-glass"
      className="flex-1 gap-2 rounded-panel border-4 border-border-sand-edge bg-surface p-3 active:opacity-80"
    >
      {/* The glass's sheen: one diagonal band of the map's ground across the white. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        className="absolute inset-0 overflow-hidden rounded-card"
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <Polygon
            points="76,0 100,0 100,4 4,100 0,100 0,76"
            fill={theme.map.color.ground}
          />
        </Svg>
      </View>
      <View className="min-h-8 flex-row items-center gap-2">
        <Money
          size={theme.icon.medium}
          color={theme.color.status.success.foreground}
        />
        <Text className="min-w-0 flex-1 font-jakarta-extrabold text-body-owner text-ink-primary">
          Getting paid
        </Text>
      </View>
      {on.map((m, i) => (
        <Decal
          key={m.method}
          method={m.method}
          account={m.account_identifier}
          index={i}
        />
      ))}
      {missing ? <AddDecal method={missing} /> : null}
      <CornerPencil actor="store-owner" />
    </Pressable>
  );
}

/** How shoppers book you: the hours placard, the price board and the door glass. */
export function HowShoppersBook({
  settings,
  today,
  onEdit,
}: {
  settings: Settings;
  today: number;
  onEdit: (section: 'hours' | 'fees' | 'payments') => void;
}) {
  // Side by side, as on the board, down to Large text; one column only at the largest sizes.
  const { fontScale } = useWindowDimensions();
  const stack = fontScale >= theme.layout.largeFontScale;
  return (
    <Group title={copy('How shoppers book you')}>
      <Placard
        actor="store-owner"
        icon={Clock}
        title={copy('Pickup hours')}
        onPress={() => onEdit('hours')}
        accessibilityLabel={copy('Change pickup hours')}
        tilt={-0.4}
      >
        <HoursList
          hours={settings.operating_hours}
          today={today}
          actor="store-owner"
        />
      </Placard>
      <View className={stack ? 'gap-3' : 'flex-row items-stretch gap-3'}>
        <View className={stack ? '' : 'flex-1'}>
          <Placard
            actor="store-owner"
            icon={Tag}
            title={copy('Parcel fees')}
            onPress={() => onEdit('fees')}
            accessibilityLabel={copy(
              'Change parcel fees. Small parcel {{small}}, medium parcel {{medium}}',
              {
                small: wholePeso(settings.small_parcel_fee),
                medium: wholePeso(settings.medium_parcel_fee),
              },
            )}
            changeLabel=""
            tilt={0.6}
          >
            <FeeLine
              label={copy('Small')}
              amount={wholePeso(settings.small_parcel_fee)}
            />
            <FeeLine
              label={copy('Medium')}
              amount={wholePeso(settings.medium_parcel_fee)}
            />
            <Text className="text-ink-secondary type-metadata">
              Per parcel, paid to you
            </Text>
          </Placard>
        </View>
        <WalletGlass settings={settings} onPress={() => onEdit('payments')} />
      </View>
    </Group>
  );
}

/** "2%" from the server's "2.00". */
const percent = (rate: string | null | undefined) =>
  `${Number(rate ?? 0).toLocaleString('en-PH', { maximumFractionDigits: 2 })}%`;

function CodRow({
  name,
  offered,
  flow,
  line,
  terms,
  onPress,
  divided,
}: {
  name: string;
  offered: boolean;
  /** Which way the money moves first: to the store (in), out of it (out), or no single way. */
  flow: 'in' | 'out' | 'none';
  line: string;
  terms?: ReactNode;
  onPress: () => void;
  divided?: boolean;
}) {
  // The disc names the money's direction whether or not the service is on, as on the board: an
  // arrow into a bar for money in, out of a bar for money out. "Not offered" is said in words.
  const disc =
    flow === 'in'
      ? 'bg-success-surface'
      : flow === 'out'
        ? 'bg-warning-surface'
        : 'bg-sand-well';
  const Icon =
    flow === 'in' ? ArrowLineLeft : flow === 'out' ? ArrowLineRight : Minus;
  const tint =
    flow === 'in'
      ? theme.color.status.success.foreground
      : flow === 'out'
        ? theme.booking.color.scheduled
        : theme.color.text.secondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy('{{name}}, {{state}}. Change', {
        name,
        state: offered ? copy('offered') : copy('not offered'),
      })}
      onPress={onPress}
      className={`min-h-16 flex-row items-start gap-3 py-4 ${PRESS_ROW} ${divided ? 'border-t border-border' : ''}`}
    >
      {({ pressed }) => (
        <>
          <View
            className={`h-10 w-10 items-center justify-center rounded-pill ${disc}`}
          >
            <Icon size={theme.icon.medium} color={tint} />
          </View>
          <View className="min-w-0 flex-1 gap-1">
            <View className="flex-row flex-wrap items-baseline justify-between gap-x-2">
              <Text className="text-ink-primary type-label">{name}</Text>
              <Text
                className={`type-metadata ${offered ? 'font-jakarta-bold text-success-foreground' : 'font-jakarta-semibold text-ink-secondary'}`}
              >
                {offered ? copy('Offered') : copy('Not offered')}
              </Text>
            </View>
            <Text className="text-ink-secondary type-caption">{line}</Text>
            {offered && terms ? (
              <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
                {terms}
              </View>
            ) : null}
          </View>
          <View className="self-center">
            <PressCaret pressed={pressed} />
          </View>
        </>
      )}
    </Pressable>
  );
}

function Exposure({ flow, label }: { flow: 'in' | 'out'; label: string }) {
  return (
    <View
      className={`flex-row items-center gap-1 rounded-pill px-2 py-1 ${flow === 'in' ? 'bg-success-surface' : 'border border-capacity-reservedSurface bg-warning-surface'}`}
    >
      {flow === 'in' ? (
        <Check
          size={theme.icon.small}
          color={theme.color.status.success.foreground}
        />
      ) : (
        <WarningCircle
          size={theme.icon.small}
          color={theme.booking.color.scheduled}
        />
      )}
      <Text
        className={`font-jakarta-bold type-metadata ${flow === 'in' ? 'text-success-foreground' : 'text-booking-scheduled'}`}
      >
        {label}
      </Text>
    </View>
  );
}

const TermText = ({ children }: { children: string }) => (
  <Text className="font-jakarta-semibold text-ink-primary type-metadata">
    {children}
  </Text>
);

/**
 * COD services, each saying which way the money moves first: that is the owner's real exposure.
 * Every value is the saved setting; the whole row opens the COD editor.
 */
export function CodServices({
  settings,
  onEdit,
}: {
  settings: Settings;
  onEdit: () => void;
}) {
  const prepayFee = settings.cod_conversion_enabled
    ? copy('{{rate}} fee, up to {{max}}', {
        rate: percent(settings.cod_conversion_rate),
        max: peso(settings.max_digital_cod_amount),
      })
    : copy('No fee, up to {{max}}', {
        max: peso(settings.max_digital_cod_amount),
      });
  return (
    <Group title={copy('COD services')}>
      <Panel>
        <CodRow
          name={copy('Prepay COD online')}
          offered={settings.digital_cod_prefunding_enabled}
          flow="in"
          line={copy('Shopper pays you online, you pay the courier cash.')}
          terms={
            <>
              <Exposure flow="in" label={copy('Paid to you first')} />
              <TermText>{prepayFee}</TermText>
            </>
          }
          onPress={onEdit}
        />
        <CodRow
          divided
          name={copy('Deferred COD')}
          offered={settings.deferred_cod_enabled}
          flow="out"
          line={copy(
            'You pay the courier, shopper repays you +{{rate}} at pickup.',
            { rate: percent(settings.deferred_cod_premium_rate) },
          )}
          terms={
            <>
              <Exposure flow="out" label={copy('You pay out first')} />
              <TermText>
                {copy('Up to {{max}}, On-Demand only', {
                  max: peso(settings.max_deferred_cod_amount),
                })}
              </TermText>
            </>
          }
          onPress={onEdit}
        />
        <CodRow
          divided
          name={copy('Split COD payment')}
          offered={settings.mixed_cod_funding_enabled}
          flow="none"
          line={copy('Part cash at your store, part online.')}
          onPress={onEdit}
        />
      </Panel>
    </Group>
  );
}

/** The card drawn as the stack of notes the one shown review came from. */
export function SeeAllReviews({
  count,
  average,
  onPress,
}: {
  count: number;
  average: number | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID="see-all-reviews"
      className="min-h-prominent flex-row items-center gap-3 rounded-panel border border-border bg-surface p-3 active:bg-pressed-row"
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="h-12 w-12 items-center justify-center rounded-control bg-accent-amber"
        style={{
          transform: [{ rotate: '-6deg' }],
          boxShadow: theme.shadow.hangingTag,
        }}
      >
        <Star
          size={theme.icon.medium}
          weight="fill"
          color={theme.color.text.primary}
        />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="font-jakarta-extrabold text-body-owner text-ink-owner">
          {count === 1
            ? copy('See your 1 review')
            : copy('See all {{count}} reviews', { count })}
        </Text>
        <Text className="text-ink-secondary type-metadata">
          {average !== null
            ? copy('{{average}} average, newest first', {
                average: average.toFixed(1),
              })
            : copy('Newest first')}
        </Text>
      </View>
      <View className="h-10 w-10 items-center justify-center rounded-pill bg-action-owner">
        <ArrowRight
          size={theme.icon.medium}
          color={theme.color.text.onAction}
        />
      </View>
    </Pressable>
  );
}

/**
 * The account sheet: who is signed in, and Log out. The sheet is the confirmation: nothing logs
 * out on the first tap. A failed revocation still signs this device out (the session says so on
 * the sign-in page); it is never retried here.
 */
export function AccountSheet({
  visible,
  onClose,
  name,
  email,
  mobile,
  initials,
  onLogout,
  busy,
}: {
  visible: boolean;
  onClose: () => void;
  name: string | undefined;
  email: string | undefined;
  mobile: string | null | undefined;
  initials: string;
  onLogout: () => void;
  busy: boolean;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} testID="account-sheet">
      <View className="flex-row items-center gap-3">
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="h-12 w-12 items-center justify-center rounded-pill bg-tint-owner"
        >
          <Text className="font-jakarta-extrabold text-body-owner text-ink-owner">
            {initials || '?'}
          </Text>
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text
            translate={false}
            className="font-jakarta-bold text-body-shopper text-ink-primary"
          >
            {name}
          </Text>
          <Text
            selectable
            translate={false}
            className="text-ink-secondary type-caption"
          >
            {email}
          </Text>
          {mobile ? (
            <Text translate={false} className="text-ink-secondary type-caption">
              {mobile}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="border-t border-border" />
      <Text
        accessibilityRole="header"
        className="text-ink-primary type-auth-title"
      >
        Log out of AbotSari?
      </Text>
      <Text translate={false} className="text-ink-secondary type-body-owner">
        {copy(
          'Your store stays open and keeps its bookings. Sign in with {{email}} to come back.',
          { email: email ?? '' },
        )}
      </Text>
      <AppButton
        label="Log out"
        actor="store-owner"
        variant="secondary"
        icon={SignOut}
        loading={busy}
        disabled={busy}
        onPress={onLogout}
        testID="logout"
      />
      <AppButton
        label="Stay signed in"
        actor="store-owner"
        variant="sand"
        disabled={busy}
        onPress={onClose}
      />
    </BottomSheet>
  );
}

/** A notice block with a title, its body and an optional action. */
export function Notice({
  tone,
  title,
  body,
  action,
}: {
  tone: 'warning' | 'danger';
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <View
      accessibilityRole="alert"
      className={`flex-row items-start gap-3 rounded-panel px-4 py-3 ${tone === 'danger' ? 'bg-danger-surface' : 'bg-warning-surface'}`}
    >
      <WarningCircle
        size={theme.icon.standard}
        color={
          tone === 'danger'
            ? theme.color.status.danger.foreground
            : theme.booking.color.scheduled
        }
      />
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-ink-primary type-label">{title}</Text>
        <Text translate={false} className="text-ink-secondary type-caption">
          {body}
        </Text>
        {action ? <View className="mt-2 self-start">{action}</View> : null}
      </View>
    </View>
  );
}
