import { queryOptions } from '@tanstack/react-query';
import { geoPath, geoTransform } from 'd3-geo';
import type { FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

/**
 * One shared projection for every level (TECH-STACK Map): equirectangular with x scaled by the
 * cosine of the Philippines' middle latitude, so every drill level shares one coordinate space and
 * the camera can move between them by tweening the viewBox.
 */
export const X_SCALE = 0.978;
const projection = geoTransform({
  point(x, y) {
    this.stream.point(x * X_SCALE, -y);
  },
});
export const path = geoPath(projection);

/** A longitude and latitude in map units. */
export const project = (
  longitude: number,
  latitude: number,
): [number, number] => [longitude * X_SCALE, -latitude];

export type Box = [x: number, y: number, width: number, height: number];
export type Area = {
  code: string;
  name: string;
  d: string;
  centroid: [number, number];
  bounds: Box;
};

/**
 * Which boundary file holds a place's children: the regions, a region's provinces, a province's
 * cities and towns, or a city's barangays (built by scripts/geo/build-geo.mjs, served from public/geo).
 */
export type GeoFile =
  | { dir: 'country' }
  | {
      dir: 'regions' | 'provdists' | 'municities' | 'municities-med';
      code: string;
    };

const fileUrl = (file: GeoFile) =>
  file.dir === 'country'
    ? '/geo/regions.topo.json'
    : `/geo/${file.dir}/${file.code}.topo.json`;

/** A boundary file, decoded to drawable areas. Static, so it is fetched once per session. */
export const shapesQuery = (file: GeoFile) =>
  queryOptions({
    queryKey: ['geo', file.dir, file.dir === 'country' ? '' : file.code],
    queryFn: async () => {
      const response = await fetch(fileUrl(file));
      if (!response.ok) throw new Error('The map file did not load.');
      return decode((await response.json()) as Topology);
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

/**
 * A barangay's street map (scripts/geo/build-streets.mjs, OpenStreetMap, ODbL). Paths are in integer
 * 1e-6 map units from `origin`, so they stay exact at street level (SVG numbers are float32).
 */
export type Streets = {
  credit: string;
  built: string;
  origin: [number, number];
  roads: Record<'major' | 'mid' | 'minor' | 'lane', string>;
  names: { name: string; cls: 'major' | 'mid'; d: string }[];
  water: string;
  sea: string;
  land: string;
  coast: string;
  marks: { x: number; y: number; name: string; kind: string }[];
};
export const STREET_UNIT = 1e-6;

/** Only barangays with stores have a street file; any other barangay gets null and draws its outline alone. */
export const streetsQuery = (code: string) =>
  queryOptions({
    queryKey: ['geo', 'streets', code],
    queryFn: async (): Promise<Streets | null> => {
      const response = await fetch(`/geo/streets/${code}.json`);
      // A missing file is a 404, or the SPA fallback's index.html (Vite and most static hosts).
      if (
        response.status === 404 ||
        (response.ok && !response.headers.get('content-type')?.includes('json'))
      )
        return null;
      if (!response.ok) throw new Error('The street map did not load.');
      return (await response.json()) as Streets;
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

export function decode(topology: Topology): Area[] {
  const object = Object.values(topology.objects)[0] as GeometryCollection<{
    code: string;
    name: string;
  }>;
  const collection = feature(topology, object) as FeatureCollection<
    Geometry,
    { code: string; name: string }
  >;
  return collection.features.map((f) => {
    const [[x0, y0], [x1, y1]] = path.bounds(f);
    return {
      code: String(f.properties.code),
      name: f.properties.name,
      d: path(f) ?? '',
      centroid: path.centroid(f) as [number, number],
      bounds: [x0, y0, x1 - x0, y1 - y0],
    };
  });
}

/** The box around every given box, padded by `pad` of its larger side. */
export function fit(boxes: Box[], pad = 0.04): Box {
  if (!boxes.length) return [0, 0, 1, 1];
  const x0 = Math.min(...boxes.map((b) => b[0]));
  const y0 = Math.min(...boxes.map((b) => b[1]));
  const x1 = Math.max(...boxes.map((b) => b[0] + b[2]));
  const y1 = Math.max(...boxes.map((b) => b[1] + b[3]));
  const p = Math.max(x1 - x0, y1 - y0) * pad;
  return [x0 - p, y0 - p, x1 - x0 + p * 2, y1 - y0 + p * 2];
}

/**
 * The camera between two framings at t (0 to 1). Each axis zooms geometrically about the point both
 * framings share, so a 10x drill moves at an even pace and the picked area stays put on screen.
 * Boxes of about the same size simply pan.
 */
export function flyBox(from: Box, to: Box, t: number): Box {
  const axis = (x0: number, w0: number, x1: number, w1: number) => {
    const r = w1 / w0;
    if (Math.abs(r - 1) < 0.01)
      return [x0 + (x1 - x0) * t, w0 + (w1 - w0) * t] as const;
    const p = (x1 * w0 - x0 * w1) / (w0 - w1);
    const k = r ** t;
    return [p + (x0 - p) * k, w0 * k] as const;
  };
  const [x, w] = axis(from[0], from[2], to[0], to[2]);
  const [y, h] = axis(from[1], from[3], to[1], to[3]);
  return [x, y, w, h];
}

/** 0 for none, then 1 to 4 against three ascending breaks. */
export const bin = (n: number, breaks: readonly [number, number, number]) =>
  !n ? 0 : n < breaks[0] ? 1 : n < breaks[1] ? 2 : n < breaks[2] ? 3 : 4;
