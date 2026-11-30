import {
  Camera,
  CheckCircle,
  Hourglass,
  IdentificationCard,
  Note,
  Storefront,
  WarningCircle,
  XCircle,
} from 'phosphor-react-native';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { AppScreen } from '@/components/ui/app-screen';
import { Text } from '@/components/ui/app-text';
import { DoorSign, type DoorKind } from '@/components/ui/storefront';
import { Valance } from '@/components/ui/valance';
import { signInset } from '@/features/auth/components/auth-sign';
import { BackDisc, Hidden, Stamp } from '@/features/booking/booking-line';
import {
  CelebrationBoundary,
  lazyLottie,
  useMotionReady,
} from '@/features/booking/booking-celebration';
import {
  DecorIcon,
  StatusChip,
  useOnline,
} from '@/features/booking/booking-ui';
import { OfflineStrip } from '@/features/booking/payment-ui';
import { copy } from '@/i18n/copy';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';
import {
  creditNoun,
  documentLabel,
  documentReason,
  type AppDocument,
} from './application';
import { DocumentPhoto, OwnerOnly, OwnerPin } from './application-ui';
import { StageStrip, type Tone } from './journey/journey-kit';
import { Problem, Skeleton } from './owner-chrome';

/**
 * Store registration, round 2 ("Pagtayo ng Tindahan", design/store-owner-canvas/redesign/
 * store-registration.html): every step adds one real piece to the store the owner is putting up.
 * The pin plants the stall, the name is lettered on the awning, four papers go up on the sampayan,
 * the application waits in a kraft folder, and approval brings the welcome load card. Every value
 * these draw is handed in from the server; decoration is hidden from screen readers.
 */

const color = theme.color;
const kraft = color.decor.kraft;
const hold = theme.booking.color.scheduled;

/** The wizard's three stages, and Home's four (Open follows setup). */
const WIZARD_STAGES = ['Details', 'Documents', 'Review'] as const;
export const HOME_STAGES = [...WIZARD_STAGES, 'Open'] as const;

/** The stage line with its one summary: "Step 2 of 3: Documents", or every stage still ahead. */
export function RegStages({
  stages,
  current,
  tone = 'act',
}: {
  stages: readonly string[];
  current: number;
  tone?: Tone;
}) {
  const names = stages.map((s) => copy(s));
  return (
    <StageStrip
      stages={names}
      current={current}
      tone={tone}
      label={
        current < 0
          ? copy('Steps: {{list}}', { list: names.join(', ') })
          : copy('Step {{n}} of {{total}}: {{name}}', {
              n: current + 1,
              total: names.length,
              name: names[current]!,
            })
      }
    />
  );
}

/**
 * The wizard's sign: back, the store's name lettered on the awning (a dashed "Your store" until it
 * has one), the step under it, the valance, the offline strip, then the stage line.
 */
export function RegSign({
  name,
  sub,
  onBack,
  step,
  tone = 'act',
  offline,
}: {
  name?: string | null;
  sub: string;
  onBack: () => void;
  /** The current stage, or undefined for a page with no line (the pin picker). */
  step?: number;
  tone?: Tone;
  offline?: string;
}) {
  const online = useOnline();
  const reduced = useReduceMotion();
  const title = name?.trim();
  return (
    <View className="bg-canvas" style={{ zIndex: 1 }}>
      <View className="flex-row items-center gap-3 bg-action-owner px-4 pb-3 pt-1">
        <BackDisc onPress={onBack} label={copy('Back')} />
        <View className="min-w-0 flex-1 items-start">
          {title ? (
            // Re-keyed on every change, so each letter typed lands with a short fade.
            <Animated.Text
              key={title}
              entering={
                reduced ? undefined : FadeIn.duration(theme.motion.sheet)
              }
              accessibilityRole="header"
              className="font-jakarta-extrabold text-ink-action type-auth-title"
            >
              {title}
            </Animated.Text>
          ) : (
            <View className="rounded-control border-2 border-dashed border-ink-action px-2">
              <Text
                accessibilityRole="header"
                className="font-jakarta-bold text-ink-action type-auth-title"
              >
                Your store
              </Text>
            </View>
          )}
          <Text className="font-jakarta-semibold text-ink-action type-caption">
            {sub}
          </Text>
        </View>
      </View>
      <Valance className="bg-action-owner" size={theme.space[6]} />
      {!online && offline ? (
        <View className="px-4 pt-2">
          <OfflineStrip consequence={offline} />
        </View>
      ) : null}
      {step !== undefined ? (
        <View className="px-4">
          <RegStages stages={WIZARD_STAGES} current={step} tone={tone} />
        </View>
      ) : null}
    </View>
  );
}

/** The stoop under Home's awning before approval: the store's name (or none yet) and its door. */
export function PreStoop({
  name,
  door,
  caption,
}: {
  /** Undefined while the application loads: an ellipsis, never a guess. */
  name: string | null | undefined;
  door: DoorKind;
  caption: string;
}) {
  return (
    <View className="flex-row items-start justify-between gap-3">
      <View className="min-w-0 flex-1 pt-3">
        <View className="flex-row items-center gap-1">
          <DecorIcon
            icon={Storefront}
            size={theme.icon.small}
            color={color.text.ownerAccent}
          />
          <Text className="text-ink-secondary type-metadata">Your store</Text>
        </View>
        <Text
          translate={false}
          className={`type-card-title ${name ? 'font-jakarta-extrabold text-ink-primary' : 'font-jakarta-bold text-ink-secondary'}`}
        >
          {name === undefined ? '…' : name || copy('Not registered yet')}
        </Text>
      </View>
      <View className="mr-2">
        <DoorSign kind={door} caption={caption} />
      </View>
    </View>
  );
}

// --- Scenes for Home's lead ---

/**
 * A sari-sari front on the owner's street: striped awning, a blank signboard waiting for a name,
 * the grill window with a strip of sachets, a rust door with SOON on it, and the white "add" pin
 * standing beside it. Crisp vector, decorative.
 */
export function ShopFront() {
  const A = color.action.owner;
  const CR = color.background.canvas;
  const K = kraft.top;
  const KE = kraft.edge;
  const sachets = [
    color.accent.peach,
    color.accent.amber,
    color.action.shopper,
    A,
    color.accent.peach,
    color.accent.amber,
    color.action.shopper,
    A,
  ];
  const shopW = theme.space[16] * 2 + theme.space[5];
  const shopH = (shopW * 110) / 160;
  return (
    <View className="absolute inset-0 bg-map-ownerGround">
      <Svg
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
        style={{ position: 'absolute' }}
      >
        <Path
          d="M-5 88 L105 70"
          stroke={theme.map.color.ownerCasing}
          strokeWidth={13}
        />
        <Path
          d="M-5 88 L105 70"
          stroke={color.surface.default}
          strokeWidth={10}
        />
        <Path
          d="M18 -5 V105 M82 -5 V105"
          stroke={theme.map.color.ownerCasing}
          strokeWidth={7}
        />
        <Path
          d="M18 -5 V105 M82 -5 V105"
          stroke={color.surface.default}
          strokeWidth={5}
        />
      </Svg>
      <View
        className="absolute bottom-3 flex-row items-end self-center"
        style={{ gap: theme.space[2] }}
      >
        <Svg width={shopW} height={shopH} viewBox="0 0 160 110">
          <Defs>
            <ClipPath id="reg-awning">
              <Path d="M14 24H146L156 42H4Z" />
            </ClipPath>
          </Defs>
          <Rect
            x={34}
            y={2}
            width={92}
            height={19}
            rx={3}
            fill={color.decor.notePaper}
            stroke={KE}
            strokeWidth={1.5}
          />
          <SvgText
            x={80}
            y={15.5}
            textAnchor="middle"
            fontFamily="PlusJakartaSans_800ExtraBold"
            fontSize={9.5}
            letterSpacing={0.8}
            fill={color.text.ownerAccent}
          >
            TINDAHAN MO
          </SvgText>
          <Rect
            x={16}
            y={40}
            width={128}
            height={68}
            fill={K}
            stroke={KE}
            strokeWidth={1.5}
          />
          <G clipPath="url(#reg-awning)">
            {Array.from({ length: 12 }, (_, i) => (
              <Rect
                key={i}
                x={4 + i * 12.67}
                y={24}
                width={12.67}
                height={18}
                fill={i % 2 ? CR : A}
              />
            ))}
          </G>
          {Array.from({ length: 11 }, (_, i) => (
            <Circle
              key={i}
              cx={10.7 + i * 13.4}
              cy={42}
              r={6.7}
              fill={i % 2 ? CR : A}
            />
          ))}
          <Rect
            x={26}
            y={50}
            width={74}
            height={42}
            rx={2}
            fill={color.text.onOwnerTint}
          />
          {sachets.map((fill, i) => (
            <Rect
              key={i}
              x={30 + i * 8.6}
              y={54}
              width={6}
              height={9 + (i % 3) * 2}
              rx={1}
              fill={fill}
            />
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <Path
              key={i}
              d={`M${32 + i * 9} 52V90`}
              stroke={K}
              strokeWidth={1.6}
            />
          ))}
          <Rect
            x={22}
            y={90}
            width={82}
            height={7}
            rx={1.5}
            fill={kraft.right}
            stroke={KE}
            strokeWidth={1.2}
          />
          <Rect x={112} y={52} width={24} height={56} rx={2} fill={A} />
          <Circle cx={131} cy={82} r={1.8} fill={CR} />
          <Rect
            x={114}
            y={58}
            width={20}
            height={10}
            rx={2}
            fill={color.decor.notePaper}
          />
          <SvgText
            x={124}
            y={65.4}
            textAnchor="middle"
            fontFamily="PlusJakartaSans_800ExtraBold"
            fontSize={5.6}
            fill={color.text.secondary}
          >
            SOON
          </SvgText>
          <Path
            d="M6 108H154"
            stroke={KE}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
        <OwnerPin kind="add" width={theme.space[8] + theme.space[1]} />
      </View>
    </View>
  );
}

/** The application in its kraft folder, stamped In review, beside the waiting hourglass. */
export function ReviewFolder({ name }: { name: string }) {
  const reduced = useReduceMotion();
  const ready = useMotionReady();
  const [BookingLottie] = useState(lazyLottie);
  const still = <Hourglass size={theme.icon.large} color={hold} />;
  const w = theme.space[16] * 2 + theme.space[6] + theme.space[1];
  const h = theme.space[16] + theme.space[8] + theme.space[1];
  return (
    <View className="absolute inset-0 flex-row items-center justify-center gap-4 pb-2">
      <View style={{ width: w, height: h, marginTop: theme.space[3] }}>
        <View
          className="absolute inset-0 rounded-card border"
          style={{ backgroundColor: kraft.right, borderColor: kraft.edge }}
        />
        <View
          className="absolute left-3 rounded-t-control border border-b-0 px-2 pb-1"
          style={{
            top: -theme.space[4] + 2,
            maxWidth: w - theme.space[6],
            backgroundColor: kraft.top,
            borderColor: kraft.edge,
          }}
        >
          <Text
            numberOfLines={1}
            translate={false}
            className="font-jakarta-extrabold text-decor-onCoin type-metadata"
          >
            {name}
          </Text>
        </View>
        <View
          className="absolute left-3 right-4 top-2 rounded-control bg-surface"
          style={{
            height: h - theme.space[8],
            transform: [{ rotate: '-2deg' }],
          }}
        />
        <View
          className="absolute inset-x-0 bottom-0 top-4 rounded-card border"
          style={{
            backgroundColor: kraft.top,
            borderColor: kraft.edge,
            boxShadow: theme.shadow.hangingTag,
          }}
        />
        <View className="absolute left-5 top-10">
          <Stamp label={copy('In review')} tone="hold" small />
        </View>
      </View>
      <View
        className="items-center justify-center overflow-hidden rounded-pill border-4 border-booking-scheduled bg-surface"
        style={{ width: theme.space[16], height: theme.space[16] }}
      >
        {reduced || !ready ? (
          still
        ) : (
          <View
            className="items-center justify-center overflow-hidden rounded-pill bg-booking-scheduled"
            style={{ width: theme.space[12], height: theme.space[12] }}
          >
            <CelebrationBoundary fallback={still}>
              <Suspense fallback={still}>
                <BookingLottie kind="hourglass" size={theme.space[10]} />
              </Suspense>
            </CelebrationBoundary>
          </View>
        )}
      </View>
    </View>
  );
}

// --- The sampayan: four papers on a line, each pegged once the server has it ---

/** A paper's state: on the line (`ok`), arriving while it uploads (`up`), rejected, or not there. */
type PaperState = 'ok' | 'up' | 'bad' | 'gone';
const SHORT: Record<string, string> = {
  government_id: 'ID',
  store_photo: 'Storefront',
  barangay_clearance: 'Clearance',
  business_permit: 'Permit',
};
const TILT = [-4, 3, -2, 4];
/** The string's sag in px: a quadratic, 4 at each end and 42 at the middle. */
const sag = (t: number) => 4 * (1 - t) ** 2 + 80 * t * (1 - t) + 4 * t * t;

function Paper({
  type,
  state,
  index,
  small,
}: {
  type: string;
  state: PaperState;
  index: number;
  small: boolean;
}) {
  // The board's 58 × 70 paper (46 × 56 on the review card).
  const w = small ? theme.space[12] - 2 : theme.space[12] + theme.space[2] + 2;
  const h = small
    ? theme.space[12] + theme.space[2]
    : theme.space[16] + theme.space[1] + 2;
  if (state === 'gone')
    return (
      <View
        className="items-center justify-center rounded-control border-2 border-dashed border-border-add-edge bg-canvas"
        style={{ width: w, height: h, marginTop: theme.space[3] }}
      >
        <Text className="font-jakarta-extrabold text-ink-secondary type-card-title">
          {String(index + 1)}
        </Text>
      </View>
    );
  const Icon =
    type === 'government_id'
      ? IdentificationCard
      : type === 'store_photo'
        ? Storefront
        : Note;
  return (
    <View
      className={`gap-1 rounded-control bg-surface p-1 ${state === 'bad' ? 'border-2 border-danger-foreground' : ''}`}
      style={{
        width: w,
        height: h,
        marginTop: -theme.space[1],
        opacity: state === 'up' ? 0.55 : 1,
        boxShadow: theme.shadow.hangingTag,
        transform: [{ rotate: `${TILT[index % 4]}deg` }],
      }}
    >
      <View
        className="items-center justify-center rounded-control bg-photo-well"
        style={{ height: h / 2 }}
      >
        <Icon
          size={small ? theme.icon.small : theme.icon.medium}
          color={color.text.secondary}
        />
      </View>
      <View className="h-1 rounded-pill bg-border" />
      <View className="h-1 w-3/5 rounded-pill bg-border" />
      {state === 'bad' ? (
        <View
          className="absolute items-center justify-center rounded-pill border-2 border-surface bg-danger-foreground"
          style={{
            right: -theme.space[2],
            top: -theme.space[2],
            width: theme.space[5],
            height: theme.space[5],
          }}
        >
          <Text className="font-jakarta-extrabold text-ink-action type-metadata">
            !
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A paper that just went up drops onto its peg and swings once. */
function DropIn({ on, children }: { on: boolean; children: ReactNode }) {
  const t = useSharedValue(on ? 0 : 1);
  useEffect(() => {
    if (!on) return;
    t.value = 0;
    // The board keeps this one short swing under reduced motion too: it is the moment a paper lands.
    t.value = withTiming(1, {
      duration: theme.motion.navigation * 2,
      easing: Easing.out(Easing.back(2)),
    });
  }, [on, t]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 2),
    transform: [
      { translateY: (1 - t.value) * -theme.space[4] },
      { rotate: `${(1 - t.value) * 10}deg` },
    ],
  }));
  return (
    <Animated.View style={[{ transformOrigin: 'top' }, style]}>
      {children}
    </Animated.View>
  );
}

export function Sampayan({
  types,
  states,
  small = false,
}: {
  /** The required document types, in the order the owner gathers them. */
  types: string[];
  states: PaperState[];
  small?: boolean;
}) {
  const added = states.filter((s) => s === 'ok').length;
  const rejected = states.filter((s) => s === 'bad').length;
  // The paper whose upload was just confirmed while this line was showing.
  const before = useRef(states);
  const [dropped, setDropped] = useState(-1);
  // Keyed on the states' text: callers build a new array on every render.
  const key = states.join();
  useEffect(() => {
    const now = key.split(',');
    const i = now.findIndex((s, j) => s === 'ok' && before.current[j] !== 'ok');
    before.current = now as PaperState[];
    if (i >= 0) setDropped(i);
  }, [key]);
  const n = types.length;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        rejected
          ? copy(
              '{{added}} of {{total}} document photos added, {{rejected}} rejected',
              {
                added,
                total: n,
                rejected,
              },
            )
          : copy('{{added}} of {{total}} document photos added', {
              added,
              total: n,
            })
      }
      // The board's 126pt line (112 on the review card), labels included.
      style={{
        height: small
          ? theme.space[16] * 2 - theme.space[4]
          : theme.space[16] * 2 - 2,
      }}
    >
      <Hidden className="absolute inset-0">
        <Svg
          width="100%"
          height={theme.space[10]}
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <Path
            d="M0 4 Q50 40 100 4"
            fill="none"
            stroke={color.decor.string}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        </Svg>
        {types.map((type, i) => {
          const t = n === 1 ? 0.5 : 0.13 + (0.74 * i) / (n - 1);
          const state = states[i] ?? 'gone';
          const slot = theme.space[16] + theme.space[4];
          return (
            <View
              key={type}
              className="absolute items-center"
              style={{
                left: `${t * 100}%`,
                top: sag(t) - 6,
                width: slot,
                marginLeft: -slot / 2,
              }}
            >
              <DropIn on={i === dropped}>
                <View className="items-center">
                  {state === 'gone' ? null : (
                    <View
                      className="z-10 rounded-control border"
                      style={{
                        width: theme.space[2],
                        height: theme.space[4],
                        backgroundColor: kraft.top,
                        borderColor: kraft.edge,
                      }}
                    />
                  )}
                  <Paper type={type} state={state} index={i} small={small} />
                </View>
              </DropIn>
              <Text
                numberOfLines={1}
                className={`mt-1 type-metadata ${state === 'gone' ? 'text-ink-secondary' : 'font-jakarta-bold text-ink-primary'}`}
              >
                {copy(SHORT[type] ?? 'Document')}
              </Text>
            </View>
          );
        })}
      </Hidden>
    </View>
  );
}

// --- The welcome credits ---

/**
 * The welcome credits as a perforated ticket: one small peach card per credit, fanned like a hand
 * (at most six drawn), the count, and a Regalo stamp. Zero or unknown draws nothing.
 */
export function CreditFan({ count }: { count: number | null | undefined }) {
  const reduced = useReduceMotion();
  if (!count || count <= 0) return null;
  const k = Math.min(count, 6);
  const spread = k > 1 ? 64 / (k - 1) : 0;
  const fanW = theme.space[16] + theme.space[10] + theme.space[1];
  const notch = theme.space[4] + 2;
  return (
    <View
      accessible
      accessibilityLabel={copy(
        '{{count}} {{noun}}. Granted once when your store is approved.',
        { count, noun: creditNoun(count) },
      )}
      className="mt-2 flex-row rounded-panel bg-tint-owner"
    >
      <Hidden
        className="border-r-2 border-dashed border-action-owner"
        style={{ width: fanW, minHeight: theme.space[16] + theme.space[12] }}
      >
        {Array.from({ length: k }, (_, i) => (
          <FanCard
            key={i}
            angle={-32 + i * spread}
            delay={120 + i * 70}
            still={reduced}
          />
        ))}
        <Text className="absolute inset-x-0 bottom-2 text-center font-jakarta-extrabold text-ink-owner type-metadata">
          {copy('{{count}} × 1 PARCEL', { count })}
        </Text>
      </Hidden>
      {(['top', 'bottom'] as const).map((edge) => (
        <Hidden
          key={edge}
          className="absolute rounded-pill bg-canvas"
          style={{
            [edge]: -notch / 2,
            left: fanW - notch / 2 - 1,
            width: notch,
            height: notch,
          }}
        />
      ))}
      <View className="min-w-0 flex-1 justify-center gap-1 px-4 py-3">
        <Text
          translate={false}
          className="font-jakarta-extrabold text-ink-primary type-section-title"
        >
          <Text
            className="text-ink-owner type-tally-count"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {`${count} `}
          </Text>
          {creditNoun(count)}
        </Text>
        <Text className="text-ink-on-owner-tint type-caption">
          {
            'Granted once when your store is approved. Each one covers a parcel you accept.'
          }
        </Text>
      </View>
      <Hidden className="absolute -top-3 left-2">
        <Stamp label={copy('Regalo')} tone="act" small still={reduced} />
      </Hidden>
    </View>
  );
}

function FanCard({
  angle,
  delay,
  still,
}: {
  angle: number;
  delay: number;
  still: boolean;
}) {
  const r = useSharedValue(still ? angle : 0);
  useEffect(() => {
    if (still) return;
    r.value = withDelay(
      delay,
      withTiming(angle, { duration: theme.motion.navigation * 2 }),
    );
  }, [angle, delay, still, r]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${r.value}deg` }],
  }));
  const w = theme.space[8];
  const h = theme.space[10] + 2;
  return (
    <Animated.View
      className="absolute items-center rounded-control bg-accent-peach"
      style={[
        {
          left: '50%',
          bottom: theme.space[8] + 2,
          width: w,
          height: h,
          marginLeft: -w / 2,
          transformOrigin: `50% ${h * 1.6}px`,
          boxShadow: theme.shadow.hangingTag,
        },
        style,
      ]}
    >
      <View className="mt-1 h-1 w-3 rounded-pill bg-tint-owner" />
    </Animated.View>
  );
}

/** The one-line reminder after the pitch: a small peach load card and the count. */
export function CreditLine({ count }: { count: number | null | undefined }) {
  if (!count || count <= 0) return null;
  return (
    <View className="flex-row items-center gap-3 rounded-card bg-tint-owner py-2 pl-2 pr-3">
      <Hidden>
        <View
          className="items-center justify-center rounded-control bg-accent-peach"
          style={{
            width: theme.space[8] + 2,
            height: theme.space[10] + 2,
            transform: [{ rotate: '-5deg' }],
            boxShadow: theme.shadow.hangingTag,
          }}
        >
          <Text className="font-jakarta-extrabold text-decor-onCoin type-card-title">
            {String(count)}
          </Text>
        </View>
      </Hidden>
      <Text
        translate={false}
        className="min-w-0 flex-1 font-jakarta-semibold text-ink-on-owner-tint type-caption"
      >
        <Text className="font-jakarta-extrabold text-ink-owner">
          {`${count} ${creditNoun(count)}`}
        </Text>
        {` ${copy('arrive with approval.')}`}
      </Text>
    </View>
  );
}

/**
 * The welcome load card after approval, stamped Added: the credits the ledger actually granted.
 * Zero draws nothing.
 */
export function RegaloCard({ count }: { count: number | null | undefined }) {
  const reduced = useReduceMotion();
  const t = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    t.value = withTiming(1, {
      duration: theme.motion.navigation * 3,
      easing: Easing.out(Easing.back(1.6)),
    });
  }, [reduced, t]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: (1 - t.value) * -theme.space[8] },
      { rotate: `${6 - 10 * t.value}deg` },
    ],
  }));
  const { fontScale } = useWindowDimensions();
  if (!count || count <= 0) return null;
  const noun = creditNoun(count, true);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={copy(
        '{{count}} {{noun}} added. Granted once on store approval.',
        {
          count,
          noun,
        },
      )}
      className="items-center pt-1"
    >
      <Hidden>
        <View>
          <Animated.View
            className="overflow-hidden rounded-card bg-accent-peach px-4 pb-4 pt-6"
            style={[
              {
                width:
                  (theme.space[16] * 2 + theme.space[12]) *
                  Math.max(1, fontScale),
                transformOrigin: 'top',
                boxShadow: theme.shadow.hangingTag,
              },
              style,
            ]}
          >
            <View
              className="absolute self-center rounded-control bg-canvas"
              style={{
                top: theme.space[2],
                width: theme.space[6],
                height: theme.space[2],
              }}
            />
            <Text className="font-jakarta-extrabold text-decor-onCoin type-label">
              Regalo
            </Text>
            <Text
              translate={false}
              className="mt-1 font-jakarta-extrabold text-decor-onCoin type-credit-count"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {String(count)}
            </Text>
            <Text className="font-jakarta-bold text-decor-onCoin type-caption">
              parcel credits
            </Text>
            <View className="mt-3 items-center rounded-control bg-surface px-1 py-1">
              <Text className="font-jakarta-extrabold text-decor-onCoin type-metadata">
                Granted on approval
              </Text>
            </View>
          </Animated.View>
          <View className="absolute -right-6 top-16">
            <Stamp label={copy('Added')} tone="ok" still={reduced} />
          </View>
        </View>
      </Hidden>
      <View className="mt-4 items-center gap-1">
        <Text
          translate={false}
          className="text-center font-jakarta-extrabold text-ink-primary type-section-title"
        >
          {copy('{{count}} {{noun}} added', { count, noun })}
        </Text>
        <Text className="text-center text-ink-secondary type-caption">
          Granted once on store approval.
        </Text>
      </View>
    </View>
  );
}

// --- A document: one card per paper ---

/**
 * One required photo: its thumbnail (streamed through the owner's endpoint), its name, Added or
 * Rejected, the filename or why it is needed, and one line for what is happening to it now.
 * The actions (`children`) belong to the page; Home shows a rejected card without them.
 */
export function DocCard({
  type,
  document,
  uploading = false,
  problem,
  children,
}: {
  type: string;
  document?: AppDocument;
  uploading?: boolean;
  problem?: string;
  children?: ReactNode;
}) {
  const label = documentLabel(type);
  const rejected = document?.review_status === 'rejected';
  const added = !!document && !rejected;
  const line = uploading ? (
    <View
      accessible
      accessibilityLabel={copy('Uploading {{document}}', { document: label })}
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-2"
    >
      <ActivityIndicator size="small" color={hold} />
      <Text className="font-jakarta-semibold text-booking-scheduled type-caption">
        Uploading photo…
      </Text>
    </View>
  ) : problem || (rejected && document.review_reason) ? (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-start gap-2"
    >
      <DecorIcon
        icon={WarningCircle}
        size={theme.icon.medium}
        color={color.status.danger.foreground}
      />
      <Text
        translate={false}
        className="min-w-0 flex-1 font-jakarta-semibold text-danger-ink type-caption"
      >
        {problem || document?.review_reason}
      </Text>
    </View>
  ) : null;
  return (
    <View
      className={`gap-3 rounded-panel bg-surface p-3 ${rejected ? 'border-2 border-danger-foreground' : 'border border-border'}`}
    >
      <View className="flex-row items-start gap-3">
        {document && !uploading ? (
          <DocumentPhoto document={document} size="thumb" />
        ) : (
          <View
            className={`h-16 w-16 items-center justify-center rounded-control ${uploading ? 'bg-photo-well' : 'border-2 border-dashed border-border-add-edge bg-canvas'}`}
          >
            {uploading ? (
              <ActivityIndicator color={hold} />
            ) : (
              <DecorIcon
                icon={Camera}
                size={theme.icon.standard}
                color={color.text.secondary}
              />
            )}
          </View>
        )}
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-start justify-between gap-2">
            <Text
              accessibilityRole="header"
              translate={false}
              className="min-w-0 shrink font-jakarta-extrabold text-ink-primary type-card-title"
            >
              {label}
            </Text>
            {added ? (
              <StatusChip label="Added" icon={CheckCircle} tone="success" />
            ) : rejected ? (
              <StatusChip label="Rejected" icon={XCircle} tone="danger" />
            ) : null}
          </View>
          <Text translate={false} className="text-ink-secondary type-caption">
            {document ? document.original_name : documentReason(type)}
          </Text>
          {added && document.expires_on ? (
            <Text translate={false} className="text-ink-secondary type-caption">
              {copy('Valid until {{date}}', { date: document.expires_on })}
            </Text>
          ) : null}
          {line}
        </View>
      </View>
      {children}
    </View>
  );
}

/**
 * A wizard page before the application has loaded: the sign at its step, then the skeleton, or the
 * problem with Try again. Every registration page opens through this.
 */
export function RegLoading({
  step,
  error,
  retry,
  onBack,
}: {
  step: number;
  error: Error | null;
  retry: () => void;
  onBack: () => void;
}) {
  return (
    <OwnerOnly>
      <AppScreen
        headerBleed
        inset={signInset('store-owner')}
        header={
          <RegSign
            sub={copy('Register your store')}
            onBack={onBack}
            step={step}
          />
        }
      >
        <View className="py-4">
          {error ? (
            <Problem
              title="Your application could not load"
              body={error.message}
              retry={retry}
            />
          ) : (
            <Skeleton />
          )}
        </View>
      </AppScreen>
    </OwnerOnly>
  );
}
