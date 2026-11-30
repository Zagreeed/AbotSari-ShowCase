import { useEffect, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  ArrowClockwise,
  CaretDown,
  CaretUp,
  Info,
  MagnifyingGlass,
  WarningCircle,
  WifiSlash,
} from 'phosphor-react-native';
import { AppButton } from '@/components/ui/app-button';
import { Text } from '@/components/ui/app-text';
import { copy } from '@/i18n/copy';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { theme } from '@/theme/tokens';
import { NEARBY_RADIUS_KM } from './discovery-state';
import { elevation } from './discovery-ui';
import { Medallion, NearbyStoreCard } from './nearby-store-card';
import { Awning } from '@/components/ui/valance';
import type { NearbyStore } from './types';

/** The striped awning that tops the dock: teal and peach, with a scalloped edge. Decorative. */
function AwningEdge({ mini }: { mini: boolean }) {
  const fill = mini ? 'bg-map-teal' : 'bg-action-shopper';
  const fills = [fill, 'bg-accent-peach'];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="overflow-hidden rounded-t-sheet"
    >
      <Awning classes={fills} size={theme.space[4]} height={theme.space[5]} />
    </View>
  );
}

function StallSkeleton() {
  return (
    <View
      accessible
      accessibilityState={{ busy: true }}
      accessibilityLabel={copy('Finding stores near you')}
      className="flex-row gap-3 px-4 pb-4 pt-2"
    >
      {[0, 1].map((i) => (
        <View
          key={i}
          className="gap-2 overflow-hidden rounded-panel bg-surface px-4 pb-4 pt-6"
          style={{ width: theme.layout.stallWidth }}
        >
          <View className="h-4 w-4/5 rounded-control bg-disabled-surface" />
          <View className="h-3 w-1/2 rounded-control bg-disabled-surface" />
          <View className="mt-2 h-6 w-2/3 rounded-control bg-disabled-surface" />
        </View>
      ))}
    </View>
  );
}

function Message({
  icon,
  title,
  body,
  danger = false,
  children,
}: {
  icon: ReactNode;
  title: string;
  body?: string;
  danger?: boolean;
  children?: ReactNode;
}) {
  return (
    <View className="gap-3 px-4 pb-4 pt-1">
      <View
        accessibilityLiveRegion="polite"
        className={`flex-row items-start gap-3 ${danger ? 'rounded-panel bg-danger-surface p-3' : ''}`}
      >
        {icon}
        <View className="min-w-0 flex-1 gap-1">
          <Text
            className={`type-label ${danger ? 'text-danger-foreground' : 'text-ink-primary'}`}
          >
            {title}
          </Text>
          {body ? (
            <Text className="text-ink-secondary type-caption">{body}</Text>
          ) : null}
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2">{children}</View>
    </View>
  );
}

export type DockStatus =
  | { kind: 'loading' }
  | { kind: 'offline-empty' }
  | { kind: 'error' }
  | { kind: 'empty' }
  | { kind: 'list' };

/**
 * Nearby pickup stores: one sheet docked to the nav, its striped awning the top edge. Stores are
 * stalls in a sideways row. Exactly one body renders: a spinner beside "no stores" would claim a
 * result that is not in yet, and "no stores nearby" is a different claim from "offline".
 */
export function NearbyDock({
  status,
  stores,
  available,
  more,
  subline,
  hasMore,
  loadingMore,
  filtersOn,
  returnLabel,
  bottomPad,
  open,
  shown,
  onCollapse,
  onSelect,
  onLoadMore,
  onRefresh,
  onReset,
  onReturn,
  onLayout,
}: {
  status: DockStatus;
  stores: NearbyStore[];
  available: number;
  more: boolean;
  /** Replaces the count line: location off, offline freshness, loading. */
  subline: { tone: 'info' | 'warn'; text: string; icon?: 'wifi' } | null;
  hasMore: boolean;
  loadingMore: boolean;
  filtersOn: boolean;
  returnLabel: string;
  bottomPad: number;
  /** Whether the dock is up. Collapsed, it stays mounted below the screen's edge. */
  open: boolean;
  /** 0 collapsed to 1 open, owned by the screen so a tap starts the slide before React renders. */
  shown: SharedValue<number>;
  onCollapse: () => void;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
  onRefresh: () => void;
  onReset: () => void;
  onReturn: () => void;
  onLayout: (height: number) => void;
}) {
  const count = `${stores.length}${more ? '+' : ''}`;
  const reduced = useReduceMotion();
  // The dock never unmounts while the map shows nearby stores: collapsing slides it below the
  // screen's edge and opening slides it back, so opening has nothing to build. Mounting every stall
  // on the tap was the second-long lag. Transform only: its measured height, which places the map's
  // FABs, never changes.
  const drag = useSharedValue(0);
  const height = useSharedValue(theme.map.layout.nearbyHeight);
  const settle = {
    duration: reduced ? 0 : theme.motion.navigation,
    easing: Easing.out(Easing.cubic),
  };
  // First shown (back from a store, or the screen opening), it rises in once.
  useEffect(() => {
    if (!open || reduced) return;
    shown.set(0);
    shown.set(withTiming(1, settle));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount.
  }, []);
  const moveStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - shown.value) * height.value + drag.value }],
  }));
  // Swipe down to collapse. A sideways drag fails it, so the stalls still scroll; a short or slow
  // drag springs back.
  const pan = Gesture.Pan()
    .withTestId('nearby-dock-pan')
    .activeOffsetY(theme.space[2])
    .failOffsetX([-theme.space[2], theme.space[2]])
    .onUpdate((event) => {
      drag.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      const projected = event.translationY + event.velocityY * 0.18;
      // A third of the dock, but never less than a deliberate 48pt flick nor more than 96pt.
      const limit = Math.max(
        theme.space[12],
        Math.min(theme.space[16] + theme.space[8], height.value * 0.3),
      );
      if (projected > limit) {
        // Hand the drag over to `shown` where it is, so the slide carries on without a jump.
        shown.set(Math.max(0, 1 - drag.value / height.value));
        drag.value = 0;
        runOnJS(onCollapse)();
      } else drag.value = withTiming(0, settle);
    });
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        testID="nearby-dock"
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        className="absolute inset-x-0 bottom-0 rounded-t-sheet bg-canvas"
        style={[
          { paddingBottom: bottomPad, ...elevation(theme.map.shadow.sheet) },
          moveStyle,
        ]}
        onLayout={(event) => {
          height.value = event.nativeEvent.layout.height;
          onLayout(event.nativeEvent.layout.height);
        }}
      >
        <AwningEdge mini={false} />
        {/* The grip says the dock can be dragged down. The caret button does the same for anyone
          who cannot drag. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          className="absolute h-1 w-10 self-center rounded-pill bg-canvas"
          style={{ top: theme.space[2] }}
        />
        <View className="flex-row items-center gap-2 pb-2 pl-4 pr-2 pt-2">
          <View className="min-w-0 flex-1 gap-1">
            <Text
              accessibilityRole="header"
              className="text-ink-primary type-section-title"
            >
              Nearby pickup stores
            </Text>
            {subline ? (
              <View
                accessibilityLiveRegion="polite"
                className="flex-row items-start gap-1"
              >
                {subline.icon === 'wifi' ? (
                  <WifiSlash
                    size={theme.icon.small}
                    color={theme.color.text.secondary}
                  />
                ) : subline.tone === 'warn' ? (
                  <Info
                    size={theme.icon.small}
                    color={theme.booking.color.scheduled}
                  />
                ) : null}
                <Text
                  className={`min-w-0 flex-1 type-caption ${subline.tone === 'warn' ? 'text-ink-primary' : 'text-ink-secondary'}`}
                >
                  {subline.text}
                </Text>
              </View>
            ) : status.kind === 'list' || status.kind === 'empty' ? (
              <Text className="text-ink-secondary type-caption">
                {copy('{{count}} within {{radius}} km', {
                  count,
                  radius: NEARBY_RADIUS_KM,
                })}
                {status.kind === 'list' ? (
                  <Text className="text-ink-primary type-label">
                    {`  ·  ${copy('{{count}} available', { count: available })}`}
                  </Text>
                ) : null}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy('Collapse nearby pickup stores')}
            accessibilityState={{ expanded: true }}
            onPress={onCollapse}
            testID="collapse-nearby"
            className="h-target w-target items-center justify-center rounded-pill active:bg-pressed-row"
          >
            <CaretDown
              size={theme.icon.standard}
              color={theme.color.text.primary}
            />
          </Pressable>
        </View>
        {status.kind === 'loading' ? (
          <StallSkeleton />
        ) : status.kind === 'offline-empty' ? (
          <Message
            icon={
              <WifiSlash
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
            }
            title={copy('You are offline.')}
            body={copy('Nearby stores will load again once you reconnect.')}
          >
            <AppButton
              label={returnLabel}
              variant="secondary"
              size="compact"
              onPress={onReturn}
            />
          </Message>
        ) : status.kind === 'error' ? (
          <Message
            danger
            icon={
              <WarningCircle
                size={theme.icon.medium}
                color={theme.color.status.danger.foreground}
              />
            }
            title={copy('Could not load nearby stores.')}
            body={copy(
              'Check your connection, then refresh. The map still works.',
            )}
          >
            <AppButton
              label="Refresh nearby stores"
              size="compact"
              icon={ArrowClockwise}
              onPress={onRefresh}
            />
          </Message>
        ) : status.kind === 'empty' ? (
          <Message
            icon={
              <MagnifyingGlass
                size={theme.icon.medium}
                color={theme.color.text.secondary}
              />
            }
            title={copy('No stores match within {{radius}} km.', {
              radius: NEARBY_RADIUS_KM,
            })}
            body={
              filtersOn
                ? copy(
                    'Availability filters are on. Clearing them may bring stores back.',
                  )
                : undefined
            }
          >
            {filtersOn ? (
              <AppButton
                label="Reset filters"
                variant="secondary"
                size="compact"
                onPress={onReset}
              />
            ) : null}
            <AppButton label={returnLabel} size="compact" onPress={onReturn} />
          </Message>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="items-stretch gap-3 px-4 pb-4 pt-2"
            keyboardShouldPersistTaps="handled"
          >
            {stores.map((store) => (
              <NearbyStoreCard
                key={store.id}
                store={store}
                onPress={() => onSelect(store.id)}
              />
            ))}
            {hasMore ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: loadingMore }}
                disabled={loadingMore}
                onPress={onLoadMore}
                testID="load-more-stores"
                className="items-center justify-center gap-2 rounded-panel border-2 border-dashed border-border-add-edge px-3 active:opacity-70"
                style={{ width: theme.space[16] * 2 - theme.space[2] }}
              >
                <ArrowClockwise
                  size={theme.icon.standard}
                  color={theme.map.color.teal}
                />
                <Text className="text-center text-map-teal type-label">
                  {loadingMore ? copy('Loading…') : copy('Load more stores')}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Collapsed: an awning tab standing on the nav, as if the nav were the counter under it. Its cream
 * runs on behind the nav to the screen's edge. The whole bar opens the dock again.
 */
export function NearbyTab({
  stores,
  available,
  more,
  side,
  bottom,
  navHeight,
  open,
  shown,
  onExpand,
}: {
  stores: NearbyStore[];
  available: number;
  more: boolean;
  /** The nav's side insets: the tab runs edge to edge, its content stays in line with the nav. */
  side: { left: number; right: number };
  bottom: number;
  navHeight: number;
  /** The dock is up, so the tab under it steps aside. */
  open: boolean;
  shown: SharedValue<number>;
  onExpand: () => void;
}) {
  const count = `${stores.length}${more ? '+' : ''}`;
  const label =
    count === '1'
      ? copy('1 store nearby')
      : copy('{{count}} stores nearby', { count });
  const sub = copy('{{count}} available now', { count: available });
  const fade = useAnimatedStyle(() => ({ opacity: 1 - shown.value }));
  return (
    <Animated.View
      pointerEvents={open ? 'none' : 'auto'}
      accessibilityElementsHidden={open}
      importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      className="absolute inset-x-0 rounded-t-sheet bg-canvas"
      style={[
        {
          // Down to the screen's edge, so no map shows beside or under the floating nav.
          bottom: 0,
          paddingBottom: bottom + navHeight,
          ...elevation(theme.map.shadow.sheet),
        },
        fade,
      ]}
    >
      <AwningEdge mini />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy(
          'Show nearby pickup stores, {{label}}, {{sub}}',
          {
            label,
            sub,
          },
        )}
        accessibilityState={{ expanded: false }}
        onPress={onExpand}
        testID="expand-nearby"
        className="min-h-prominent flex-row items-center gap-3 pb-2 pt-1 active:opacity-80"
        style={{
          paddingLeft: side.left + theme.space[4],
          paddingRight: side.right + theme.space[4],
        }}
      >
        <View className="flex-row">
          {stores.slice(0, 3).map((store, i) => (
            <View
              key={store.id}
              style={{ marginLeft: i ? -theme.space[2] : 0 }}
            >
              <Medallion store={store} size={theme.space[8]} />
            </View>
          ))}
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-ink-primary type-card-title">{label}</Text>
          <Text className="text-success-foreground type-label">{sub}</Text>
        </View>
        <View className="h-10 w-10 items-center justify-center rounded-pill bg-map-teal">
          <CaretUp size={theme.icon.medium} color={theme.map.color.mint} />
        </View>
      </Pressable>
    </Animated.View>
  );
}
