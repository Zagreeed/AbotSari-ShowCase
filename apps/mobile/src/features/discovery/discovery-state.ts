import type {
  Availability,
  Coordinate,
  DiscoveryState,
  StorePreview,
} from './types';

export const initialDiscoveryState: DiscoveryState = {
  mode: 'nearby',
  selectedId: null,
};
export type DiscoveryAction =
  | { type: 'select'; id: string }
  | { type: 'expand' | 'back' | 'dismiss' }
  | { type: 'reconcile'; ids: readonly string[] };

export function discoveryReducer(
  state: DiscoveryState,
  action: DiscoveryAction,
): DiscoveryState {
  switch (action.type) {
    case 'select':
      return { mode: 'selected', selectedId: action.id };
    case 'expand':
      return state.selectedId ? { ...state, mode: 'expanded' } : state;
    case 'back':
      return state.mode === 'expanded'
        ? { ...state, mode: 'selected' }
        : initialDiscoveryState;
    case 'dismiss':
      return initialDiscoveryState;
    case 'reconcile':
      return state.selectedId && !action.ids.includes(state.selectedId)
        ? initialDiscoveryState
        : state;
  }
}

export function distanceKm(a: Coordinate, b: Coordinate): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) *
      Math.cos(b[1] * rad) *
      Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Search radius for the nearby list; the empty-state copy quotes this. */
export const NEARBY_RADIUS_KM = 5;

export function nearbyStores(
  stores: readonly StorePreview[],
  area: Coordinate,
  origin: Coordinate,
  filters: readonly Availability[],
  query = '',
) {
  return stores
    .filter(
      (store) =>
        distanceKm(area, store.coordinate) <= NEARBY_RADIUS_KM &&
        (!filters.length || filters.includes(store.availability)) &&
        store.name
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
    )
    .map((store) => ({
      ...store,
      distanceKm: distanceKm(origin, store.coordinate),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function validCoordinate(value: unknown): value is Coordinate {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(Number.isFinite) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 90
  );
}
