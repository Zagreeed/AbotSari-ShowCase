import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useLiveStores, storePreview } from './live-stores';
import { onlineManager, useQuery } from '@tanstack/react-query';
import { bookingApi } from '@/features/booking/booking-api';
import {
  discoveryReducer,
  distanceKm,
  initialDiscoveryState,
  nearbyStores,
} from './discovery-state';
import {
  foregroundLocation,
  lastKnownLocation,
  type LocationResult,
} from './location';
import type { AddressResult, Availability, Coordinate } from './types';

/** Only for a shopper whose location is off or unavailable. */
export const DEFAULT_CENTER: Coordinate = [121.062, 14.616];
/**
 * A settle closer than this to the searched area keeps it: the 5 km results already cover the
 * view, and re-searching on every pan flooded `/stores` and dropped the pins between pages.
 */
const RESEARCH_DISTANCE_KM = 1;
/** The longest the map waits for a first location before showing the default area. */
const LOCATION_WAIT_MS = 4000;
// About 100 m. Keeps the query key stable for the same place.
const rounded = ([lng, lat]: Coordinate): Coordinate => [
  Math.round(lng * 1000) / 1000,
  Math.round(lat * 1000) / 1000,
];

export function useDiscovery() {
  // onlineManager is already the app's single source of connectivity truth.
  const [online, setOnline] = useState(() => onlineManager.isOnline());
  useEffect(() => onlineManager.subscribe(setOnline), []);
  const [state, dispatch] = useReducer(discoveryReducer, initialDiscoveryState);
  const [filters, setFilters] = useState<Availability[]>([]);
  const [query, setQuery] = useState('');
  const [area, updateArea] = useState<Coordinate>(DEFAULT_CENTER);
  const hasNavigated = useRef(false);
  const setArea = useCallback((coordinate: Coordinate) => {
    hasNavigated.current = true;
    updateArea((current) =>
      distanceKm(current, coordinate) < RESEARCH_DISTANCE_KM
        ? current
        : rounded(coordinate),
    );
  }, []);
  // Neither the map nor the store search starts before the first location answer, so a located
  // shopper never loads the default area's tiles and stores first.
  const [ready, setReady] = useState(false);
  const [center, setCenter] = useState<Coordinate>(DEFAULT_CENTER);
  const [cameraRevision, setCameraRevision] = useState(0);
  const [location, setLocation] = useState<Coordinate | null>(null);
  const [locationStatus, setLocationStatus] = useState<
    LocationResult['status'] | 'loading'
  >('loading');
  const locationRequest = useRef<AbortController | null>(null);
  const move = useCallback((coordinate: Coordinate) => {
    hasNavigated.current = true;
    setCenter(coordinate);
    setCameraRevision((value) => value + 1);
  }, []);
  const locate = useCallback(
    async (recenter: boolean | 'initial' = false) => {
      locationRequest.current?.abort();
      const controller = new AbortController();
      locationRequest.current = controller;
      const result = await foregroundLocation(controller.signal);
      if (controller.signal.aborted) return;
      setLocationStatus(result.status);
      if (result.status === 'ready') {
        setLocation(result.coordinate);
        if (recenter && (recenter !== 'initial' || !hasNavigated.current)) {
          setArea(result.coordinate);
          if (recenter !== 'initial') setQuery('');
          dispatch({ type: 'dismiss' });
          move(result.coordinate);
        }
      } else setLocation(null);
    },
    [move, setArea],
  );
  useEffect(() => {
    let mounted = true;
    const show = () => mounted && setReady(true);
    const wait = setTimeout(show, LOCATION_WAIT_MS);
    // Last known answers at once when location is already allowed; the fresh fix refines it.
    void lastKnownLocation().then((known) => {
      if (!mounted || !known || hasNavigated.current) return;
      updateArea(rounded(known));
      setCenter(known);
      show();
    });
    // Entry starts a native permission workflow; all state updates follow its async result.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void locate('initial').finally(show);
    // No AppState handling here: on Android the permission prompt itself pauses the app (reported
    // as "background"), so cancelling on background cancelled the very request that raised the
    // prompt — and retrying on return raised it again, forever. The request is bounded by its own
    // timeout, and unmount still cancels it.
    return () => {
      mounted = false;
      clearTimeout(wait);
      locationRequest.current?.abort();
    };
  }, [locate]);
  const liveStores = useLiveStores(area, query, ready);
  const stores = useMemo(
    () =>
      nearbyStores(
        liveStores.data?.pages.flatMap((page) => page.data.map(storePreview)) ??
          [],
        area,
        location ?? area,
        filters,
      ),
    [area, location, filters, liveStores.data],
  );
  useEffect(() => {
    dispatch({ type: 'reconcile', ids: stores.map((store) => store.id) });
  }, [stores]);
  const selectedPreview = stores.find((store) => store.id === state.selectedId);
  const detail = useQuery({
    queryKey: ['store-detail', state.selectedId],
    queryFn: () => bookingApi.store(Number(state.selectedId)),
    enabled: !!state.selectedId,
  });
  const selected =
    detail.data && selectedPreview
      ? { ...storePreview(detail.data), distanceKm: selectedPreview.distanceKm }
      : selectedPreview;
  const select = useCallback(
    (id: string) => {
      const store = stores.find((store) => store.id === id);
      if (store) {
        dispatch({ type: 'select', id });
        move(store.coordinate);
      }
    },
    [stores, move],
  );
  const chooseAddress = (address: AddressResult) => {
    setQuery('');
    setArea(address.coordinate);
    dispatch({ type: 'dismiss' });
    move(address.coordinate);
  };
  // Back to where the shopper is, or the default area when location is off.
  const returnToDefault = () => {
    const target = location ?? DEFAULT_CENTER;
    setQuery('');
    setFilters([]);
    setArea(target);
    dispatch({ type: 'dismiss' });
    move(target);
  };
  return {
    ready,
    state,
    dispatch,
    filters,
    query,
    setQuery,
    center,
    cameraRevision,
    location,
    locationStatus,
    locate: (recenter = false) => {
      setLocationStatus('loading');
      return locate(recenter);
    },
    stores,
    // Placeholder data keeps the last pins while a new area loads, so only a first load is pending.
    loading: !ready || liveStores.isPending,
    // A store-detail failure belongs on the store sheet, not in the nearby list.
    error: liveStores.error,
    detailError: detail.error,
    offline: !online,
    // Availability is the field most likely to be stale, so cached results say when they landed.
    updatedAt: liveStores.dataUpdatedAt,
    hasMore: liveStores.hasNextPage,
    loadingMore: liveStores.isFetchingNextPage,
    loadMore: () => liveStores.fetchNextPage(),
    // The open store's details refresh with the list, so a changed listing shows in both.
    refresh: () =>
      Promise.all([
        liveStores.refetch(),
        state.selectedId ? detail.refetch() : null,
      ]),
    refreshing: liveStores.isRefetching && !liveStores.isFetchingNextPage,
    selected,
    select,
    chooseAddress,
    returnToDefault,
    move,
    setArea,
    resetFilters: () => setFilters([]),
    toggleFilter: (filter: Availability) =>
      setFilters((current) =>
        current.includes(filter)
          ? current.filter((value) => value !== filter)
          : [...current, filter],
      ),
  };
}
