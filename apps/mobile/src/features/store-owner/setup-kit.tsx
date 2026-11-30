import {
  ArrowRight,
  Storefront,
  Truck,
  User,
  Wallet,
  WarningCircle,
  type IconProps,
} from 'phosphor-react-native';
import {
  createContext,
  useContext,
  useEffect,
  type ComponentType,
  type ReactNode,
} from 'react';
import { Pressable, View, type View as ViewType } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Polygon } from 'react-native-svg';
import { Text } from '@/components/ui/app-text';
import { StringLine } from '@/components/ui/storefront';
import { Valance } from '@/components/ui/valance';
import { Swing, useBleed } from '@/features/auth/components/auth-sign';
import { Hidden, ParcelBox, Stamp } from '@/features/booking/booking-line';
import { DecorIcon, WalletMark } from '@/features/booking/booking-ui';
import { isWallet } from '@/features/booking/wallets';
import { copy } from '@/i18n/copy';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';
import { methodName, WEEKDAYS, type Summary } from './application';
import { Pushpin } from './journey/journey-kit';
import { AddDecal, Decal } from './my-store-ui';

/**
 * The setup editors ("Pagtayo ng Tindahan", round 2.2–2.3): each page opens on a stage, the counter
 * object it changes, built live from the values being edited. Problems are a pinned Paalala note
 * under the summary; Save ends the page. The stages are decoration: their summary line and the
 * controls below say the same in words.
 */

const color = theme.color;
const kraft = color.decor.kraft;
const hold = theme.booking.color.scheduled;
/** The door's two looks, shared by the big sign, the week tags and each day's switch. */
const SIGN = {
  open: {
    box: 'border-success-foreground bg-success-surface',
    ink: 'text-success-foreground',
    sub: 'text-ink-on-success-surface',
    word: 'BUKAS',
  },
  shut: {
    box: 'border-danger-foreground bg-danger-surface',
    ink: 'text-danger-foreground',
    sub: 'text-danger-ink',
    word: 'SARADO',
  },
} as const;
const signOf = (open: boolean) => (open ? SIGN.open : SIGN.shut);

// --- Where a problem points: the control registers itself, and flashes once when shown ---

/** Registers the control a problem key belongs to, so "Show me" can reach it. */
type Target = (key: string) => (node: ViewType | null) => void;
export const SpotContext = createContext<{
  target: Target;
  flash: string | null;
}>({ target: () => () => {}, flash: null });

/** A control a problem can point at. It rings once in danger when "Show me" lands on it. */
export function Spot({
  k,
  children,
  className,
}: {
  k: string;
  children: ReactNode;
  className?: string;
}) {
  const { target, flash } = useContext(SpotContext);
  return (
    <View ref={target(k)} collapsable={false} className={className}>
      {children}
      {flash === k ? (
        <Hidden className="absolute -inset-1 rounded-panel border-4 border-danger-foreground" />
      ) : null}
    </View>
  );
}

// --- The stage ---

const TINT = {
  owner: 'bg-tint-owner',
  sand: 'bg-sand-well',
  warn: 'bg-warning-surface',
  cork: 'bg-decor-corkboard-surface',
} as const;

/**
 * A full-bleed panel under the sign holding the counter object, scalloped like the awning. Its
 * object is one picture to a screen reader (`label`); `live` keeps the children reachable (the
 * cork board's tags are typed into).
 */
export function Stage({
  tint,
  label,
  live = false,
  children,
}: {
  tint: keyof typeof TINT;
  label: string;
  live?: boolean;
  children: ReactNode;
}) {
  const bleed = useBleed();
  const fill = TINT[tint];
  const inner = live ? (
    children
  ) : (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Hidden>{children}</Hidden>
    </View>
  );
  return (
    <View className={bleed}>
      <View
        className={`overflow-hidden px-4 pb-4 pt-4 ${fill}`}
        style={
          tint === 'cork'
            ? { borderWidth: theme.space[1] + 2, borderColor: kraft.right }
            : undefined
        }
      >
        {inner}
      </View>
      {tint === 'cork' ? null : (
        <Valance className={fill} size={theme.space[6]} />
      )}
    </View>
  );
}

/** The stage's line in the store's voice, read out as it changes. */
export function StageSum({ summary }: { summary: Summary }) {
  return (
    <View accessibilityLiveRegion="polite" className="-mt-1 items-center gap-1">
      <Text
        translate={false}
        className="text-center font-jakarta-extrabold text-ink-primary type-auth-title"
      >
        {summary.lead}
        {summary.em ? (
          <Text className="text-ink-owner">{summary.em}</Text>
        ) : null}
        {summary.after ?? ''}
      </Text>
      <Text
        translate={false}
        className="text-center text-ink-secondary type-body-owner"
      >
        {summary.sub}
      </Text>
    </View>
  );
}

/**
 * A card's edge, drawn over everything in it (its top band included): hairline, rust when on,
 * danger when it holds a problem. The width never moves the content.
 */
export function CardEdge({ on, bad }: { on: boolean; bad?: boolean }) {
  return (
    <Hidden
      className={`absolute inset-0 rounded-panel ${bad ? 'border-danger-foreground' : on ? 'border-action-owner' : 'border-border'}`}
      style={{
        borderWidth: bad || on ? theme.border.focus : theme.border.hairline,
        zIndex: 3,
      }}
    />
  );
}

// --- Paalala: what stops the save, pinned under the summary ---

export type Problem = { key: string; place: string; message: string };

export function Paalala({
  problems,
  unsure = false,
  canShow,
  onShow,
}: {
  problems: Problem[];
  /** The save may have landed: the amber note, with nothing to point at. */
  unsure?: boolean;
  canShow: (key: string) => boolean;
  onShow: (key: string) => void;
}) {
  if (!unsure && problems.length === 0) return null;
  return (
    <View
      accessibilityRole="alert"
      className={`mx-1 mb-1 mt-4 gap-2 rounded-control border-2 bg-decor-notePaper px-4 pb-3 pt-6 ${unsure ? 'border-booking-scheduled' : 'border-danger-foreground'}`}
      style={{
        boxShadow: theme.shadow.pinnedNote,
        transform: [{ rotate: '-0.6deg' }],
      }}
    >
      <Pushpin tone={unsure ? 'amber' : 'red'} />
      <View className="flex-row items-start gap-3">
        <DecorIcon
          icon={WarningCircle}
          size={theme.icon.standard}
          color={unsure ? hold : color.status.danger.foreground}
        />
        <View className="min-w-0 flex-1">
          <Text
            accessibilityRole="header"
            className="font-jakarta-extrabold text-ink-primary type-card-title"
          >
            {unsure
              ? copy('Your settings may not have saved')
              : problems.length === 1
                ? copy('Fix this before saving')
                : copy('Fix {{count}} things before saving', {
                    count: problems.length,
                  })}
          </Text>
          <Text className="text-ink-secondary type-caption">
            {unsure
              ? copy('Check your connection, then press Save again.')
              : copy('Nothing has been saved yet.')}
          </Text>
        </View>
      </View>
      {problems.map((p, i) => (
        <View
          key={p.key}
          className="flex-row items-start gap-3 border-t border-dashed border-border-danger-divider pt-2"
        >
          <Hidden>
            <View className="h-6 w-6 items-center justify-center rounded-pill bg-danger-foreground">
              <Text className="font-jakarta-extrabold text-ink-action type-metadata">
                {String(i + 1)}
              </Text>
            </View>
          </Hidden>
          <View className="min-w-0 flex-1">
            <Text
              translate={false}
              className="font-jakarta-extrabold text-ink-primary type-caption"
            >
              {p.place}
            </Text>
            <Text translate={false} className="text-danger-ink type-caption">
              {p.message}
            </Text>
            {canShow(p.key) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy('Show me: {{place}}', {
                  place: p.place,
                })}
                onPress={() => onShow(p.key)}
                className="min-h-target flex-row items-center gap-1 self-start active:opacity-70"
              >
                <Text className="font-jakarta-bold text-ink-owner underline type-caption">
                  Show me
                </Text>
                <DecorIcon
                  icon={ArrowRight}
                  size={theme.icon.small}
                  color={color.text.ownerAccent}
                />
              </Pressable>
            ) : null}
          </View>
        </View>
      ))}
      {unsure ? null : (
        <Hidden className="absolute bottom-3 right-3">
          <Stamp label={copy('Paalala')} tone="bad" small still />
        </Hidden>
      )}
    </View>
  );
}

// --- Hours: the big door sign and the week on a string ---

export function BigDoor({ open, today }: { open: boolean; today: string }) {
  const sign = signOf(open);
  return (
    <View className="items-center">
      <View
        className="h-3 w-3 rounded-pill"
        style={{ backgroundColor: kraft.edge }}
      />
      <Swing>
        <View className="items-center">
          <StringLine />
          <View
            className={`items-center rounded-card px-6 pb-2 pt-4 ${sign.box}`}
            style={{
              borderWidth: theme.border.focus + 1,
              minWidth: theme.space[16] * 3,
              boxShadow: theme.shadow.pinnedNote,
              transform: [{ rotate: '-2deg' }],
            }}
          >
            <View className="absolute top-2 h-2 w-2 rounded-pill bg-decor-string" />
            <Text
              className={`font-jakarta-extrabold type-tally-count ${sign.ink}`}
            >
              {sign.word}
            </Text>
            <Text
              translate={false}
              className={`font-jakarta-bold type-caption ${sign.sub}`}
            >
              {today}
            </Text>
          </View>
        </View>
      </Swing>
    </View>
  );
}

/** The string's sag across the week: 4 at each end, 22 in the middle. */
const weekSag = (t: number) => 4 * (1 - t) ** 2 + 40 * t * (1 - t) + 4 * t * t;

export function WeekTags({ opens }: { opens: boolean[] }) {
  const tag = theme.space[8] + theme.space[1];
  return (
    <View style={{ height: theme.space[16] + 2 }}>
      <Svg
        width="100%"
        height={30}
        viewBox="0 0 100 30"
        preserveAspectRatio="none"
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <Path
          d="M0 4 Q50 24 100 4"
          fill="none"
          stroke={color.decor.string}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </Svg>
      {WEEKDAYS.map((day, i) => {
        const t = 0.07 + i * (0.86 / 6);
        const on = !!opens[i];
        return (
          <View
            key={day}
            className={`absolute items-center rounded-control border-2 pb-1 pt-3 ${signOf(on).box}`}
            style={{
              left: `${t * 100}%`,
              top: weekSag(t) - 2,
              width: tag,
              marginLeft: -tag / 2,
              transform: [{ rotate: `${[-4, 3, -2, 4, -3, 2, -4][i]}deg` }],
              boxShadow: theme.shadow.hangingTag,
            }}
          >
            <View className="absolute top-1 h-1 w-1 rounded-pill bg-decor-string" />
            <Text
              className={`font-jakarta-extrabold type-tag-word ${signOf(on).ink} ${on ? '' : 'line-through'}`}
            >
              {day[0]}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** A day's own door sign, which is its switch: BUKAS or SARADO, always the word. */
export function DaySwitch({
  day,
  open,
  onChange,
}: {
  day: string;
  open: boolean;
  onChange: (open: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={copy('Open on {{day}}', { day })}
      accessibilityState={{ checked: open }}
      onPress={() => onChange(!open)}
      className="min-h-target items-center justify-center active:opacity-80"
      style={{ minWidth: theme.space[16] + theme.space[4] }}
    >
      <View
        className={`items-center rounded-control border-2 px-2 pb-1 pt-3 ${signOf(open).box}`}
        style={{
          minWidth: theme.space[16] + theme.space[2],
          transform: [{ rotate: open ? '-3deg' : '3deg' }],
          boxShadow: theme.shadow.hangingTag,
        }}
      >
        <View className="absolute top-1 h-1 w-1 rounded-pill bg-decor-string" />
        <Text
          className={`font-jakarta-extrabold type-metadata ${signOf(open).ink}`}
        >
          {signOf(open).word}
        </Text>
      </View>
    </Pressable>
  );
}

/** One end of a day's hours: the time, or a dashed "Set time" until it has one. */
export function TimeChip({
  name,
  time,
  bad,
  onPress,
}: {
  /** "Monday opens": the label names the day, which the chip leaves to the row. */
  name: string;
  time: string | null;
  bad: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        time
          ? copy('{{name}}, {{time}}', { name, time })
          : copy('{{name}}, not set', { name })
      }
      onPress={onPress}
      className={`min-h-target min-w-0 flex-1 items-center justify-center rounded-card px-2 active:bg-canvas ${bad ? 'border-2 border-danger-foreground bg-surface' : time ? 'border border-border-field bg-surface' : 'border border-dashed border-border-add-edge bg-surface'}`}
    >
      <Text
        translate={false}
        numberOfLines={1}
        className={`type-caption ${bad ? 'font-jakarta-bold text-danger-ink' : time ? 'font-jakarta-bold text-ink-primary' : 'font-jakarta-semibold text-ink-secondary'}`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {time ?? copy('Set time')}
      </Text>
    </Pressable>
  );
}

// --- Capacity: the shelf unit and its hanging count ---

const SHELF_DRAWN = 18;

export function ShelfUnit({ count }: { count: number }) {
  const k = Math.max(0, Math.min(count, SHELF_DRAWN));
  const rows = Math.ceil(k / 6);
  const box = theme.space[8] - 2;
  return (
    <View className="flex-row items-start">
      <View
        className="min-w-0 flex-1 gap-2 rounded-card px-3 pb-2 pt-3"
        style={{
          backgroundColor: color.background.canvas,
          borderWidth: theme.space[2] - 1,
          borderColor: kraft.right,
          boxShadow: theme.shadow.pinnedNote,
        }}
      >
        {Array.from({ length: Math.max(rows, 1) }, (_, r) => (
          <View
            key={r}
            className="flex-row justify-between border-b-2 pb-1"
            style={{ borderColor: kraft.edge }}
          >
            {Array.from({ length: 6 }, (_, j) => {
              const i = r * 6 + j;
              return (
                <View key={j} style={{ width: box, height: box }}>
                  {i < k ? (
                    <ParcelBox n={i + 1} state="blank" size={box} />
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
        {count > SHELF_DRAWN ? (
          <Text className="self-center font-jakarta-extrabold text-ink-owner type-caption">
            {copy('+ {{count}} more spaces', { count: count - SHELF_DRAWN })}
          </Text>
        ) : null}
      </View>
      <Swing>
        <View className="ml-2 items-center">
          <StringLine />
          <View
            className="items-center rounded-card bg-action-owner px-2 pb-1 pt-3"
            style={{
              minWidth: theme.space[12] + theme.space[2],
              transform: [{ rotate: '6deg' }],
              boxShadow: theme.shadow.hangingTag,
            }}
          >
            <View className="absolute top-1 h-2 w-2 rounded-pill bg-panel-owner" />
            <Text
              translate={false}
              className="font-jakarta-extrabold text-ink-action type-auth-title"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {String(count)}
            </Text>
            <Text className="font-jakarta-extrabold text-ink-action type-metadata">
              SPACES
            </Text>
          </View>
        </View>
      </Swing>
    </View>
  );
}

// --- Payments: the shop door, its glass, a sticker per method that is on ---

type DoorMethod = {
  method: string;
  on: boolean;
  account: string;
};

export function ShopDoor({
  methods,
  addable,
}: {
  methods: DoorMethod[];
  /** The next e-wallet the owner could add: its dashed sticker waits on the glass. */
  addable?: string;
}) {
  const on = methods.filter((m) => m.on);
  return (
    <View
      className="mx-3 rounded-t-card p-3"
      style={{
        backgroundColor: kraft.right,
        borderWidth: theme.border.focus,
        borderColor: kraft.edge,
        boxShadow: theme.shadow.pinnedNote,
      }}
    >
      <View
        className="gap-3 overflow-hidden rounded-control bg-surface px-3 pb-4 pt-3"
        style={{ minHeight: theme.layout.handoverPhoto }}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <Polygon
            points="36,0 48,0 0,48 0,36"
            fill={color.surface.pressedRow}
          />
          <Polygon
            points="60,0 64,0 0,64 0,60"
            fill={color.surface.pressedRow}
          />
        </Svg>
        <View className="items-center">
          <Text className="font-jakarta-extrabold text-ink-owner type-auth-title">
            BAYAD DITO
          </Text>
          <Text className="font-jakarta-bold text-ink-secondary type-metadata">
            We accept
          </Text>
        </View>
        <View className="flex-row flex-wrap justify-center gap-3">
          {on.map((m, i) => (
            <Decal
              key={m.method}
              method={m.method}
              account={m.account.replace(/\s/g, '') || null}
              showMissing
              index={i}
            />
          ))}
          {addable ? <AddDecal method={addable} /> : null}
        </View>
        {on.length === 0 ? (
          <Text className="text-center font-jakarta-semibold text-danger-ink type-caption">
            No way to pay yet. Shoppers can’t book you.
          </Text>
        ) : null}
      </View>
      <View
        className="absolute rounded-control"
        style={{
          right: 3,
          top: '50%',
          width: theme.space[2],
          height: theme.space[8] - 2,
          backgroundColor: hold,
        }}
      />
    </View>
  );
}

/** "0917 123 4567": an 11-digit mobile number as people read it; anything else as typed. */
const phoneDigits = (value: string) => {
  const digits = value.replace(/\s/g, '');
  const m = /^(\d{4})(\d{3})(\d{4})$/.exec(digits);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : digits;
};

/** A method's counter sign on its kraft stand: where the shopper pays, or grey and stamped Off. */
export function PayStandee({ method, account, on }: DoorMethod) {
  const wallet = isWallet(method);
  const name = methodName(method);
  const number = account.trim();
  return (
    <View
      className={`items-center px-4 pt-5 ${!on ? 'bg-sand-well' : wallet ? 'bg-tint-owner' : ''}`}
      style={on && !wallet ? { backgroundColor: kraft.top } : undefined}
    >
      <View
        className="w-full gap-2 rounded-t-card bg-surface px-4 py-3"
        style={{
          maxWidth: theme.space[16] * 4,
          opacity: on ? 1 : 0.55,
          transform: [{ rotate: '-1.5deg' }],
          boxShadow: theme.shadow.hangingTag,
        }}
      >
        <View className="flex-row items-center gap-3">
          {wallet ? (
            <WalletMark provider={method} size={theme.space[10] + 2} />
          ) : (
            <View
              className="items-center justify-center rounded-pill border-2 border-booking-scheduled bg-accent-peach"
              style={{
                width: theme.space[10] + 2,
                height: theme.space[10] + 2,
              }}
            >
              <Text className="font-jakarta-extrabold text-decor-onCoin type-section-title">
                ₱
              </Text>
            </View>
          )}
          <View className="min-w-0 flex-1">
            <Text
              translate={false}
              className="font-jakarta-extrabold text-ink-primary type-section-title"
            >
              {name}
            </Text>
            <Text className="font-jakarta-semibold text-ink-secondary type-metadata">
              {wallet ? 'Send to this number' : 'At your counter'}
            </Text>
          </View>
        </View>
        <View className="border-t border-dashed border-border-sand-edge pt-2">
          <Text
            translate={false}
            className={`text-center ${wallet && number ? 'font-jakarta-extrabold text-ink-primary type-verification-code' : wallet ? 'font-jakarta-bold text-ink-secondary type-body-owner' : 'font-jakarta-extrabold text-ink-owner type-body-owner'}`}
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {wallet
              ? number
                ? phoneDigits(number)
                : copy('Add your number below')
              : 'Bayad dito sa tindahan'}
          </Text>
        </View>
      </View>
      <View className="h-3 w-40" style={{ backgroundColor: kraft.right }} />
      {on ? null : (
        <View className="absolute right-4 top-4">
          <Stamp label={copy('Off')} tone="ink" small still />
        </View>
      )}
    </View>
  );
}

// --- COD: the kaha, a compartment per service, and each service's money route ---

function Stacks() {
  return (
    <View className="flex-row items-end gap-1">
      {[4, 6, 3].map((h, s) => (
        <View key={s}>
          {Array.from({ length: h }, (_, i) => (
            <View
              key={i}
              className="rounded-pill border border-booking-scheduled bg-accent-peach"
              style={{
                width: theme.space[6],
                height: theme.space[2] + 1,
                marginTop: -theme.space[1],
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function Drawer({
  deferred,
  prepay,
}: {
  deferred: boolean;
  prepay: boolean;
}) {
  const cell = (on: boolean, name: string) => (
    <View
      className="min-w-0 flex-1 items-center justify-end gap-2 rounded-control px-2 py-2"
      style={{
        backgroundColor: color.overlay.scrim,
        height: theme.space[16] + theme.space[8],
      }}
    >
      {on ? <Stacks /> : null}
      <Text className="text-center font-jakarta-extrabold text-ink-action type-metadata">
        {name}
      </Text>
      <Text className="font-jakarta-bold text-accent-peach type-metadata">
        {on ? 'On' : 'Off'}
      </Text>
    </View>
  );
  return (
    <View className="mx-3">
      <View
        className="flex-row gap-2 rounded-t-card p-3"
        style={{ backgroundColor: color.text.onOwnerTint }}
      >
        {cell(deferred, copy('Deferred COD'))}
        {cell(prepay, copy('Prepay online'))}
      </View>
      <View
        className="-mx-2 h-10 items-center justify-center rounded-b-card bg-action-owner"
        style={{ boxShadow: theme.shadow.pinnedNote }}
      >
        <Text className="absolute left-4 font-jakarta-extrabold text-ink-action type-metadata">
          KAHA
        </Text>
        <View className="h-2 w-12 rounded-pill bg-canvas" />
      </View>
    </View>
  );
}

function Node({
  icon: Icon,
  label,
  you = false,
  on,
}: {
  icon: ComponentType<IconProps>;
  label: string;
  you?: boolean;
  on: boolean;
}) {
  const fill = you && on;
  return (
    <View
      className="items-center gap-1"
      style={{ width: theme.space[16] - theme.space[1] }}
    >
      <View
        className={`h-11 w-11 items-center justify-center rounded-pill ${fill ? 'bg-action-owner' : 'bg-surface'}`}
        style={{ boxShadow: theme.shadow.hangingTag }}
      >
        <Icon
          size={theme.icon.medium}
          color={
            fill
              ? color.text.onAction
              : on
                ? color.text.ownerAccent
                : color.text.secondary
          }
        />
      </View>
      <Text className="text-center font-jakarta-bold text-ink-primary type-metadata">
        {label}
      </Text>
    </View>
  );
}

/** A dashed track the money runs along, right to left; its coin slides twice while the service is on. */
function Track({ n, on }: { n: number; on: boolean }) {
  const reduced = useReduceMotion();
  // Step 2's coin follows step 1's.
  const delay = n === 2 ? theme.motion.navigation * 3 : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    if (!on || reduced) return;
    x.value = 0;
    x.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, {
          duration: theme.motion.navigation * 5,
          easing: Easing.inOut(Easing.cubic),
        }),
        2,
        false,
      ),
    );
  }, [on, reduced, delay, x]);
  const coin = theme.space[5] + 2;
  const style = useAnimatedStyle(() => ({
    right: `${x.value * 100}%`,
    marginRight: -x.value * coin,
    opacity: x.value > 0 && x.value < 1 ? 1 : 0,
  }));
  return (
    <View className="mt-5 min-w-0 flex-1 border-t-2 border-dashed border-decor-kraft-edge">
      <View
        className="absolute h-5 w-5 items-center justify-center self-center rounded-pill border bg-surface"
        style={{ top: -theme.space[6] - 1, borderColor: kraft.edge }}
      >
        <Text className="font-jakarta-extrabold text-booking-scheduled type-metadata">
          {String(n)}
        </Text>
      </View>
      {on && !reduced ? (
        <Animated.View
          className="absolute items-center justify-center rounded-pill border border-booking-scheduled bg-accent-peach"
          style={[{ top: -coin / 2 - 1, width: coin, height: coin }, style]}
        >
          <Text className="font-jakarta-extrabold text-decor-onCoin type-metadata">
            ₱
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const ROUTE = {
  deferred: {
    band: 'ABONO',
    tint: 'bg-warning-surface',
    end: { icon: User, label: 'Shopper' },
    order: [1, 2],
    steps: [
      'You advance the COD to the courier.',
      'The shopper repays you at pickup, with your premium.',
    ],
  },
  prepay: {
    band: 'PADALA',
    tint: 'bg-tint-owner',
    end: { icon: Wallet, label: 'Shopper' },
    order: [2, 1],
    steps: [
      'The shopper sends the COD to your e-wallet before it arrives.',
      'You pay the courier when the parcel comes.',
    ],
  },
} as const;

/** Where a COD service's money goes: Courier, you, the shopper, two numbered steps. Decorative. */
export function MoneyRoute({
  kind,
  on,
}: {
  kind: 'deferred' | 'prepay';
  on: boolean;
}) {
  const r = ROUTE[kind];
  return (
    <Hidden>
      <View className={`gap-3 px-4 pb-4 pt-8 ${on ? r.tint : 'bg-sand-well'}`}>
        <Text className="absolute left-4 top-2 font-jakarta-extrabold text-ink-owner type-metadata">
          {r.band}
        </Text>
        <View className="flex-row items-start">
          <Node icon={Truck} label={copy('Courier')} on={on} />
          <Track n={r.order[0]} on={on} />
          <Node icon={Storefront} label={copy('You')} you on={on} />
          <Track n={r.order[1]} on={on} />
          <Node icon={r.end.icon} label={copy(r.end.label)} on={on} />
        </View>
        {r.steps.map((step, i) => (
          <View key={step} className="flex-row items-start gap-2">
            <View
              className="h-5 w-5 items-center justify-center rounded-pill border bg-surface"
              style={{ borderColor: kraft.edge }}
            >
              <Text className="font-jakarta-extrabold text-booking-scheduled type-metadata">
                {String(i + 1)}
              </Text>
            </View>
            <Text
              className={`min-w-0 flex-1 font-jakarta-semibold type-caption ${on ? 'text-ink-primary' : 'text-ink-secondary'}`}
            >
              {copy(step)}
            </Text>
          </View>
        ))}
        {on ? null : (
          <View className="absolute right-4 top-2">
            <Stamp label={copy('Off')} tone="ink" small still />
          </View>
        )}
      </View>
    </Hidden>
  );
}
