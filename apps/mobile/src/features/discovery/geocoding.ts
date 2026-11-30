import { mapConfiguration } from './map-config';
import { validCoordinate } from './discovery-state';
import type { AddressResult, Coordinate } from './types';

export async function geocode(
  query: string | Coordinate,
  signal: AbortSignal,
): Promise<AddressResult[]> {
  const config = mapConfiguration();
  if (!config)
    throw new Error('Search isn’t available right now. Try again later.');
  const term = typeof query === 'string' ? query : query.join(',');
  const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(term)}.json?key=${encodeURIComponent(config.key)}&language=en&limit=5${typeof query === 'string' ? '&country=ph&proximity=121.062,14.616' : ''}`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Address search is unavailable.');
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('features' in data) ||
    !Array.isArray(data.features)
  )
    return [];
  return data.features.flatMap((feature: unknown) => {
    if (!feature || typeof feature !== 'object') return [];
    const f = feature as Record<string, unknown>;
    if (!validCoordinate(f.center) || typeof f.place_name !== 'string')
      return [];
    return [
      {
        id: String(f.id ?? f.place_name),
        label: f.place_name,
        coordinate: f.center,
      },
    ];
  });
}
