// Builds the barangay street map's files for the admin console: streets, coast, waterways and landmarks
// from OpenStreetMap (ODbL), one file per barangay that has stores. The browser never calls OpenStreetMap;
// these static files are committed like the boundary files. Re-run when a barangay first gets a store.
//
//   node scripts/geo/build-streets.mjs <faeldon>/latest <barangayCode>...
//
// <faeldon>/latest is the same sparse clone build-geo.mjs reads (it needs geojson/municities/medres).
// Barangay codes with stores: select distinct barangay_code from stores where barangay_code is not null.
// Set OSM_CACHE=<dir> to keep the raw Overpass answers there and reuse them on the next run.
//
// Writes apps/admin/public/geo/streets/<barangay>.json:
//   { credit, built, origin, roads: {major, mid, minor, lane}, names: [{name, cls, d}], water, sea, land,
//     coast, marks: [{x, y, name, kind}] }
// Coordinates are integers in 1e-6 shared map units (about 0.11 m) from `origin`, which is in the console's
// shared projection (lib/geo.ts: x = lon * 0.978, y = -lat). Raw degrees would not do: SVG path numbers are
// float32 in the browser, and around 123.85 that is about 0.8 m, a pixel at the street-level camera.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const [latest, ...codes] = process.argv.slice(2);
if (!latest || !codes.length) {
  console.error('Usage: node scripts/geo/build-streets.mjs <faeldon>/latest <barangayCode>...');
  process.exit(1);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = resolve(root, 'apps/admin/public/geo/streets');
const places = JSON.parse(gunzipSync(readFileSync(resolve(root, 'apps/backend/resources/geo/places.json.gz'))));
const cache = process.env.OSM_CACHE;

const X_SCALE = 0.978; // lib/geo.ts
const UNIT = 1e-6;
const M = 1 / 111320; // degrees per metre, near enough at these latitudes
const CREDIT = 'Streets, coast, waterways and landmarks (c) OpenStreetMap contributors, ODbL (openstreetmap.org/copyright).';

const CLASS = {
  major: ['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'],
  mid: ['tertiary', 'tertiary_link'],
  minor: ['unclassified', 'residential', 'living_street', 'pedestrian'],
  lane: ['service'],
};

// Douglas-Peucker. A closed ring starts and ends on one point: measure from that point instead of from a
// zero-length chord, or the whole ring collapses (what blanked the board's first try).
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let max = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    const d = L ? Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > max) {
      max = d;
      at = i;
    }
  }
  return max > tol ? [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)] : [a, b];
}

// Liang-Barsky: the part of segment p->q inside box [w, s, e, n], as [t0, t1], or null.
function clipSegment(p, q, [w, s, e, n]) {
  let t0 = 0;
  let t1 = 1;
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  for (const [P, Q] of [[-dx, p[0] - w], [dx, e - p[0]], [-dy, p[1] - s], [dy, n - p[1]]]) {
    if (P === 0) {
      if (Q < 0) return null;
    } else {
      const r = Q / P;
      if (P < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
    }
  }
  return t0 <= t1 ? [t0, t1] : null;
}
const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

// A line cut to the box, in pieces that start and end on its edge (or at the line's own ends).
function clipLine(pts, box) {
  const pieces = [];
  let cur = null;
  for (let i = 1; i < pts.length; i++) {
    const c = clipSegment(pts[i - 1], pts[i], box);
    if (!c) continue;
    const [t0, t1] = c;
    if (!cur || t0 > 0) {
      if (cur) pieces.push(cur);
      cur = [lerp(pts[i - 1], pts[i], t0)];
    }
    cur.push(lerp(pts[i - 1], pts[i], t1));
    if (t1 < 1) {
      pieces.push(cur);
      cur = null;
    }
  }
  if (cur) pieces.push(cur);
  return pieces;
}

// Where a point on the box's edge sits along it, clockwise (lon/lat, y up) from the north-west corner.
function perimeterAt([x, y], [w, s, e, n]) {
  const W = e - w;
  const H = n - s;
  const d = [Math.abs(y - n), Math.abs(x - e), Math.abs(y - s), Math.abs(x - w)];
  const side = d.indexOf(Math.min(...d));
  return [x - w, W + (n - y), W + H + (e - x), 2 * W + H + (y - s)][side];
}
const CORNERS = (box) => {
  const [w, s, e, n] = box;
  const W = e - w;
  const H = n - s;
  return [[0, [w, n]], [W, [e, n]], [W + H, [e, s]], [2 * W + H, [w, s]]];
};

// The sea, from coastline pieces that cross the box. OSM keeps land on the left of a coastline way, so the
// sea is on the right: from each piece's end, walk the box edge clockwise to the next piece's start, until
// the ring closes. Returns rings in lon/lat.
function seaRings(pieces, box) {
  const P = 2 * (box[2] - box[0] + box[3] - box[1]);
  const open = pieces.map((pts) => ({ pts, s: perimeterAt(pts[0], box), e: perimeterAt(pts[pts.length - 1], box) }));
  const used = new Set();
  const rings = [];
  for (const first of open) {
    if (used.has(first)) continue;
    const ring = [];
    let cur = first;
    for (let guard = 0; guard <= open.length; guard++) {
      used.add(cur);
      ring.push(...cur.pts);
      const ahead = (t) => (t - cur.e + P) % P;
      const next = open.filter((o) => o === first || !used.has(o)).sort((a, b) => ahead(a.s) - ahead(b.s))[0];
      for (const [t, corner] of CORNERS(box).sort((a, b) => ahead(a[0]) - ahead(b[0]))) {
        if (ahead(t) > 0 && ahead(t) < ahead(next.s)) ring.push(corner);
      }
      if (next === first) break;
      cur = next;
    }
    rings.push(ring);
  }
  return rings;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function overpass(code, q) {
  const file = cache && join(cache, `${code}.osm.json`);
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  for (let attempt = 1; ; attempt++) {
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'AbotSari admin geo build (scripts/geo/build-streets.mjs)' },
      body: 'data=' + encodeURIComponent(q),
    }).catch((error) => ({ ok: false, status: error.cause?.code ?? error.message }));
    if (response.ok) {
      const text = await response.text();
      if (file) {
        mkdirSync(cache, { recursive: true });
        writeFileSync(file, text);
      }
      return JSON.parse(text);
    }
    if (attempt === 3) throw new Error(`Overpass ${response.status} for ${code}`);
    await pause(15000 * attempt);
  }
}

mkdirSync(out, { recursive: true });
for (const code of codes) {
  const place = places[code];
  if (!place || place[1] !== 'b') throw new Error(`${code} is not a barangay in places.json.gz`);
  const city = place[2];
  const geo = JSON.parse(readFileSync(join(latest, `geojson/municities/medres/bgysubmuns-municity-${city}.0.01.json`), 'utf8'));
  const f = geo.features.find((g) => String(g.properties.adm4_psgc) === code);
  if (!f) throw new Error(`${code} is missing from ${city}'s medium-res file`);
  const ring = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat(2);
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  const [w0, e0, s0, n0] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  // The street box: the barangay padded about 600 m, and at least twice as wide as tall, because the
  // figure is wide and the camera fits its height. Coastline comes from a box three times that, so it closes.
  const cx = (w0 + e0) / 2;
  const cy = (s0 + n0) / 2;
  const hh = ((n0 - s0) / 2) * 1.06 + 600 * M;
  const hw = Math.max(((e0 - w0) / 2) * 1.06 + 600 * M / X_SCALE, (hh * 2) / X_SCALE);
  const box = [cx - hw, cy - hh, cx + hw, cy + hh];
  // Landmarks only near the barangay itself: they help place its stores, and more would just crowd.
  const markBox = [w0 - 200 * M, s0 - 200 * M, e0 + 200 * M, n0 + 200 * M];
  const coastBox = [cx - hw * 3, cy - hh * 3, cx + hw * 3, cy + hh * 3];
  // The sea closes inside a box just past the street box: the camera never shows more, and a tighter box
  // meets fewer stray coastline fragments (islets cut off by the query) that would stop it closing.
  const seaBox = [cx - hw * 1.25, cy - hh * 1.25, cx + hw * 1.25, cy + hh * 1.25];
  const bb = ([w, s, e, n]) => [s, w, n, e].map((v) => v.toFixed(5)).join(',');

  const osm = await overpass(
    code,
    `[out:json][timeout:120];
(way[highway](${bb(box)});way[waterway~"^(river|stream)$"](${bb(box)});way[natural=coastline](${bb(coastBox)}););
out geom;
nwr[amenity~"^(school|place_of_worship|marketplace|townhall)$"][name](${bb(box)});
out center tags;`,
  );

  const origin = [box[0] * X_SCALE, -box[3]];
  const local = ([lon, lat]) => [Math.round((lon * X_SCALE - origin[0]) / UNIT), Math.round((-lat - origin[1]) / UNIT)];
  const line = (pts, tol = 5) => 'M' + simplify(pts.map(local), tol).map((p) => p.join(',')).join('L');
  const len = (pts) => pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  const inside = (pts, [w, s, e, n]) => pts.some(([x, y]) => x > w && x < e && y > s && y < n);

  const roads = { major: '', mid: '', minor: '', lane: '' };
  const named = new Map();
  let water = '';
  const marks = [];
  const coastWays = [];
  for (const el of osm.elements) {
    const t = el.tags ?? {};
    if (el.type === 'way' && t.natural === 'coastline' && el.geometry) {
      coastWays.push(el.geometry.map((p) => [p.lon, p.lat]));
      continue;
    }
    const pts = el.geometry ? el.geometry.map((p) => [p.lon, p.lat]) : el.center ? [[el.center.lon, el.center.lat]] : el.lat ? [[el.lon, el.lat]] : null;
    if (!pts) continue;
    if (t.amenity && t.name) {
      if (inside(pts, markBox)) {
        const [x, y] = local(pts[0]);
        marks.push({ x, y, name: t.name, kind: t.amenity });
      }
    } else if (el.type === 'way' && t.highway) {
      const cls = Object.keys(CLASS).find((k) => CLASS[k].includes(t.highway));
      if (!cls) continue;
      roads[cls] += line(pts);
      if (t.name && (cls === 'major' || cls === 'mid')) {
        const L = len(pts);
        const cur = named.get(t.name);
        if (!cur || L > cur.L) named.set(t.name, { L, pts, cls });
      }
    } else if (el.type === 'way' && t.waterway) {
      water += line(pts);
    }
  }

  // Road names: the longest stretch of each named major or tertiary road, drawn west to east so text never runs upside down.
  const names = [...named.entries()]
    .sort((a, b) => (a[1].cls === b[1].cls ? b[1].L - a[1].L : a[1].cls === 'major' ? -1 : 1))
    .slice(0, 14)
    .map(([name, { pts, cls }]) => ({ name, cls, d: line(pts[0][0] <= pts[pts.length - 1][0] ? pts : [...pts].reverse(), 12) }));

  // Coast: chain the ways end to start, keep closed rings (islands) inside the box as land, cut the rest to the box.
  // Ends within about 30 m join: OSM coastlines carry small gaps that would otherwise stop the sea closing.
  const near = (p, q) => Math.hypot((p[0] - q[0]) * X_SCALE, p[1] - q[1]) < 30 * M;
  const closed = (c) => c.length > 3 && near(c[0], c[c.length - 1]);
  const chains = coastWays.map((c) => c.slice());
  for (let merged = true; merged; ) {
    merged = false;
    outer: for (let a = 0; a < chains.length; a++) {
      if (closed(chains[a])) continue;
      for (let b = 0; b < chains.length; b++)
        if (a !== b && near(chains[a][chains[a].length - 1], chains[b][0])) {
          chains[a] = chains[a].concat(chains[b].slice(1));
          chains.splice(b, 1);
          merged = true;
          break outer;
        }
    }
  }
  const within = (pts, [w, s, e, n]) => pts.every(([x, y]) => x >= w && x <= e && y >= s && y <= n);
  const islands = chains.filter((c) => closed(c) && within(c, seaBox));
  // A ring the box cuts is clipped from a point outside the box, so its pieces start and end on the edge.
  const outside = (q) => q[0] < seaBox[0] || q[0] > seaBox[2] || q[1] < seaBox[1] || q[1] > seaBox[3];
  const fromOutside = (c) => {
    const i = closed(c) ? c.findIndex(outside) : 0;
    return i > 0 ? [...c.slice(i, -1), ...c.slice(0, i + 1)] : c;
  };
  const pieces = chains.filter((c) => !islands.includes(c)).flatMap((c) => clipLine(fromOutside(c), seaBox));
  const onEdge = ([x, y]) => Math.min(Math.abs(x - seaBox[0]), Math.abs(x - seaBox[2]), Math.abs(y - seaBox[1]), Math.abs(y - seaBox[3])) < 1e-9;
  const loose = pieces.filter((p) => !onEdge(p[0]) || !onEdge(p[p.length - 1]));
  // A short stray (an orphan way, an unclosed islet) can't be part of the coast that bounds the sea: drop it.
  const metres = (p) => len(p.map(([x, y]) => [x * X_SCALE, y])) / M;
  const stray = loose.filter((p) => metres(p) < 200);
  for (const p of stray) pieces.splice(pieces.indexOf(p), 1);
  loose.splice(0, loose.length, ...loose.filter((p) => !stray.includes(p)));
  let sea = '';
  if (loose.length) {
    // ponytail: a coastline that ends inside the box (broken OSM data) can't be closed; draw the line only.
    console.warn(`${code}: ${loose.length} coastline piece(s) end inside the box, so no sea fill:`, loose.map((p) => [p[0], p[p.length - 1]].map((q) => q.map((v) => v.toFixed(5)).join(',')).join(' to ')).join('; '));
  } else if (pieces.length) {
    sea = seaRings(pieces, seaBox).map((r) => line(r, 2) + 'Z').join('');
  }
  const land = islands.map((c) => line(c, 2) + 'Z').join('');
  const coast = [...pieces, ...islands].filter((c) => inside(c, box)).map((c) => line(c, 2)).join('');

  const data = { credit: CREDIT, built: new Date().toISOString().slice(0, 10), origin, roads, names, water, sea, land, coast, marks };
  writeFileSync(join(out, `${code}.json`), JSON.stringify(data));
  console.log(`${code} ${place[0]}: ${(JSON.stringify(data).length / 1024).toFixed(0)} KB, ${names.length} names, ${marks.length} marks, sea ${sea ? 'yes' : 'no'}`);
  await pause(2000);
}
