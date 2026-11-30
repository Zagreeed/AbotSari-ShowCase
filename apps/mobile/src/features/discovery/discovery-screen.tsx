import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  View,
  findNodeHandle,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { useFocusEffect } from 'expo-router';
import {
  ArrowClockwise,
  Crosshair,
  MagnifyingGlass,
} from 'phosphor-react-native';
import { Text } from '@/components/ui/app-text';
import { useShopperNavFrame } from './shopper-tab-bar';
import { homeTabRef, useShopperShell } from '@/stores/shopper-shell-store';
import { theme } from '@/theme/tokens';
import { copy } from '@/i18n/copy';
import { MapAttribution } from './map-attribution';
import { MapBoundary } from './map-boundary';
import { useDiscovery } from './use-discovery';
import { useAddressSearch } from './use-address-search';
import { StoreSheet, type StoreSheetHandle } from './store-sheet';
import { AvailabilityFilters, elevation, IconButton } from './discovery-ui';
import { NearbyDock, NearbyTab, type DockStatus } from './nearby-dock';
import { SearchPage } from './search-page';

const locationMessages = {
  loading: 'Finding your location…',
  denied: 'Location permission is off. Search or browse the default area.',
  disabled: 'Location services are off. Search or browse the default area.',
  timeout: 'Location took too long. Search or try locating again.',
  unavailable: 'Location is unavailable. Search or browse the default area.',
  cancelled: 'Location paused. Tap locate to refresh.',
} as const;

export function DiscoveryScreen() {
  const discovery = useDiscovery();
  const { state, selected } = discovery;
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const [headerHeight, setHeaderHeight] = useState(104);
  const [nearbyCollapsed, setNearbyCollapsed] = useState(false);
  // The dock's slide runs on the UI thread from the tap itself; the state change (and the map's
  // re-padding it causes) follows without holding the motion up.
  const reduceMotion = useReduceMotion();
  const dockShown = useSharedValue(1);
  const slideDock = useCallback(
    (to: 0 | 1) => {
      dockShown.set(
        withTiming(to, {
          duration: reduceMotion ? 0 : theme.motion.navigation,
          easing: Easing.out(Easing.cubic),
        }),
      );
      setNearbyCollapsed(to === 0);
    },
    [dockShown, reduceMotion],
  );
  const expandNearby = useCallback(() => slideDock(1), [slideDock]);
  const collapseNearby = useCallback(() => slideDock(0), [slideDock]);
  const [dockHeight, setDockHeight] = useState<number>(
    theme.map.layout.nearbyHeight,
  );
  const sheet = useRef<StoreSheetHandle>(null);
  const [attributionHeight, setAttributionHeight] = useState<number>(
    theme.map.layout.attributionHeight,
  );
  const [searching, setSearching] = useState(false);
  const frame = useShopperNavFrame();
  const addresses = useAddressSearch(discovery.query, searching);
  const nearby = state.mode === 'nearby' || !selected;
  const expanded = state.mode === 'expanded' && !!selected;
  const largeText = fontScale >= theme.layout.largeFontScale;
  const compactLayout = largeText || height < theme.layout.compactHeight;
  const headerVisible = !expanded && (nearby || !compactLayout);
  const overlaySides = {
    left: insets.left + theme.space[4],
    right: insets.right + theme.space[4],
  };
  // The nav is drawn by the private layout above this screen; every offset below is derived from
  // where it sits and how tall it measured, and the dock from its own measured height.
  const navHeight = frame.height;
  const bottom = frame.bottom;
  const headerBottom = insets.top + theme.space[4] + headerHeight;
  const visibleMapMinimum = Math.max(
    theme.map.layout.visibleMapMinimum,
    attributionHeight + theme.map.layout.pinSelectedHeight + theme.space[4],
  );
  const expandedHeight = Math.max(180, height - insets.top - visibleMapMinimum);
  const previewHeight = Math.min(
    expandedHeight,
    theme.map.layout.selectedHeight * Math.max(1, fontScale) + insets.bottom,
  );
  const sheetHeight = expanded ? expandedHeight : previewHeight;
  const tabHeight =
    theme.target.prominent + theme.space[8] + navHeight / 2 + bottom;
  const overlayTop = nearby
    ? height - (nearbyCollapsed ? tabHeight : dockHeight)
    : height - sheetHeight;
  const padding = useMemo(
    () => ({
      top: headerVisible
        ? Math.min(headerBottom, overlayTop - theme.target.minimum)
        : insets.top,
      bottom: height - overlayTop + attributionHeight + theme.space[2],
      left: insets.left + theme.space[6],
      right: insets.right + theme.space[6],
    }),
    [
      headerVisible,
      insets.top,
      insets.left,
      insets.right,
      headerBottom,
      height,
      overlayTop,
      attributionHeight,
    ],
  );
  const dismiss = () => {
    discovery.dispatch({ type: 'dismiss' });
  };
  const wasNearby = useRef(nearby);
  useEffect(() => {
    const shouldFocus = nearby && !wasNearby.current;
    wasNearby.current = nearby;
    if (!shouldFocus) return;
    const timer = setTimeout(() => {
      const node = findNodeHandle(homeTabRef.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }, theme.motion.sheet);
    return () => clearTimeout(timer);
  }, [nearby]);
  // The bar steps aside while a store sheet or the search page owns the screen.
  const setHomeNavHidden = useShopperShell((shell) => shell.setHomeNavHidden);
  // Set on focus, not mount: another Home can stay mounted under the stack and must not leave the
  // one shared flag stale for the Home on screen.
  useFocusEffect(
    useCallback(() => {
      setHomeNavHidden(!nearby || searching);
      return () => setHomeNavHidden(false);
    }, [nearby, searching, setHomeNavHidden]),
  );
  // Home pressed while Home is already showing: back to the default area, nearby list open.
  const { returnToDefault } = discovery;
  useEffect(
    () =>
      useShopperShell.subscribe((shell, previous) => {
        if (shell.homeReselects === previous.homeReselects) return;
        returnToDefault();
        expandNearby();
      }),
    [returnToDefault, expandNearby],
  );
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (searching) {
          Keyboard.dismiss();
          setSearching(false);
          return true;
        }
        if (state.mode !== 'nearby') {
          sheet.current?.back();
          return true;
        }
        return false;
      });
      return () => back.remove();
    }, [searching, state.mode]),
  );
  const closeSearch = () => {
    Keyboard.dismiss();
    setSearching(false);
  };
  const select = (id: string) => {
    closeSearch();
    discovery.select(id);
  };
  const returnLabel = discovery.location
    ? copy('Return to my location')
    : copy('Return to default area');
  const available = discovery.stores.filter(
    (store) => store.availability === 'Available',
  ).length;
  const more = !!discovery.hasMore;
  const status: DockStatus = discovery.loading
    ? { kind: 'loading' }
    : discovery.offline && !discovery.stores.length
      ? { kind: 'offline-empty' }
      : discovery.error
        ? { kind: 'error' }
        : discovery.stores.length
          ? { kind: 'list' }
          : { kind: 'empty' };
  const subline =
    discovery.offline && discovery.stores.length
      ? {
          tone: 'info' as const,
          icon: 'wifi' as const,
          text: discovery.updatedAt
            ? copy('Offline. Last updated {{time}}', {
                time: new Intl.DateTimeFormat('en-PH', {
                  timeZone: 'Asia/Manila',
                  hour: 'numeric',
                  minute: '2-digit',
                }).format(new Date(discovery.updatedAt)),
              })
            : copy('Offline'),
        }
      : discovery.locationStatus !== 'ready'
        ? {
            tone: 'warn' as const,
            text: copy(locationMessages[discovery.locationStatus]),
          }
        : status.kind === 'loading'
          ? { tone: 'info' as const, text: copy('Finding stores near you') }
          : null;
  const header = (
    <View
      className="gap-2"
      onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
    >
      <Pressable
        accessibilityRole="search"
        accessibilityLabel={copy('Search stores or pickup areas')}
        onPress={() => {
          setSearching(true);
          discovery.dispatch({ type: 'dismiss' });
        }}
        testID="open-search"
        className="min-h-target flex-row items-center gap-2 rounded-pill bg-surface py-1 pl-2 pr-4 active:opacity-90"
        style={elevation(theme.map.shadow.header)}
      >
        <Image
          source={require('../../../assets/abotsari-logo-mobile.png')}
          style={{ width: theme.space[8], height: theme.space[8] }}
          resizeMode="contain"
          accessible={false}
        />
        <Text
          translate={false}
          className={`min-w-0 flex-1 type-body-shopper ${discovery.query ? 'text-ink-primary' : 'text-ink-secondary'}`}
        >
          {discovery.query || copy('Find stores or pickup areas')}
        </Text>
        <MagnifyingGlass
          size={theme.icon.medium}
          color={theme.map.color.teal}
        />
      </Pressable>
      {nearby && (
        <AvailabilityFilters
          filters={discovery.filters}
          onToggle={discovery.toggleFilter}
        />
      )}
    </View>
  );
  return (
    <View className="flex-1 bg-map-ground" testID="home-shopper">
      <View style={{ position: 'absolute', inset: 0 }}>
        {discovery.ready && (
          <MapBoundary
            center={discovery.center}
            cameraRevision={discovery.cameraRevision}
            stores={discovery.stores}
            selectedId={state.selectedId}
            location={discovery.location}
            padding={padding}
            onSelect={select}
            onSettle={discovery.setArea}
          />
        )}
      </View>
      {headerVisible && (
        <View
          className="absolute inset-x-4"
          style={{
            ...overlaySides,
            top: insets.top + theme.space[4],
          }}
          accessibilityElementsHidden={!nearby}
          importantForAccessibility={nearby ? 'auto' : 'no-hide-descendants'}
        >
          {header}
        </View>
      )}
      {nearby && (
        <View
          className="absolute"
          style={{
            right: overlaySides.right,
            bottom: height - overlayTop + attributionHeight + theme.space[2],
          }}
        >
          {/* New stores and changed details are only fetched on a pan or a return to the app,
              so the shopper can ask for them. The icon dims while the read is in flight. */}
          <View
            style={{ opacity: discovery.refreshing ? 0.5 : 1 }}
            className="mb-2"
          >
            <IconButton
              icon={ArrowClockwise}
              label="Refresh stores"
              disabled={discovery.refreshing}
              accessibilityState={{ busy: discovery.refreshing }}
              onPress={() => void discovery.refresh()}
            />
          </View>
          <IconButton
            icon={Crosshair}
            label="Locate me"
            accessibilityState={{
              busy: discovery.locationStatus === 'loading',
            }}
            onPress={() => void discovery.locate(true)}
          />
        </View>
      )}
      <View
        className="absolute"
        pointerEvents="box-none"
        style={{ ...overlaySides, bottom: height - overlayTop }}
        onLayout={(event) =>
          setAttributionHeight(event.nativeEvent.layout.height)
        }
      >
        <MapAttribution />
      </View>
      {nearby && (
        <>
          <NearbyTab
            stores={discovery.stores}
            available={available}
            more={more}
            side={overlaySides}
            bottom={bottom}
            navHeight={navHeight}
            open={!nearbyCollapsed}
            shown={dockShown}
            onExpand={expandNearby}
          />
          <NearbyDock
            status={status}
            stores={discovery.stores}
            available={available}
            more={more}
            subline={subline}
            hasMore={more}
            loadingMore={discovery.loadingMore}
            filtersOn={discovery.filters.length > 0}
            returnLabel={returnLabel}
            bottomPad={bottom + navHeight + theme.space[2]}
            open={!nearbyCollapsed}
            shown={dockShown}
            onCollapse={collapseNearby}
            onSelect={select}
            onLoadMore={() => void discovery.loadMore()}
            onRefresh={() => void discovery.refresh()}
            onReset={discovery.resetFilters}
            onReturn={discovery.returnToDefault}
            onLayout={setDockHeight}
          />
        </>
      )}
      {selected && !nearby && (
        <StoreSheet
          key={selected.id}
          ref={sheet}
          store={selected}
          expanded={expanded}
          previewHeight={previewHeight}
          expandedHeight={expandedHeight}
          bottomInset={insets.bottom}
          fromLocation={!!discovery.location}
          detailsUnavailable={!!discovery.detailError}
          onRetryDetails={() => void discovery.refresh()}
          onExpand={() => discovery.dispatch({ type: 'expand' })}
          onBack={() => discovery.dispatch({ type: 'back' })}
          onDismiss={dismiss}
          onMap={() => {
            dismiss();
            discovery.move(selected.coordinate);
          }}
        />
      )}
      {searching && (
        <SearchPage
          query={discovery.query}
          onQuery={discovery.setQuery}
          onClose={closeSearch}
          onClear={() => discovery.setQuery('')}
          filters={discovery.filters}
          onToggle={discovery.toggleFilter}
          stores={discovery.stores}
          nearby={discovery.stores.length}
          more={more}
          places={addresses.results}
          placesLoading={addresses.loading}
          placesError={addresses.error}
          onRetryPlaces={addresses.retry}
          onSelect={select}
          onPlace={(place) => {
            discovery.chooseAddress(place);
            closeSearch();
          }}
          onShowAll={() => {
            closeSearch();
            expandNearby();
          }}
          onReturn={() => {
            discovery.returnToDefault();
            closeSearch();
          }}
          returnLabel={returnLabel}
          onResetAll={() => {
            discovery.resetFilters();
            discovery.setQuery('');
          }}
        />
      )}
    </View>
  );
}
