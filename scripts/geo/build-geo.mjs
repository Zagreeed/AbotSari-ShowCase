// Builds the boundary files the backend and the admin console share, at every PSGC level, from
// faeldon/philippines-json-maps `latest/` low-res files (MIT; boundaries from OCHA COD-AB, credited to
// NAMRIA and PSA). Sparse-clone the repo's `latest/{geojson,topojson}/*/lowres` and
// `latest/topojson/municities/medres` into an empty folder outside this repo first, then:
//   node scripts/geo/build-geo.mjs <path-to-faeldon>/latest
//
// Writes, for the admin console (TopoJSON, properties cut to {code, name}):
//   apps/admin/public/geo/regions.topo.json            every region
//   apps/admin/public/geo/regions/<region>.topo.json    a region's provinces (NCR: its districts)
//   apps/admin/public/geo/provdists/<province>.topo.json a province's cities and towns
//   apps/admin/public/geo/municities/<city>.topo.json   a city's barangays
//   apps/admin/public/geo/municities-med/<city>.topo.json a city's barangays at medium resolution
//                                                        (the barangay street map's outlines; admin only)
// and for the backend locator (rings as [lng, lat] rounded to 1e-4, gzipped below the region level):
//   apps/backend/resources/geo/regions.json
//   apps/backend/resources/geo/{regions,provdists,municities}/<parent>.json.gz
//   apps/backend/resources/geo/places.json.gz           code => [name, level, parent code]
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const latest = process.argv[2];
if (!latest) {
  console.error('Usage: node scripts/geo/build-geo.mjs <faeldon>/latest');
  process.exit(1);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const admin = resolve(root, 'apps/admin/public/geo');
const backend = resolve(root, 'apps/backend/resources/geo');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const round = (n) => Math.round(n * 1e4) / 1e4; // about 11 m

// "Region VII (Central Visayas)" reads as "Central Visayas"; "National Capital Region (NCR)" keeps its words.
const regionName = (name) => {
  const inner = name.match(/\(([^)]+)\)/)?.[1];
  return name.startsWith('Region ') && inner ? inner : name.replace(/\s*\([^)]*\)/, '').trim();
};
// One naming rule below the region: NCR districts drop their "NCR, " and "(Not a Province)", and
// "City of Cebu" reads as "Cebu City", the way people say it.
const placeName = (level, name) => {
  const plain = name.replace(/^NCR,\s*/, '').replace(/\s*\(Not a Province\)/, '').trim();
  return level === 'c' ? plain.replace(/^City of (.+)$/, '$1 City') : plain;
};

// Each level: the faeldon folder, its file prefix, which adm code a feature carries, and its level letter.
const LEVELS = [
  { dir: 'regions', prefix: 'provdists-region-', code: 'adm2_psgc', name: 'adm2_en', level: 'p' },
  { dir: 'provdists', prefix: 'municities-provdist-', code: 'adm3_psgc', name: 'adm3_en', level: 'c' },
  { dir: 'municities', prefix: 'bgysubmuns-municity-', code: 'adm4_psgc', name: 'adm4_en', level: 'b' },
];

const places = {};
const ringsOf = (geometry) =>
  (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
    .flat()
    .map((ring) => ring.map(([lng, lat]) => [round(lng), round(lat)]));

// Regions: the same two files the region-only build wrote, unchanged in shape.
const country = read(join(latest, 'geojson/country/lowres/country.0.001.json'));
const regions = country.features.map(({ properties, geometry }) => {
  const code = String(properties.adm1_psgc);
  places[code] = [regionName(properties.adm1_en), 'r', null];
  return { code, name: regionName(properties.adm1_en), full_name: properties.adm1_en, rings: ringsOf(geometry) };
});
mkdirSync(backend, { recursive: true });
writeFileSync(join(backend, 'regions.json'), JSON.stringify(regions));
const countryTopo = read(join(latest, 'topojson/country/lowres/country.topo.0.001.json'));
for (const geometry of Object.values(countryTopo.objects)[0].geometries) {
  const { adm1_psgc, adm1_en } = geometry.properties;
  geometry.properties = { code: String(adm1_psgc), name: regionName(adm1_en) };
}
mkdirSync(admin, { recursive: true });
writeFileSync(join(admin, 'regions.topo.json'), JSON.stringify(countryTopo));

let files = 0;
for (const { dir, prefix, code, name, level } of LEVELS) {
  for (const out of [join(admin, dir), join(backend, dir)]) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
  }
  for (const file of readdirSync(join(latest, 'geojson', dir, 'lowres'))) {
    const parent = file.slice(prefix.length).split('.')[0];
    const geo = read(join(latest, 'geojson', dir, 'lowres', file));
    const areas = geo.features.map(({ properties, geometry }) => {
      const own = String(properties[code]);
      places[own] = [placeName(level, properties[name]), level, parent];
      return { code: own, rings: ringsOf(geometry) };
    });
    writeFileSync(join(backend, dir, `${parent}.json.gz`), gzipSync(JSON.stringify(areas)));

    const topo = read(join(latest, 'topojson', dir, 'lowres', file.replace('.0.001.json', '.topo.0.001.json')));
    for (const geometry of Object.values(topo.objects)[0].geometries) {
      geometry.properties = { code: String(geometry.properties[code]), name: placeName(level, geometry.properties[name]) };
    }
    writeFileSync(join(admin, dir, `${parent}.topo.json`), JSON.stringify(topo));
    files++;
  }
}
// Medium-resolution barangays, drawn only by the barangay street map. The backend locator stays on the
// low-res rings: which barangay a store is in comes from its barangay_code, never from this outline.
const medIn = join(latest, 'topojson/municities/medres');
const medOut = join(admin, 'municities-med');
rmSync(medOut, { recursive: true, force: true });
mkdirSync(medOut, { recursive: true });
for (const file of readdirSync(medIn)) {
  const parent = file.slice('bgysubmuns-municity-'.length).split('.')[0];
  const topo = read(join(medIn, file));
  for (const geometry of Object.values(topo.objects)[0].geometries) {
    geometry.properties = { code: String(geometry.properties.adm4_psgc), name: placeName('b', geometry.properties.adm4_en) };
  }
  writeFileSync(join(medOut, `${parent}.topo.json`), JSON.stringify(topo));
  files++;
}
writeFileSync(join(backend, 'places.json.gz'), gzipSync(JSON.stringify(places)));
console.log(`${regions.length} regions, ${files} child files, ${Object.keys(places).length} places`);
