import { fixtureStores, FIXTURE_CENTER } from '../test-fixtures/stores';
import {
  discoveryReducer,
  distanceKm,
  initialDiscoveryState,
  nearbyStores,
} from '@/features/discovery/discovery-state';
import {
  mapConfiguration,
  unsupportedMapRuntime,
} from '@/features/discovery/map-config';

it('filters any combination of availability and name within 5 km', () => {
  expect(
    nearbyStores(fixtureStores, FIXTURE_CENTER, FIXTURE_CENTER, []),
  ).toHaveLength(3);
  expect(
    nearbyStores(fixtureStores, FIXTURE_CENTER, FIXTURE_CENTER, [
      'Unavailable',
    ]).map((store) => store.id),
  ).toEqual(['tita-rosa']);
  expect(nearbyStores(fixtureStores, [120, 15], FIXTURE_CENTER, [])).toEqual(
    [],
  );
  expect(
    nearbyStores(fixtureStores, FIXTURE_CENTER, FIXTURE_CENTER, [], 'NENA')[0]
      ?.id,
  ).toBe('aling-nena');
  const moved = nearbyStores(
    fixtureStores,
    FIXTURE_CENTER,
    [121.06, 14.61],
    [],
  );
  expect(moved.find((store) => store.id === 'aling-nena')?.coordinate).toEqual([
    121.0631, 14.6164,
  ]);
  expect(distanceKm(FIXTURE_CENTER, FIXTURE_CENTER)).toBe(0);
});

it('unwinds expanded → selected → nearby and drops a filtered selection', () => {
  const selected = discoveryReducer(initialDiscoveryState, {
    type: 'select',
    id: 'aling-nena',
  });
  const expanded = discoveryReducer(selected, { type: 'expand' });
  expect(expanded).toEqual({ mode: 'expanded', selectedId: 'aling-nena' });
  expect(discoveryReducer(expanded, { type: 'back' })).toEqual(selected);
  expect(discoveryReducer(selected, { type: 'back' })).toEqual(
    initialDiscoveryState,
  );
  expect(
    discoveryReducer(selected, { type: 'reconcile', ids: ['mang-jo'] }),
  ).toEqual(initialDiscoveryState);
  expect(
    discoveryReducer(selected, { type: 'reconcile', ids: ['aling-nena'] }),
  ).toBe(selected);
  expect(discoveryReducer(initialDiscoveryState, { type: 'expand' })).toBe(
    initialDiscoveryState,
  );
});

it('validates map configuration lazily and explains unsupported runtimes', () => {
  const original = process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
  try {
    delete process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
    expect(mapConfiguration()).toBeNull();
    process.env.EXPO_PUBLIC_MAPTILER_API_KEY = 'demo key';
    expect(mapConfiguration()?.styleUrl).toContain(
      'streets-v4/style.json?key=demo%20key',
    );
    expect(unsupportedMapRuntime('android', 'storeClient')).toMatch(
      /needs the AbotSari app/,
    );
    expect(unsupportedMapRuntime('web', 'standalone')).toMatch(
      /AbotSari app for Android/,
    );
    expect(unsupportedMapRuntime('android', 'bare')).toBeNull();
  } finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_MAPTILER_API_KEY;
    else process.env.EXPO_PUBLIC_MAPTILER_API_KEY = original;
  }
});
