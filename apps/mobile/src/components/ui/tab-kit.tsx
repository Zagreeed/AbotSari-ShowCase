import { useEffect, type ComponentType, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Bell, type IconProps } from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { Valance } from '@/components/ui/valance';
import type { AuthActor } from '@/features/auth/auth-types';
import { Emblem, useBleed } from '@/features/auth/components/auth-sign';
import {
  BackDisc,
  Hidden,
  Hung,
  Clothesline,
} from '@/features/booking/booking-line';
import { DecorIcon } from '@/features/booking/booking-ui';
import { Bunting } from '@/features/welcome/duo-awning';
import { toggleLayout } from '@/features/store-owner/owner-bookings';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { copy } from '@/i18n/copy';
import { theme } from '@/theme/tokens';

/**
 * The tab pages' storefront ("Harap ng Tindahan", design/store-owner-canvas/redesign/tab-pages.html):
 * the awning every tab page opens under, the two tabs pegged on a string, and the bare objects an
 * empty list shows. Both actors draw them; the actor picks rust or teal. Decoration is hidden from
 * screen readers and never carries a value the words beside it don't.
 */

const kraft = theme.color.decor.kraft;

/**
 * Narrow enough that pairs of columns stop fitting: the 393pt phone at Large text lands here. A row
 * that needs more room passes its own `minWidth` (dp at 1x text).
 */
export function useNarrow(minWidth = 360) {
  const { width, fontScale } = useWindowDimensions();
  return (
    width / fontScale < minWidth || fontScale >= theme.layout.largeFontScale
  );
}

/** The awning's bell: a cream disc, the unread count on a peach coin. The count is the server's. */
function BellDisc({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        count
          ? copy('Notifications, {{count}} unread', { count })
          : copy('Notifications')
      }
      onPress={onPress}
      className="h-target w-target items-center justify-center rounded-pill bg-canvas active:opacity-80"
    >
      <DecorIcon
        icon={Bell}
        size={theme.icon.standard}
        color={theme.color.text.primary}
      />
      {count > 0 ? (
        <Hidden className="absolute -right-1 -top-1">
          <View className="h-6 min-w-6 items-center justify-center rounded-pill border-2 border-surface bg-accent-peach px-1">
            <Text
              translate={false}
              className="font-jakarta-extrabold text-decor-onCoin type-metadata"
            >
              {count > 9 ? '9+' : String(count)}
            </Text>
          </View>
        </Hidden>
      ) : null}
    </Pressable>
  );
}

/**
 * A tab page's awning: full bleed, scrolling with the page, under an `AppScreen` whose `inset` is
 * `signInset(actor)`. The logo disc (or Back), the title and its line, the bell; then the valance,
 * then whatever stands under it (`children`: Home's door sign, the Alerts filter) and the offline strip.
 */
export function TabAwning({
  actor,
  title,
  sub,
  bell,
  back,
  offline,
  children,
}: {
  actor: AuthActor;
  title: string;
  sub?: string;
  bell?: { count: number; onPress: () => void };
  back?: () => void;
  offline?: ReactNode;
  children?: ReactNode;
}) {
  const bleed = useBleed();
  const owner = actor === 'store-owner';
  const fill = owner ? 'bg-action-owner' : 'bg-action-shopper';
  return (
    <View className={`${bleed} mb-1`}>
      <View className={`flex-row items-center gap-3 px-4 pb-4 pt-1 ${fill}`}>
        {back ? (
          <BackDisc onPress={back} label={copy('Back')} />
        ) : (
          <Emblem size="compact" />
        )}
        <View className="min-w-0 flex-1">
          <Text
            accessibilityRole="header"
            translate={false}
            className="font-jakarta-extrabold text-ink-action type-auth-title"
          >
            {title}
          </Text>
          {sub ? (
            <Text
              translate={false}
              className={`font-jakarta-semibold type-caption ${owner ? 'text-ink-action' : 'text-accent-peach'}`}
            >
              {sub}
            </Text>
          ) : null}
        </View>
        {bell ? <BellDisc count={bell.count} onPress={bell.onPress} /> : null}
      </View>
      <Valance className={fill} size={theme.space[6]} />
      {children || offline ? (
        <View className={`gap-3 ${bleed === '-mx-4' ? 'px-4' : 'px-6'}`}>
          {children}
          {offline}
        </View>
      ) : null}
    </View>
  );
}

// --- Two tabs pegged on a string ---

/** A server count: a number, or why there isn't one. A count that never arrived is never 0. */
export type Count = number | 'loading' | 'unknown';

function CountBadge({ count, selected }: { count: Count; selected: boolean }) {
  const box =
    count === 'unknown'
      ? 'bg-warning-surface'
      : selected
        ? 'bg-accent-peach'
        : 'bg-sand-well';
  return (
    <View
      className={`h-6 min-w-6 items-center justify-center rounded-pill px-2 ${box}`}
    >
      {count === 'loading' ? (
        <View className="h-2 w-2 rounded-pill bg-disabled-surface" />
      ) : (
        <Text
          translate={false}
          className={`font-jakarta-extrabold text-metadata ${selected && count !== 'unknown' ? 'text-decor-onCoin' : 'text-ink-primary'}`}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {count === 'unknown' ? '!' : String(count)}
        </Text>
      )}
    </View>
  );
}

function TagTab({
  actor,
  label,
  icon,
  count,
  selected,
  icons,
  stacked,
  onPress,
}: {
  actor: AuthActor;
  label: string;
  icon: ComponentType<IconProps>;
  count?: Count;
  selected: boolean;
  icons: boolean;
  stacked: boolean;
  onPress: () => void;
}) {
  const reduced = useReduceMotion();
  // The chosen tag hangs lower on its peg. Under reduced motion it simply is lower.
  const drop = useSharedValue(selected ? theme.space[1] : 0);
  useEffect(() => {
    drop.set(
      withTiming(selected ? theme.space[1] : 0, {
        duration: reduced ? 0 : theme.motion.state,
      }),
    );
  }, [selected, reduced, drop]);
  const hang = useAnimatedStyle(() => ({
    transform: [{ translateY: drop.get() }],
  }));
  const owner = actor === 'store-owner';
  const fill = selected
    ? owner
      ? 'bg-action-owner'
      : 'bg-action-shopper'
    : 'border-2 border-border-add-edge bg-surface';
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={
        count === undefined
          ? copy(label)
          : typeof count === 'number'
            ? copy('{{label}}, {{count}}', { label: copy(label), count })
            : count === 'loading'
              ? copy('{{label}}, loading', { label: copy(label) })
              : copy('{{label}}, count not loaded', { label: copy(label) })
      }
      onPress={onPress}
      className={`${stacked ? '' : 'flex-1'} active:opacity-80`}
    >
      <Animated.View className="items-center" style={hang}>
        {stacked ? null : (
          <Hidden>
            <View
              className="z-10 -mb-2 rounded-control border"
              style={{
                width: theme.space[2],
                height: theme.space[4],
                backgroundColor: kraft.top,
                borderColor: kraft.edge,
              }}
            />
          </Hidden>
        )}
        {/* Selection is never colour alone: the fill, the weight and the lower hang carry it. */}
        <View
          className={`min-h-prominent w-full flex-row items-center justify-center gap-2 rounded-card px-2 ${fill}`}
          style={selected ? { boxShadow: theme.shadow.hangingTag } : undefined}
        >
          {icons ? (
            <DecorIcon
              icon={icon}
              size={theme.icon.medium}
              color={
                selected
                  ? theme.color.text.onAction
                  : theme.color.text.secondary
              }
            />
          ) : null}
          <Text
            className={`shrink text-body-owner ${selected ? 'font-jakarta-extrabold text-ink-action' : 'font-jakarta-bold text-ink-primary'}`}
          >
            {label}
          </Text>
          {count !== undefined ? (
            <CountBadge count={count} selected={selected} />
          ) : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Two tabs as tags pegged on a sagging string. Counts are optional (no fake badges). The icons go
 * first when the tags run short of room; at 200% text the tags stack and the string comes down.
 */
export function TagTabs<K extends string>({
  actor,
  tabs,
  accessibilityLabel: name,
  tab,
  onChange,
  counts,
  widest,
}: {
  actor: AuthActor;
  tabs: { key: K; label: string; icon: ComponentType<IconProps> }[];
  /** The tablist's name for screen readers; never drawn. */
  accessibilityLabel: string;
  tab: K;
  onChange: (tab: K) => void;
  counts?: Partial<Record<K, Count>>;
  /** The widest tab label at 1x when there are no counts. */
  widest?: number;
}) {
  const { width, fontScale } = useWindowDimensions();
  const layout = counts
    ? toggleLayout(width, fontScale)
    : toggleLayout(width, fontScale, widest, false);
  const stacked = layout === 'stacked';
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={copy(name)}
      className={stacked ? 'gap-3' : 'flex-row gap-4 pb-1 pt-3'}
    >
      {stacked ? null : (
        <Hidden className="absolute inset-x-0 top-0">
          <Svg
            width="100%"
            height={theme.space[8]}
            viewBox="0 0 100 30"
            preserveAspectRatio="none"
          >
            <Path
              d="M0 4 Q50 22 100 4"
              fill="none"
              stroke={theme.color.decor.string}
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          </Svg>
        </Hidden>
      )}
      {tabs.map(({ key, label, icon }) => (
        <TagTab
          key={key}
          actor={actor}
          label={label}
          icon={icon}
          count={counts?.[key]}
          selected={key === tab}
          icons={layout === 'icons'}
          stacked={stacked}
          onPress={() => onChange(key)}
        />
      ))}
    </View>
  );
}

/** The list under the tags, faded in on each tab change. */
export function TabFade({
  tab,
  children,
}: {
  tab: string;
  children: ReactNode;
}) {
  const reduced = useReduceMotion();
  return (
    <Animated.View
      key={tab}
      entering={reduced ? undefined : FadeIn.duration(theme.motion.state)}
    >
      {children}
    </Animated.View>
  );
}

// --- Section heads, tears, empty objects ---

/** A list's group head: the name, and a count pill with its glyph when there is one. */
export function GroupHead({
  title,
  count,
  icon,
  tone = 'held',
}: {
  title: string;
  count?: number;
  icon?: ComponentType<IconProps>;
  /** held: rust ring on the owner tint; await: dashed; sand: neutral. */
  tone?: 'held' | 'await' | 'sand';
}) {
  const pill = {
    held: 'border-focus border-action-owner bg-tint-owner',
    await: 'border-focus border-dashed border-border-add-edge bg-surface',
    sand: 'bg-sand-well',
  }[tone];
  const ink = tone === 'held' ? 'text-ink-owner' : 'text-ink-secondary';
  return (
    <View className="min-h-target flex-row items-center justify-between gap-3">
      <Text
        accessibilityRole="header"
        className="min-w-0 shrink font-jakarta-extrabold text-section-title text-ink-primary"
      >
        {title}
      </Text>
      {count !== undefined ? (
        <View
          className={`h-7 flex-row items-center gap-1 rounded-pill px-2 ${pill}`}
        >
          {icon ? (
            <DecorIcon
              icon={icon}
              size={theme.icon.small}
              color={
                tone === 'held'
                  ? theme.color.text.ownerAccent
                  : theme.color.text.secondary
              }
            />
          ) : null}
          <Text
            translate={false}
            className={`font-jakarta-bold type-metadata ${ink}`}
          >
            {String(count)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A ticket's tear: a dashed rule with a punched half-circle at each end, in the canvas colour. */
export function TicketTear({ dashed = true }: { dashed?: boolean }) {
  return (
    <Hidden>
      <View className="h-4 flex-row items-center">
        <View className="-ml-2 h-4 w-4 rounded-pill bg-canvas" />
        <View
          className={`flex-1 border-t-2 border-border-add-edge ${dashed ? 'border-dashed' : ''}`}
        />
        <View className="-mr-2 h-4 w-4 rounded-pill bg-canvas" />
      </View>
    </Hidden>
  );
}

/** An empty list: the object, bare, then what is absent and the way on. */
export function TabEmpty({
  art,
  title,
  body,
  children,
}: {
  art: ReactNode;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <View className="items-center gap-3 py-4">
      <Hidden className="w-full items-center">{art}</Hidden>
      <Text
        accessibilityRole="header"
        className="text-center font-jakarta-extrabold text-section-title text-ink-primary"
      >
        {title}
      </Text>
      <Text className="max-w-reading text-center text-ink-secondary type-body-owner">
        {body}
      </Text>
      {children ? <View className="w-full gap-2 pt-1">{children}</View> : null}
    </View>
  );
}

/** The line, up, with its pegs bare: nothing hangs on it yet. */
export function BareLine() {
  return (
    <View className="w-full">
      <Clothesline height={theme.space[16] + theme.space[6]} label="">
        {[0.14, 0.38, 0.62, 0.86].map((t) => (
          <Hung key={t} t={t}>
            <View className="h-12 w-10 rounded-control border-2 border-dashed border-border-add-edge bg-canvas" />
          </Hung>
        ))}
      </Clothesline>
    </View>
  );
}

/** An empty clipboard, optionally stamped. */
export function EmptyClipboard({ stamp }: { stamp?: ReactNode }) {
  return (
    <View className="items-center pt-3">
      <View
        className="h-28 w-24 gap-2 rounded-card border border-border bg-surface px-4 pt-8"
        style={{ boxShadow: theme.shadow.hangingTag }}
      >
        {[1, 0.75, 0.9].map((w, i) => (
          <View
            key={i}
            className="h-1 rounded-pill bg-border"
            style={{ width: `${w * 100}%` }}
          />
        ))}
      </View>
      <View className="absolute top-0 h-6 w-16 rounded-control bg-border-add-edge" />
      {stamp ? <View className="absolute -right-6 top-12">{stamp}</View> : null}
    </View>
  );
}

/** A door with its mail slot, nothing under it. `bunting`: caught up, the only flags on Alerts. */
export function MailSlot({ bunting = false }: { bunting?: boolean }) {
  return (
    <View className={`w-full items-center ${bunting ? 'pt-12' : 'pt-2'}`}>
      {bunting ? <Bunting compact /> : null}
      <View
        className="h-24 w-36 items-center justify-center rounded-card border-2 border-border bg-surface"
        style={{ boxShadow: theme.shadow.hangingTag }}
      >
        <View className="h-3 w-20 rounded-pill bg-sand-well" />
      </View>
    </View>
  );
}

/** A swept shelf plank: nothing on it yet. */
export function SweptPlank() {
  return (
    <View className="w-48 items-center gap-1 pt-6">
      <View className="flex-row gap-3">
        {[0, 1, 2].map((i) => (
          <View key={i} className="h-1 w-1 rounded-pill bg-border-add-edge" />
        ))}
      </View>
      <View
        className="h-2 w-full rounded-control"
        style={{ backgroundColor: kraft.edge }}
      />
    </View>
  );
}

/**
 * A money tag with its string hole: the amount over what it is ("expected", "still due", "earned",
 * "to advance"). `wait` is money still owed; `earned` is the store's own, in green ink.
 */
export function AmountTag({
  amount,
  label,
  tone = 'peach',
}: {
  amount: string;
  label: string;
  tone?: 'peach' | 'wait' | 'earned';
}) {
  const tag = theme.shape.priceTag;
  return (
    <View
      className={`shrink-0 items-end py-1 pl-6 pr-3 ${tone === 'wait' ? 'bg-warning-surface' : 'bg-accent-peach'}`}
      style={{
        borderTopLeftRadius: tag.radiusStart,
        borderBottomLeftRadius: tag.radiusStart,
        borderTopRightRadius: tag.radiusEnd,
        borderBottomRightRadius: tag.radiusEnd,
      }}
    >
      <Hidden
        className="absolute left-2 rounded-pill bg-surface"
        style={{
          width: tag.hole,
          height: tag.hole,
          top: '50%',
          marginTop: -tag.hole / 2,
        }}
      />
      <Text
        translate={false}
        className={`font-jakarta-extrabold type-card-title ${tone === 'earned' ? 'text-success-foreground' : 'text-ink-primary'}`}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {amount}
      </Text>
      <Text className="font-jakarta-semibold text-decor-onCoin type-metadata">
        {label}
      </Text>
    </View>
  );
}
