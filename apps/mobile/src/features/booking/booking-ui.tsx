import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type ReactNode,
  type PropsWithChildren,
  type RefObject,
  type ComponentType,
} from 'react';
import {
  AccessibilityInfo,
  AppState,
  Image,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { Text } from '@/components/ui/app-text';
import { AppButton } from '@/components/ui/app-button';
import { AppScreen } from '@/components/ui/app-screen';
import {
  ArrowLeft,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  ClockCounterClockwise,
  Package,
  Wallet,
  type IconProps,
} from 'phosphor-react-native';
import { theme } from '@/theme/tokens';
import { copy } from '@/i18n/copy';
import { decide } from '@/stores/decision-store';
import { walletMarks } from '../../../assets/payment/wallet-marks';
import { peso, sizeNames } from './draft';
import type { EWallet } from './wallets';
import {
  canReplay,
  inFlight,
  readOperation,
  replayOperation,
  resolveOperation,
  closeOperation,
  type Operation,
} from './recovery';
/** The canvas fading to clear under the sign and its line. Decorative. */
function SignFade() {
  const canvas = theme.color.background.canvas;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      className="absolute inset-x-0"
      style={{ bottom: -theme.space[6], height: theme.space[6] }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="booking-sign-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={canvas} stopOpacity={1} />
            <Stop offset="1" stopColor={canvas} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#booking-sign-fade)" />
      </Svg>
    </View>
  );
}

export function BookingPage({
  title,
  subtitle,
  children,
  onBack = () => router.back(),
  pageKey,
  busy = false,
  footer,
  pinned,
  sign,
  signTone = 'sign',
  scrollRef: suppliedScrollRef,
  onScroll,
  onScrollLayout,
  onContentSizeChange,
  onRefresh,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  onBack?: () => void;
  pageKey?: string;
  busy?: boolean;
  footer?: ReactNode;
  /**
   * Content that stays on screen while the page scrolls, such as the booking progress tracker.
   * When given, the back button and title are pinned above the scroll region with it.
   */
  pinned?: ReactNode;
  /**
   * The store's sign with its line (`booking-line.tsx`), run edge to edge above the scroll region.
   * It carries the back button and the page's heading, so the title row is not drawn.
   */
  sign?: ReactNode;
  /** The sign's paint, so the status-bar inset above it matches. */
  signTone?: 'sign' | 'blank' | 'skeleton';
  scrollRef?: RefObject<ScrollView | null>;
  onScroll?: ScrollViewProps['onScroll'];
  onScrollLayout?: ScrollViewProps['onLayout'];
  onContentSizeChange?: ScrollViewProps['onContentSizeChange'];
  /** Pull-to-refresh: re-reads the server's state. */
  onRefresh?: () => Promise<unknown>;
}>) {
  const localScrollRef = useRef<ScrollView>(null);
  const scrollRef = suppliedScrollRef ?? localScrollRef;
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(title);
  }, [title, pageKey, scrollRef]);
  const titleRow = (
    <View className="flex-row items-center gap-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        className="min-h-target min-w-target items-center justify-center rounded-pill bg-surface"
      >
        <ArrowLeft color={theme.color.action.shopper} size={24} />
      </Pressable>
      <View className="flex-1">
        <Text
          accessibilityRole="header"
          className="font-jakarta-bold text-screen-title text-ink-primary"
        >
          {title}
        </Text>
        {subtitle && (
          <Text className="font-jakarta text-caption text-ink-secondary">
            {subtitle}
          </Text>
        )}
      </View>
    </View>
  );
  return (
    <AppScreen
      scrollRef={scrollRef}
      headerBleed={!!sign}
      inset={
        sign
          ? signTone === 'sign'
            ? { className: 'bg-action-shopper', statusBar: 'light' }
            : {
                className:
                  signTone === 'blank'
                    ? 'bg-photo-well'
                    : 'bg-disabled-surface',
                statusBar: 'dark',
              }
          : undefined
      }
      header={
        sign ? (
          // Drawn over the scroll region (zIndex) so the page scrolls under the line through a
          // soft fade, never a hard cut, as on the board.
          <View
            className="bg-canvas"
            style={{ zIndex: 1 }}
            pointerEvents={busy ? 'none' : 'box-none'}
          >
            {sign}
            <SignFade />
          </View>
        ) : pinned ? (
          <View
            className="gap-3 pb-3 pt-4"
            pointerEvents={busy ? 'none' : 'auto'}
          >
            {titleRow}
            {pinned}
          </View>
        ) : undefined
      }
      footer={footer}
      onScroll={onScroll}
      onScrollLayout={onScrollLayout}
      onContentSizeChange={onContentSizeChange}
      onRefresh={onRefresh}
    >
      <View
        className={`gap-6 ${pinned || sign ? 'pb-4 pt-3' : 'py-4'}`}
        // Keep the native parent stable when busy changes pointerEvents.
        // Fabric must not flatten/unflatten the form during submission.
        collapsable={false}
        pointerEvents={busy ? 'none' : 'auto'}
        accessibilityState={{ busy }}
      >
        {pinned || sign ? null : titleRow}
        {children}
      </View>
    </AppScreen>
  );
}

export function backOrReplace(fallback: '/shopper/home' | '/shopper/bookings') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
export function Section({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  return (
    <View className="gap-3">
      <Text
        accessibilityRole="header"
        className="font-jakarta-semibold text-section-title text-ink-primary"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}
// Opt in only on booking steps 1–4; later screens retain their layout.
export function BookingGroup({
  title,
  description,
  icon: Icon,
  children,
  bookingWide = false,
  expanded,
  onToggle,
  summary,
}: PropsWithChildren<{
  title: string;
  description?: string;
  icon: ComponentType<IconProps>;
  bookingWide?: boolean;
  /**
   * Passing `onToggle` makes the group collapsible: its header becomes the button that opens it,
   * and the children render only while `expanded`. For a group of fields nobody has to fill in.
   */
  expanded?: boolean;
  onToggle?: () => void;
  /** What the collapsed group holds, shown in place of the description while it is closed. */
  summary?: string;
}>) {
  const reduced = useReduceMotion();
  const collapsible = !!onToggle;
  const open = !collapsible || !!expanded;
  const caption = open ? description : (summary ?? description);
  const header = (
    <View className="gap-2">
      <View className="flex-row items-start gap-2">
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon size={24} color={theme.color.action.shopper} />
        </View>
        <Text
          accessibilityRole="header"
          className="min-w-0 flex-1 font-jakarta-semibold text-section-title text-ink-primary"
        >
          {title}
        </Text>
        {collapsible ? (
          <DecorIcon
            icon={open ? CaretUp : CaretDown}
            color={theme.color.action.shopper}
          />
        ) : null}
      </View>
      {caption ? (
        <Text className="font-jakarta text-caption text-ink-secondary">
          {caption}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View
      className={`gap-4 rounded-panel p-4 ${bookingWide ? 'border border-booking-storeBorder bg-surface' : 'bg-surface'}`}
    >
      {collapsible ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={caption}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          className="min-h-target justify-center active:opacity-80"
        >
          {header}
        </Pressable>
      ) : (
        header
      )}
      {open ? (
        collapsible ? (
          <Animated.View
            entering={reduced ? undefined : FadeIn.duration(theme.motion.state)}
          >
            {children}
          </Animated.View>
        ) : (
          children
        )
      ) : null}
    </View>
  );
}

export function SelectionIndicator({
  selected,
  color = theme.color.action.shopper,
}: {
  selected: boolean;
  color?: string;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="h-6 w-6 shrink-0 items-center justify-center rounded-pill border-2"
      style={{
        borderColor: selected ? color : theme.booking.color.subtle,
        backgroundColor: selected ? color : 'transparent',
      }}
    >
      {selected ? (
        <Check size={16} color={theme.color.text.onAction} weight="regular" />
      ) : null}
    </View>
  );
}
export function Notice({ children }: PropsWithChildren) {
  return (
    <View className="gap-2 rounded-panel bg-panel-shopper p-4">
      <Text
        accessibilityLiveRegion="polite"
        className="text-ink-primary type-body-shopper"
      >
        {children}
      </Text>
    </View>
  );
}
export function Choice({
  label,
  detail,
  selected,
  onPress,
  disabled = false,
  icon: Icon,
  layout = 'row',
  presentation = 'default',
}: {
  label: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  icon?: ComponentType<IconProps>;
  layout?: 'row' | 'tile';
  presentation?: 'default' | 'booking';
}) {
  const { fontScale } = useWindowDimensions();
  const fullWidthDetail =
    layout === 'row' && fontScale >= theme.layout.largeFontScale;
  if (presentation === 'booking') {
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityHint={detail}
        accessibilityState={{ checked: selected, disabled }}
        disabled={disabled}
        onPress={onPress}
        className={`min-h-prominent gap-3 rounded-panel border-2 p-3 active:opacity-80 ${layout === 'tile' ? 'min-w-0 flex-1' : 'flex-row flex-wrap items-start'} ${selected ? 'border-action-shopper bg-booking-walkSurface' : 'border-booking-storeBorder bg-surface'}`}
      >
        <View
          className={
            layout === 'tile'
              ? 'flex-row items-center justify-between'
              : 'h-6 w-6 shrink-0 items-center justify-center'
          }
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {Icon ? (
            <Icon
              size={24}
              color={
                selected
                  ? theme.color.action.shopper
                  : theme.color.text.secondary
              }
            />
          ) : (
            <View className="h-6 w-6" />
          )}
          {layout === 'tile' ? (
            <SelectionIndicator selected={selected} />
          ) : null}
        </View>
        <View className={layout === 'tile' ? 'gap-2' : 'min-w-0 flex-1 gap-2'}>
          <Text className="font-jakarta-semibold text-label text-ink-primary">
            {label}
          </Text>
          {detail && !fullWidthDetail ? (
            <Text className="font-jakarta text-caption text-ink-secondary">
              {detail}
            </Text>
          ) : null}
        </View>
        {layout === 'row' ? <SelectionIndicator selected={selected} /> : null}
        {detail && fullWidthDetail ? (
          <Text className="w-full font-jakarta text-caption text-ink-secondary">
            {detail}
          </Text>
        ) : null}
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={detail}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-prominent gap-3 rounded-panel border p-4 ${layout === 'tile' ? 'flex-1' : 'flex-row items-center'} ${selected ? 'border-action-shopper bg-panel-shopper' : Icon ? 'border-ink-secondary bg-surface' : 'border-border bg-surface'}`}
    >
      {Icon && (
        <View
          className={
            layout === 'tile' ? 'flex-row items-center justify-between' : ''
          }
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon
            size={theme.icon.standard}
            color={
              selected ? theme.color.action.shopper : theme.color.text.secondary
            }
          />
          {layout === 'tile' &&
            (selected ? (
              <CheckCircle
                size={24}
                color={theme.color.action.shopper}
                weight="fill"
              />
            ) : (
              <View className="h-6 w-6 rounded-pill border border-ink-secondary" />
            ))}
        </View>
      )}
      <View className="flex-1 gap-1">
        <Text className="font-jakarta-semibold text-label text-ink-primary">
          {label}
        </Text>
        {detail && (
          <Text className="text-ink-secondary type-caption">{detail}</Text>
        )}
      </View>
      {layout === 'row' && selected && (
        <CheckCircle
          size={24}
          color={theme.color.action.shopper}
          weight="fill"
        />
      )}
      {layout === 'row' && Icon && !selected && (
        <View className="h-6 w-6 rounded-pill border border-ink-secondary" />
      )}
    </Pressable>
  );
}
/**
 * Icons beside a label that already says the same thing are decorative, so they stay out of the
 * accessibility tree. Every call site that draws a glyph on this screen goes through here.
 */
export function DecorIcon({
  icon: Icon,
  color = theme.color.text.primary,
  size = theme.icon.medium,
  weight = 'regular',
}: {
  icon: ComponentType<IconProps>;
  color?: string;
  size?: number;
  weight?: IconProps['weight'];
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon size={size} color={color} weight={weight} />
    </View>
  );
}

// Two columns of labelled values need roughly 180pt each before the amounts start wrapping
// mid-number, and at 130% text they need more than the screen has. Below either threshold every
// side-by-side pair on this screen folds into one column rather than clipping.
export function useStacked() {
  const { width, fontScale } = useWindowDimensions();
  return width < 390 || fontScale >= theme.layout.largeFontScale;
}

// A label/value row holds both columns only while the row has the width for them. `budget.detailRow`
// is 296pt at 360, and the widest pair on the payment panel measures 287pt — 3% of headroom, which a
// 110% text setting or a sub-360pt screen spends immediately. Past either threshold the value moves
// under its own label, because React Native breaks a word that outgrows its column rather than
// shrinking it: "Submitted" rendered as "Submitte" over "d" on a real phone.
export function useStackedRows() {
  const { width, fontScale } = useWindowDimensions();
  return width < 360 || fontScale >= theme.layout.rowStackFontScale;
}

const TILE_TONES = {
  /** Solid actor accent — the anchor of a section header. */
  shopper: { surface: 'bg-action-shopper', color: theme.color.text.onAction },
  /** Quiet tint for a thumbnail standing beside its own name. */
  mint: { surface: 'bg-booking-mint', color: theme.color.action.shopper },
  /** The documented fee surface, for money. */
  fee: { surface: 'bg-booking-feeSurface', color: theme.color.action.owner },
} as const;

export type TileTone = keyof typeof TILE_TONES;

/** The square glyph tile that opens a section header or a list row. Decorative throughout. */
export function IconTile({
  icon,
  tone = 'shopper',
  size = theme.target.minimum,
}: {
  icon: ComponentType<IconProps>;
  tone?: TileTone;
  size?: number;
}) {
  const { surface, color } = TILE_TONES[tone];
  return (
    <View
      className={`shrink-0 items-center justify-center rounded-control ${surface}`}
      style={{ width: size, height: size }}
    >
      <DecorIcon icon={icon} size={theme.icon.standard} color={color} />
    </View>
  );
}

/** A titled card. `count` is rendered beside the title rather than concatenated into it. */
export function SectionCard({
  icon,
  tone,
  title,
  count,
  children,
}: PropsWithChildren<{
  icon: ComponentType<IconProps>;
  tone?: TileTone;
  title: string;
  count?: number;
}>) {
  return (
    <View className="gap-4 rounded-panel bg-surface p-4">
      <View className="flex-row items-center gap-3">
        <IconTile icon={icon} tone={tone} />
        <Text
          accessibilityRole="header"
          className="min-w-0 flex-1 font-jakarta-semibold text-section-title text-ink-primary"
        >
          {title}
        </Text>
        {count !== undefined && (
          <Text
            translate={false}
            className="shrink-0 font-jakarta-semibold text-section-title text-ink-secondary"
          >
            {`(${count})`}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

const CHIP_TONES = {
  success: {
    surface: 'bg-success-surface',
    text: 'text-success-foreground',
    color: theme.color.status.success.foreground,
  },
  warning: {
    surface: 'bg-warning-surface',
    text: 'text-warning-foreground',
    color: theme.color.status.warning.foreground,
  },
  danger: {
    surface: 'bg-danger-surface',
    text: 'text-danger-foreground',
    color: theme.color.status.danger.foreground,
  },
  neutral: {
    surface: 'bg-booking-mint',
    text: 'text-ink-primary',
    color: theme.color.text.primary,
  },
} as const;

export type ChipTone = keyof typeof CHIP_TONES;

/**
 * A status badge. The icon and the label are both required: tone alone is never allowed to carry
 * the meaning, and the label wraps rather than truncating.
 */
export function StatusChip({
  label,
  icon,
  tone = 'neutral',
  translate = true,
}: {
  label: string;
  icon: ComponentType<IconProps>;
  tone?: ChipTone;
  /** Off for server-authored text — a shopper's own note is not a catalogue string. */
  translate?: boolean;
}) {
  const { surface, text, color } = CHIP_TONES[tone];
  return (
    <View
      className={`shrink flex-row items-center gap-1 self-start rounded-pill px-3 py-1 ${surface}`}
    >
      <DecorIcon icon={icon} size={theme.icon.small} color={color} />
      <Text
        translate={translate}
        className={`shrink font-jakarta-semibold text-caption ${text}`}
      >
        {label}
      </Text>
    </View>
  );
}

/**
 * A parcel's size as a pill. Medium wears the scheduled amber so it reads apart from Small at a
 * glance: it is the size that costs more. Unknown sizes show what the server sent, never a guess.
 */
export function SizeBadge({ size }: { size: string }) {
  const medium = size === 'medium';
  return (
    <View
      className={`shrink-0 flex-row items-center gap-1 self-start rounded-pill px-2 py-1 ${medium ? 'bg-booking-scheduledTint' : 'bg-disabled-surface'}`}
    >
      <DecorIcon
        icon={Package}
        size={theme.icon.small}
        color={
          medium ? theme.booking.color.scheduled : theme.color.text.secondary
        }
      />
      <Text
        className={`font-jakarta-bold text-metadata ${medium ? 'text-booking-scheduled' : 'text-ink-secondary'}`}
      >
        {sizeNames[size] ?? 'Parcel'}
      </Text>
    </View>
  );
}

/**
 * A label and the value it names.
 *
 * The default two-column form needs the width of a panel row — `budget.detailRow`, 296pt at
 * 360 — because the value is 16/24 SemiBold and the label only gets what is left. Nested in
 * anything narrower the label's slot collapses and a single word breaks mid-word on a device,
 * which is not a wrap React Native will spare you. `useStackedRows` folds the row into one
 * column once the screen or the text scale takes that width away; what it cannot see is a
 * container narrower than the screen. Inside one of those use `compact`:
 * it always stacks and drops both halves to the metadata role, so it fits a 212pt column at
 * 320pt and reads as subordinate to whatever sits above it.
 */
export function Line({
  label,
  value,
  variant = 'row',
}: {
  label: string;
  value: string;
  variant?: 'row' | 'compact';
}) {
  const compact = variant === 'compact';
  const stacked = useStackedRows() || compact;
  return (
    <View
      className={`gap-1 ${stacked ? '' : 'flex-row items-start justify-between gap-3'}`}
    >
      <Text
        className={`text-ink-secondary ${compact ? 'type-metadata' : 'type-caption'} ${stacked ? '' : 'min-w-0 shrink'}`}
      >
        {label}
      </Text>
      <Text
        selectable
        className={`text-ink-primary ${compact ? 'font-jakarta-semibold text-metadata' : 'font-jakarta-semibold text-body-shopper'} ${stacked ? '' : 'min-w-0 shrink text-right'}`}
        translate={false}
      >
        {value}
      </Text>
    </View>
  );
}
export function AmountRow({
  label,
  amount,
  supporting,
  strong = false,
  tag,
}: {
  label: string;
  amount: string;
  supporting?: string;
  strong?: boolean;
  /** A pill after the label, e.g. the parcel's size beside its fee. */
  tag?: ReactNode;
}) {
  const stacked = useStackedRows();
  const labelText = (
    <Text
      className={
        strong
          ? 'font-jakarta-semibold text-body-shopper text-ink-primary'
          : 'font-jakarta text-caption text-ink-secondary'
      }
    >
      {label}
    </Text>
  );
  return (
    // Amounts are short and tabular, so the label yields width to them rather than the
    // other way round: the amount stays whole on one line and the label wraps if needed.
    <View
      className={`gap-1 ${strong ? 'border-t border-border pt-3' : ''} ${stacked ? '' : 'flex-row items-baseline justify-between gap-3'}`}
    >
      <View className={`min-w-0 gap-1 ${stacked ? '' : 'flex-shrink'}`}>
        {tag ? (
          <View className="flex-row flex-wrap items-center gap-2">
            {labelText}
            {tag}
          </View>
        ) : (
          labelText
        )}
        {!!supporting && (
          <Text className="font-jakarta text-caption text-ink-secondary">
            {supporting}
          </Text>
        )}
      </View>
      <Text
        translate={false}
        selectable
        className={`font-jakarta-semibold text-body-shopper tabular-nums text-ink-primary ${stacked ? '' : 'shrink-0 text-right'}`}
      >
        {peso(amount)}
      </Text>
    </View>
  );
}
// Provider marks are decorative: every place that shows one also names the provider. The tiles
// carry the providers' own backgrounds, so they are drawn undistorted and untinted at a square
// aspect, per the brand guidelines noted in assets/payment/wallet-marks.ts. A wallet with no
// mark bundled yet gets a neutral wallet tile; its name beside it does the recognising.
export function WalletMark({
  provider,
  size = theme.icon.standard,
}: {
  provider: EWallet;
  size?: number;
}) {
  const mark = (walletMarks as Partial<Record<EWallet, number>>)[provider];
  const tile = {
    width: size,
    height: size,
    borderRadius: theme.radius.control,
  };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {mark ? (
        <Image source={mark} resizeMode="contain" style={tile} />
      ) : (
        <View
          className="items-center justify-center bg-wallet-otherTint"
          style={tile}
        >
          <Wallet
            size={Math.round(size * 0.6)}
            color={theme.color.wallet.other}
            weight="bold"
          />
        </View>
      )}
    </View>
  );
}
// Split out so a screen can tell "offline" apart from "blurred or backgrounded" and say so.
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(
    () =>
      NetInfo.addEventListener((state) =>
        setOnline(
          state.isConnected !== false && state.isInternetReachable !== false,
        ),
      ),
    [],
  );
  return online;
}
export function useLiveScreen() {
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const online = useOnline();
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => sub.remove();
  }, []);
  return focused && active && online;
}
export function Recovery({
  account,
  revision = 0,
  onResolved,
}: {
  account: number;
  revision?: number;
  onResolved?: (booking: number) => void;
}) {
  const [operation, setOperation] = useState<Operation | null>(null);
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const live = useLiveScreen();
  // Held in a ref so an inline `onResolved` does not rebuild `check` — and re-fire the immediate
  // lookup below — on every render of the parent.
  const resolvedRef = useRef(onResolved);
  useEffect(() => {
    resolvedRef.current = onResolved;
  });
  const check = useCallback(async () => {
    // The screen's own request is still being sent; it reports its own outcome.
    if (inFlight(account)) return;
    try {
      const saved = await readOperation(account);
      setOperation(saved);
      if (!saved) {
        setMessage('');
        return;
      }
      const result = await resolveOperation(account);
      if (!result) {
        // Settled by the live request while the lookup ran: nothing is left to recover.
        setOperation(null);
        setMessage('');
      } else if (result.status === 'closed') {
        setOperation(null);
        setMessage(
          'We’ve confirmed this request is closed. You can continue now.',
        );
      } else if (result.status === 'completed' && result.booking_id) {
        setOperation(null);
        setMessage('');
        resolvedRef.current?.(result.booking_id);
      } else
        setMessage(
          'We can’t confirm yet whether it went through. That doesn’t mean it failed. Check again before you send another.',
        );
    } catch (error) {
      setMessage((error as Error).message);
    }
  }, [account]);
  useEffect(() => {
    if (live) {
      const initial = setTimeout(() => void check(), 0);
      const interval = setInterval(() => void check(), 5000);
      return () => {
        clearTimeout(initial);
        clearInterval(interval);
      };
    }
  }, [live, check, revision]);
  if (!operation && !message) return null;
  return (
    <Section title="Check your last request">
      <Notice>{message || 'Checking whether it went through…'}</Notice>
      <AppButton
        label="Check if it went through"
        variant="secondary"
        onPress={() => void check()}
      />
      {operation && !canReplay(account) && (
        <>
          <Notice>
            The details you sent aren’t on this phone anymore. Check your
            bookings, or close this request. Closing shows you the booking if it
            went through, and stops it going through later. It doesn’t cancel a
            booking or undo a transfer.
          </Notice>
          <AppButton
            label="View your bookings"
            variant="secondary"
            onPress={() => router.push('/shopper/bookings')}
          />
          <AppButton
            label="Close this request"
            variant="secondary"
            loading={working}
            onPress={() =>
              decide({
                title: 'Close this request?',
                message:
                  'We’ll first check whether it went through. If it didn’t, it won’t go through later. Money you already sent stays with the account you sent it to.',
                record: operation.bookingId
                  ? copy('Booking #{{id}}', { id: operation.bookingId })
                  : undefined,
                icon: ClockCounterClockwise,
                // Closing never cancels a booking or reverses a transfer, so it is not a red action.
                tone: 'neutral',
                confirmLabel: 'Close request',
                cancelLabel: 'Keep checking',
                onConfirm: () => {
                  setWorking(true);
                  void closeOperation(account)
                    .then((result) => {
                      if (result?.status === 'closed') {
                        setOperation(null);
                        setMessage(
                          'We’ve confirmed this request is closed. You can continue now.',
                        );
                      } else if (result?.booking_id) {
                        setOperation(null);
                        setMessage('');
                        onResolved?.(result.booking_id);
                      } else void check();
                    })
                    .catch((e) => setMessage(e.message))
                    .finally(() => setWorking(false));
                },
              })
            }
          />
        </>
      )}
      {operation && canReplay(account) && (
        <AppButton
          label="Send the same request again"
          loading={working}
          onPress={() => {
            setWorking(true);
            void replayOperation(account)
              .then((result) => {
                const resource = result as { id?: number; booking_id?: number };
                const id =
                  operation.scope === 'payment.booking.submit'
                    ? resource.booking_id
                    : resource.id;
                if (id) {
                  setOperation(null);
                  setMessage('');
                  onResolved?.(id);
                } else void check();
              })
              .catch((e) => setMessage(e.message))
              .finally(() => setWorking(false));
          }}
        />
      )}
    </Section>
  );
}
