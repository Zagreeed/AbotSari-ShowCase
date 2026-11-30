import {
  CrosshairIcon,
  MapTrifoldIcon,
  MinusIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { animate, useReducedMotionConfig } from 'motion/react';
import {
  type CSSProperties,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Skeleton } from '@/components/kit';
import { cx } from '@/lib/cx';
import { formatCount, plural } from '@/lib/format';
import {
  type Area,
  bin,
  type Box,
  fit,
  flyBox,
  type GeoFile,
  project,
  shapesQuery,
  STREET_UNIT,
  type Streets,
  streetsQuery,
} from '@/lib/geo';

import type { AreasData, BookingsData, Level } from './scope';

export type Metric = 'stores' | 'bookings' | 'shoppers' | 'ratio';

/** Printed breaks, kept as a tuning knob: three thresholds make four classes, plus "none yet". */
const BREAKS: Record<
  'area' | 'local',
  Record<Metric, [number, number, number]>
> = {
  area: {
    stores: [5, 20, 50],
    bookings: [50, 150, 500],
    shoppers: [50, 200, 500],
    ratio: [5, 10, 20],
  },
  local: {
    stores: [2, 5, 10],
    bookings: [10, 50, 150],
    shoppers: [10, 50, 150],
    ratio: [5, 10, 20],
  },
};

export const CHILD_NOUN: Record<string, [string, string]> = {
  region: ['region', 'regions'],
  province: ['province', 'provinces'],
  city: ['city or town', 'cities and towns'],
  barangay: ['barangay', 'barangays'],
  store: ['store', 'stores'],
};

const UNIT: Record<Metric, string> = {
  stores: 'stores',
  bookings: 'bookings',
  shoppers: 'Online Shoppers who booked',
  ratio: 'Online Shoppers who booked, per store',
};

/** The rendered figure is 560px tall; framings are height-bound, so px per map unit is H / viewBox height. */
const H = 560;

export type Child = AreasData['children'][number] & {
  value: number;
  fig: string;
  data: boolean;
};

/** Each child's value under the picked measure (or, under a store filter, how many of its stores match). */
export function shade(
  areas: AreasData,
  bookings: BookingsData | undefined,
  metric: Metric,
  filtered: boolean,
): Child[] {
  return areas.children.map((c) => {
    const booked = bookings?.by_area?.[c.code]?.bookings ?? 0;
    const value = filtered
      ? c.matching_stores
      : metric === 'stores'
        ? c.stores
        : metric === 'bookings'
          ? booked
          : metric === 'shoppers'
            ? c.booked_shoppers
            : c.stores
              ? Math.round(c.booked_shoppers / c.stores)
              : 0;
    const fig = filtered
      ? c.stores
        ? `${c.matching_stores} of ${c.stores}`
        : ''
      : value
        ? formatCount(value)
        : '';
    return {
      ...c,
      value,
      fig,
      data: c.stores > 0 || c.booked_shoppers > 0 || booked > 0,
    };
  });
}

export function breaksFor(childLevel: string, metric: Metric) {
  return BREAKS[childLevel === 'barangay' ? 'local' : 'area'][metric];
}

export function legendLabels([a, b, c]: [number, number, number]) {
  const span = (lo: number, hi: number) =>
    lo === hi ? formatCount(lo) : `${formatCount(lo)} to ${formatCount(hi)}`;
  return [
    span(1, a - 1),
    span(a, b - 1),
    span(b, c - 1),
    `${formatCount(c)} or more`,
  ];
}

/** Which files a scope draws: its children (none at barangay level) and its siblings, which hold its own outline. */
function filesFor(areas: AreasData): {
  children: GeoFile | null;
  siblings: GeoFile | null;
} {
  const path = areas.scope.path;
  const at = (i: number) => path[i]?.code ?? '';
  switch (areas.scope.level as Level | 'network') {
    case 'region':
      return {
        children: { dir: 'regions', code: at(0) },
        siblings: { dir: 'country' },
      };
    case 'province':
      return {
        children: { dir: 'provdists', code: at(1) },
        siblings: { dir: 'regions', code: at(0) },
      };
    case 'city':
      return {
        children: { dir: 'municities', code: at(2) },
        siblings: { dir: 'provdists', code: at(1) },
      };
    case 'barangay':
      // The street map draws medium-resolution outlines: the low-res barangays are too coarse to hold their stores.
      return {
        children: null,
        siblings: { dir: 'municities-med', code: at(2) },
      };
    default:
      return { children: { dir: 'country' }, siblings: null };
  }
}

/** The file of a region's, province's or city's children (as in filesFor). */
const CHILD_DIR = {
  region: 'regions',
  province: 'provdists',
  city: 'municities',
} as const;

/** The files a drill into one of the scope's children draws that aren't loaded yet (its siblings are the scope's children). */
function drillFiles(areas: AreasData, code: string): GeoFile[] {
  const level = areas.child_level;
  if (level === 'barangay')
    return [{ dir: 'municities-med', code: String(areas.scope.code ?? '') }];
  return level in CHILD_DIR
    ? [{ dir: CHILD_DIR[level as keyof typeof CHILD_DIR], code }]
    : [];
}

/** A drawn map's boundary paths, kept so the next level can cross-fade from it (the ghost). */
type Frame = {
  key: string;
  sibs: { code: string; d: string; cls: string }[];
  kids: { code: string; d: string; cls: string }[];
};

/** The last level's map, flying with the camera while it fades out; no labels, nothing to click. */
function GhostLayer({ frame, opacity }: { frame: Frame; opacity: number }) {
  return (
    <g className="ghost" style={{ opacity }} aria-hidden="true">
      {frame.sibs.map((a) => (
        <path
          key={a.code}
          d={a.d}
          className={a.cls}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {frame.kids.map((a) => (
        <g key={a.code} className="rg">
          <path d={a.d} className={a.cls} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </g>
  );
}

const NONE = {
  data: undefined,
  isError: false,
  refetch: () => undefined,
} as const;

export type DotState = 'listed' | 'low' | 'full' | 'off';

/** The status a store's dot shows (colour never alone: the hollow ring, the tooltip and the table say it). */
export function storeStatus(s: {
  listed: boolean;
  low_credit: boolean;
  near_full: boolean;
}): { dot: DotState; word: string } {
  if (!s.listed) return { dot: 'off', word: 'Not listed' };
  if (s.near_full) return { dot: 'full', word: 'Near full' };
  if (s.low_credit) return { dot: 'low', word: 'Low on credits' };
  return { dot: 'listed', word: 'Listed' };
}

/** The street stop is at least this tall in map units (degrees of latitude): about 380 m, so stores a few metres apart still separate. */
const STREET_MIN = 0.0034;

/** The street-level camera: the store pins padded 28%, at least STREET_MIN tall. */
export function streetBox(pins: Box[]): Box {
  const [x, y, w, h] = fit(pins, 0.28);
  const hh = Math.max(h, STREET_MIN);
  const ww = Math.max(w, hh);
  return [x + w / 2 - ww / 2, y + h / 2 - hh / 2, ww, hh];
}

/** How far the city map's own zoom goes in: an eighth of the city's height. */
export const MAX_ZOOM = 8;

/**
 * A hand-zoomed view of a city, kept to the city's own framing: never wider than `target`, never
 * deeper than MAX_ZOOM, same shape as `target`, and its centre held inside it.
 */
export function clampView(target: Box, next: Box): Box {
  const k = Math.min(Math.max(next[3] / target[3], 1 / MAX_ZOOM), 1);
  const w = target[2] * k;
  const h = target[3] * k;
  const clamp = (c: number, lo: number, span: number, size: number) =>
    Math.min(Math.max(c, lo + size / 2), lo + span - size / 2);
  const cx = clamp(next[0] + next[2] / 2, target[0], target[2], w);
  const cy = clamp(next[1] + next[3] / 2, target[1], target[3], h);
  return [cx - w / 2, cy - h / 2, w, h];
}

/** `box` scaled by `f` (under 1 zooms in) about the map point [px, py], which stays put on screen. */
export function zoomAbout(box: Box, f: number, px: number, py: number): Box {
  return [
    px - (px - box[0]) * f,
    py - (py - box[1]) * f,
    box[2] * f,
    box[3] * f,
  ];
}

/** A pointer's spot in map units, on an svg drawn with preserveAspectRatio "xMidYMid meet". */
function toMap(
  svg: SVGSVGElement,
  box: Box,
  clientX: number,
  clientY: number,
): [number, number] {
  const r = svg.getBoundingClientRect();
  const s = Math.min(r.width / box[2], r.height / box[3]);
  return [
    box[0] + (clientX - r.left - (r.width - box[2] * s) / 2) / s,
    box[1] + (clientY - r.top - (r.height - box[3] * s) / 2) / s,
  ];
}

/**
 * Dots closer than `near` px share a spot: each group spreads on a ring around its first dot, big enough
 * that `gap` px dots don't touch, so every store stays clickable.
 */
export function fanOut(
  pts: [number, number][],
  near: number,
  ring: number,
  gap: number,
): [number, number][] {
  const at = pts.map(([x, y]): [number, number] => [x, y]);
  const done = new Set<number>();
  pts.forEach(([px, py], i) => {
    if (done.has(i)) return;
    const group = pts
      .map((_, j) => j)
      .filter(
        (j) =>
          !done.has(j) && Math.hypot(pts[j]![0] - px, pts[j]![1] - py) < near,
      );
    for (const j of group) done.add(j);
    if (group.length < 2) return;
    const r = Math.max(ring, (group.length * gap) / (2 * Math.PI));
    group.forEach((j, n) => {
      const a = -Math.PI / 2 + (n * 2 * Math.PI) / group.length;
      at[j] = [px + r * Math.cos(a), py + r * Math.sin(a)];
    });
  });
  return at;
}

export function ExploreMap({
  areas,
  bookings,
  metric,
  filtered,
  still,
  zoom,
  busy,
  picked,
  onZoom,
  onDrill,
  onStore,
}: {
  /** A drill is loading: the picked place stays lit while the rest dims, and its files start loading. */
  busy?: boolean;
  /** The place the URL asks for (the one being drilled to while busy). */
  picked?: string;
  areas: AreasData;
  bookings: BookingsData | undefined;
  metric: Metric;
  filtered: boolean;
  /** No camera flight: reduced motion, print and capture. */
  still?: boolean;
  /** The barangay map's camera stop: its stores at street level, or (unset) the whole barangay. */
  zoom?: 'street';
  /** Moves between the barangay map's stops; without it the stop controls don't show (print). */
  onZoom?: (zoom: 'street' | undefined) => void;
  onDrill: (level: Level, code: string) => void;
  onStore: (id: number) => void;
}) {
  const files = filesFor(areas);
  const childShapes = useQuery({
    ...shapesQuery(files.children ?? { dir: 'country' }),
    enabled: files.children !== null,
  });
  const siblingShapes = useQuery({
    ...shapesQuery(files.siblings ?? { dir: 'country' }),
    enabled: files.siblings !== null,
  });
  const kids = files.children ? childShapes : NONE;
  const sibs = files.siblings ? siblingShapes : NONE;
  const scopeShape = sibs.data?.find((a) => a.code === areas.scope.code);
  const brgy = areas.scope.level === 'barangay';
  const streetsFile = useQuery({
    ...streetsQuery(String(areas.scope.code ?? '')),
    enabled: brgy,
  });
  // A street file that fails to load leaves the outline map, like a barangay with no file.
  const streets = brgy ? (streetsFile.data ?? null) : null;
  const ready =
    (!files.children || kids.data) &&
    (!files.siblings || sibs.data) &&
    (!brgy || !streetsFile.isPending);

  const pins = areas.stores.map((s): Box => {
    const [x, y] = project(s.longitude, s.latitude);
    return [x, y, 0, 0];
  });
  const street = brgy && zoom === 'street' && pins.length > 0;

  const target: Box | null = !ready
    ? null
    : areas.scope.level === 'network'
      ? fit(
          (kids.data ?? []).map((a) => a.bounds),
          0.02,
        )
      : street
        ? streetBox(pins)
        : fit(
            [
              scopeShape?.bounds ?? fit((kids.data ?? []).map((a) => a.bounds)),
              // A store's barangay comes from its barangay_code, so its pin can sit just outside the drawn outline: frame the pins too.
              ...pins,
            ],
            brgy ? 0.06 : 0.05,
          );

  // Files for the drill start loading with its areas call, so the next level is usually ready when they land.
  const client = useQueryClient();
  useEffect(() => {
    if (!busy || !picked || !areas.children.some((c) => c.code === picked))
      return;
    for (const file of drillFiles(areas, picked))
      void client.prefetchQuery(shapesQuery(file));
    if (areas.child_level === 'barangay')
      void client.prefetchQuery(streetsQuery(picked));
  }, [busy, picked, areas, client]);

  const reduce = Boolean(useReducedMotionConfig());
  const uid = useId().replace(/\W/g, '');
  const [width, setWidth] = useState(0);
  // A callback ref: the figure mounts only once the camera has a box, after the first ready render,
  // so an effect keyed on `ready` would miss it and leave the store layer at the wrong scale.
  const wrap = useCallback((el: HTMLDivElement) => {
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const children = useMemo(
    () => shade(areas, bookings, metric, filtered),
    [areas, bookings, metric, filtered],
  );
  const byCode = new Map(children.map((c) => [c.code, c]));
  const breaks = breaksFor(areas.child_level, filtered ? 'stores' : metric);

  const streetMap = brgy && streets !== null;
  const scopeKey = `${areas.scope.level}${areas.scope.code ?? ''}`;
  const frame = useMemo<Frame | null>(() => {
    if (!ready) return null;
    const kidOf = new Map(children.map((c) => [c.code, c]));
    return {
      key: scopeKey,
      sibs: (sibs.data ?? [])
        .filter((a) => !(streetMap && a.code === areas.scope.code))
        .map((a) => ({
          code: a.code,
          d: a.d,
          cls: streetMap
            ? 'st-bline'
            : a.code === areas.scope.code && brgy
              ? 'hb'
              : 'nb',
        })),
      kids: (kids.data ?? []).map((s) => {
        const c = kidOf.get(s.code);
        return {
          code: s.code,
          d: s.d,
          cls: `lv${c?.data ? bin(c.value, breaks) : 0}`,
        };
      }),
    };
  }, [
    ready,
    scopeKey,
    sibs.data,
    kids.data,
    children,
    breaks,
    streetMap,
    brgy,
    areas.scope.code,
  ]);
  // The last drawn map: shown, still, while a level whose files aren't loaded yet waits (no skeleton flash).
  const [held, setHeld] = useState(frame);
  if (frame && frame !== held) setHeld(frame);

  const [box, setBox] = useState<Box | null>(target);
  const shown = useRef<Box | null>(box);
  const last = useRef<Frame | null>(null);
  const [ghost, setGhost] = useState<{ frame: Frame; opacity: number } | null>(
    null,
  );
  // A drill's flight: labels and store dots wait for the landing.
  const [flying, setFlying] = useState(false);
  // The city map's own zoom (wheel, drag, + and -), always inside the city's framing. `manual` is
  // a view the admin moved; a new framing (another place, a re-fit) starts from the whole city.
  const zoomable = areas.scope.level === 'city' && Boolean(onZoom);
  const key = target?.map((v) => v.toFixed(4)).join(' ');
  // The framing a hand-moved view belongs to: another framing ends it without an effect.
  const [manualAt, setManualAt] = useState<string>();
  const manual = manualAt !== undefined && manualAt === key;
  // Names show on hover on screen; print (no onZoom) names areas up front, as paper can't hover.
  const live = Boolean(onZoom);
  const [hover, setHover] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [svgEl, setSvgEl] = useState<SVGSVGElement | null>(null);
  const settle = useRef<{ stop: () => void } | null>(null);
  const drag = useRef<{
    x: number;
    y: number;
    from: Box;
    id: number;
    moved: boolean;
  } | null>(null);
  const dragged = useRef(false);
  const zoomIn = useRef<HTMLButtonElement>(null);
  /** Shows a hand-moved view, clamped to the city. */
  function look(next: Box) {
    if (!target) return;
    settle.current?.stop();
    const view = clampView(target, next);
    shown.current = view;
    setBox(view);
    setManualAt(view[3] < target[3] * 0.999 ? key : undefined);
  }
  /** + and -: zoom about the middle of the view. */
  function step(f: number) {
    const from = shown.current;
    if (from)
      look(zoomAbout(from, f, from[0] + from[2] / 2, from[1] + from[3] / 2));
  }
  /** Back to the whole city: a short flight, or a cut under reduced motion. */
  function reset() {
    if (!target) return;
    const from = shown.current ?? target;
    setManualAt(undefined);
    // The chip that was pressed goes away: focus stays on the zoom controls.
    zoomIn.current?.focus({ preventScroll: true });
    settle.current?.stop();
    if (reduce || still) {
      shown.current = target;
      setBox(target);
      return;
    }
    const to = target;
    settle.current = animate(0, 1, {
      duration: 0.4,
      ease: [0.25, 1, 0.5, 1],
      onUpdate: (t) => {
        const next = flyBox(from, to, t);
        shown.current = next;
        setBox(next);
      },
    });
  }
  useEffect(() => {
    if (!svgEl || !zoomable || !target) return;
    const onWheel = (e: WheelEvent) => {
      const from = shown.current;
      if (!from) return;
      const [px, py] = toMap(svgEl, from, e.clientX, e.clientY);
      const view = clampView(
        target,
        zoomAbout(from, e.deltaY < 0 ? 0.8 : 1.25, px, py),
      );
      // At the whole city, scrolling down is the page's, not the map's.
      if (view.every((v, i) => Math.abs(v - from[i]!) < 1e-9)) return;
      e.preventDefault();
      look(view);
    };
    svgEl.addEventListener('wheel', onWheel, { passive: false });
    return () => svgEl.removeEventListener('wheel', onWheel);
    // Keyed on the framing: `look` and `target` are fresh each render, the same for one key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svgEl, zoomable, key]);
  useEffect(() => () => settle.current?.stop(), []);
  useEffect(() => {
    if (!target || !frame) return;
    const prev = last.current;
    last.current = frame;
    const from = shown.current;
    // Print and ?capture settle at once; reduced motion swaps the camera and only fades the old map.
    const instant =
      !from || still || document.documentElement.hasAttribute('data-capture');
    const drill = !instant && prev !== null && prev.key !== frame.key;
    setGhost(drill ? { frame: prev, opacity: 1 } : null);
    setFlying(drill);
    if (instant || reduce) {
      shown.current = target;
      setBox(target);
    }
    if (instant || (reduce && !drill)) return;
    const controls = animate(0, 1, {
      duration: reduce ? 0.2 : 0.72,
      ease: [0.25, 1, 0.5, 1],
      onUpdate: (t) => {
        if (!reduce) {
          const next = flyBox(from, target, t);
          shown.current = next;
          setBox(next);
        }
        if (drill) setGhost({ frame: prev, opacity: 1 - t });
      },
      onComplete: () => {
        setGhost(null);
        setFlying(false);
      },
    });
    return () => controls.stop();
    // The camera moves when the framing does, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, still, reduce]);
  // A re-shade on the same level (measure, filter, bookings) keeps the ghost-to-be current.
  useEffect(() => {
    if (frame && frame.key === last.current?.key) last.current = frame;
  }, [frame]);

  if (kids.isError || sibs.isError) {
    return (
      <div className="empty" style={{ height: H }}>
        <p>The map file didn&apos;t load.</p>
        <button
          type="button"
          className="btn sec sm"
          onClick={() => {
            void kids.refetch();
            void sibs.refetch();
          }}
        >
          Retry
        </button>
      </div>
    );
  }
  if (!box || !ready) {
    return held && box ? (
      <div className="mapwrap" aria-busy="true">
        <svg
          className="exmap waiting"
          viewBox={box.map((n) => n.toFixed(4)).join(' ')}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
          style={{ display: 'block', width: '100%', height: H }}
        >
          <GhostLayer frame={held} opacity={1} />
        </svg>
      </div>
    ) : (
      <Skeleton height={H} radius={0} />
    );
  }

  const u = box[3] / H;
  const f = (n: number) => n.toFixed(4);
  const drill = (code: string) =>
    areas.child_level !== 'store' && onDrill(areas.child_level as Level, code);
  const keyOpen = (e: KeyboardEvent, run: () => void) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      run();
    }
  };

  /** Hover and focus name an area on screen. */
  const hoverName = (code: string) =>
    live
      ? {
          onPointerEnter: () => setHover(code),
          onPointerLeave: () => setHover((h) => (h === code ? null : h)),
          onFocus: () => setHover(code),
          onBlur: () => setHover((h) => (h === code ? null : h)),
        }
      : {};

  // On screen an area's name (and figure) shows only while it is hovered or focused. Paper can't
  // hover, so print names the children with data (the network its top three); a label that would
  // touch another steps off it.
  const fz = 13 * u;
  const placed: [number, number, number][] = [];
  const hovered = (kids.data ?? []).find((s) => s.code === hover);
  const named: { shape: Area; name: string; fig: string; dim: boolean }[] = live
    ? hovered
      ? [
          {
            shape: hovered,
            name: byCode.get(hovered.code)?.name ?? hovered.name,
            fig: byCode.get(hovered.code)?.data
              ? byCode.get(hovered.code)!.fig
              : '',
            dim: false,
          },
        ]
      : []
    : (kids.data ?? [])
        .map((shape) => ({ shape, child: byCode.get(shape.code) }))
        .filter((x): x is { shape: Area; child: Child } =>
          Boolean(x.child?.fig),
        )
        .sort((a, b) => b.child.value - a.child.value)
        .slice(0, areas.scope.level === 'network' ? 3 : 40)
        .map(({ shape, child }) => ({
          shape,
          name: child.name,
          fig: child.fig,
          dim: filtered && !child.matching_stores,
        }));
  const labelled = named.map(({ shape, name, fig, dim }) => {
    const w = (name.length + fig.length + 1) * fz * 0.56;
    const x = Math.min(
      Math.max(shape.centroid[0], box[0] + w / 2 + 8 * u),
      box[0] + box[2] - w / 2 - 8 * u,
    );
    let y = shape.centroid[1];
    for (const dy of [0, 1.3, -1.3, 2.6, -2.6, 3.9, -3.9]) {
      const yy = shape.centroid[1] + dy * fz;
      if (
        placed.every(
          ([px, py, pw]) =>
            Math.abs(px - x) > (pw + w) / 2 + 4 * u ||
            Math.abs(py - yy) > fz * 1.25,
        )
      ) {
        y = yy;
        break;
      }
    }
    // Keep the label inside the frame, top and bottom too.
    y = Math.min(Math.max(y, box[1] + fz * 1.2), box[1] + box[3] - fz * 0.8);
    placed.push([x, y, w]);
    return { shape, name, fig, dim, x, y };
  });

  const noun = CHILD_NOUN[areas.child_level]![1];
  const title = `${areas.scope.level === 'network' ? 'Philippines' : areas.scope.name}, by ${CHILD_NOUN[areas.child_level]![0]}`;

  const scopeName =
    areas.scope.level === 'network' ? 'Philippines' : areas.scope.name;

  return (
    <div className="mapwrap" ref={wrap}>
      <svg
        ref={setSvgEl}
        className={cx(
          'exmap',
          brgy && 'brgy',
          streetMap && (street ? 'at-street' : 'at-brgy'),
          busy && 'waiting',
          zoomable && manual && 'pan',
          dragging && 'dragging',
        )}
        viewBox={box.map(f).join(' ')}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={
          brgy
            ? `${title}: ${streetMap ? 'a street map, ' : ''}each store a dot on its spot. Tab to a store for its name and figures.`
            : `${title}: ${noun} shaded by ${filtered ? 'stores matching the store filter' : UNIT[metric]}. Tab to an area for its figure.${zoomable ? ' Scroll or use the zoom buttons to look closer.' : ''}`
        }
        style={{ display: 'block', width: '100%', height: H }}
        onPointerDown={(e) => {
          if (!zoomable || !manual || e.button !== 0) return;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            from: box,
            id: e.pointerId,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !svgEl) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved) {
            // A press that barely moves is still a click (it opens the area).
            if (Math.hypot(dx, dy) < 4) return;
            d.moved = true;
            svgEl.setPointerCapture(d.id);
            setDragging(true);
          }
          const r = svgEl.getBoundingClientRect();
          const k = Math.min(r.width / d.from[2], r.height / d.from[3]);
          look([d.from[0] - dx / k, d.from[1] - dy / k, d.from[2], d.from[3]]);
        }}
        onPointerUp={() => {
          if (drag.current?.moved) {
            dragged.current = true;
            setDragging(false);
          }
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onClickCapture={(e) => {
          // The click that ends a drag doesn't open the area under it.
          if (!dragged.current) return;
          dragged.current = false;
          e.stopPropagation();
        }}
      >
        {streetMap ? (
          <StreetBase streets={streets} box={box} street={street} />
        ) : null}
        {sibs.data?.map((a) =>
          streetMap ? (
            a.code === areas.scope.code ? null : (
              <path
                key={a.code}
                d={a.d}
                className="st-bline"
                vectorEffect="non-scaling-stroke"
              >
                <title>{a.name}</title>
              </path>
            )
          ) : a.code === areas.scope.code && brgy ? (
            <path
              key={a.code}
              d={a.d}
              className="hb"
              vectorEffect="non-scaling-stroke"
            >
              <title>{a.name}</title>
            </path>
          ) : (
            <path
              key={a.code}
              d={a.d}
              className="nb"
              vectorEffect="non-scaling-stroke"
            >
              <title>{a.name}</title>
            </path>
          ),
        )}
        {kids.data?.map((shape) => {
          const child = byCode.get(shape.code);
          const level = child ? bin(child.value, breaks) : 0;
          const name = child
            ? `${child.name}, ${child.fig ? `${child.fig} ${filtered ? 'stores match' : UNIT[metric]}` : `no ${UNIT[metric]} yet`}`
            : shape.name;
          return child?.data ? (
            <g
              key={shape.code}
              className={cx('rg on', busy && shape.code === picked && 'picked')}
              tabIndex={0}
              role="link"
              aria-label={`${name}. Open`}
              onClick={() => drill(shape.code)}
              onKeyDown={(e) => keyOpen(e, () => drill(shape.code))}
              {...hoverName(shape.code)}
            >
              <path
                d={shape.d}
                className={`lv${level}`}
                vectorEffect="non-scaling-stroke"
              >
                <title>{name}</title>
              </path>
            </g>
          ) : (
            <g key={shape.code} className="rg" {...hoverName(shape.code)}>
              <path
                d={shape.d}
                className="lv0"
                vectorEffect="non-scaling-stroke"
              >
                <title>{name}</title>
              </path>
            </g>
          );
        })}
        {ghost && <GhostLayer frame={ghost.frame} opacity={ghost.opacity} />}
        {streetMap && scopeShape && (
          <>
            <mask
              id={`${uid}veil`}
              maskUnits="userSpaceOnUse"
              x={f(box[0] - box[2])}
              y={f(box[1] - box[3])}
              width={f(box[2] * 3)}
              height={f(box[3] * 3)}
            >
              <rect
                x={f(box[0] - box[2])}
                y={f(box[1] - box[3])}
                width={f(box[2] * 3)}
                height={f(box[3] * 3)}
                fill="#fff"
              />
              <path d={scopeShape.d} fill="#000" />
            </mask>
            <rect
              className="veil"
              mask={`url(#${uid}veil)`}
              x={f(box[0] - box[2])}
              y={f(box[1] - box[3])}
              width={f(box[2] * 3)}
              height={f(box[3] * 3)}
            />
          </>
        )}
        {scopeShape && (
          <path
            d={scopeShape.d}
            className="cut-edge"
            style={{ strokeWidth: 1.5 * u }}
            aria-hidden="true"
          />
        )}
        {/* Labels arrive once a drill lands: placed per frame mid-flight, they would jitter. */}
        {!flying && (
          <g className="landed" aria-hidden="true">
            <g>
              {labelled.map(({ shape, name, fig, dim, x, y }) => (
                <text
                  key={shape.code}
                  x={f(x)}
                  y={f(y + fz * 0.35)}
                  fontSize={f(fz)}
                  className={cx('blab', dim && 'dim')}
                  data-testid="area-name"
                >
                  {name}
                  {fig && (
                    <tspan className="dc" dx={f(fz * 0.3)}>
                      {fig}
                    </tspan>
                  )}
                </text>
              ))}
            </g>
            {streetMap && (
              <StreetNames streets={streets} u={u} street={street} uid={uid} />
            )}
            {streetMap && (
              <g aria-hidden="true">
                {sibs.data
                  ?.filter(
                    (a) =>
                      a.code !== areas.scope.code &&
                      a.centroid[0] > box[0] + 60 * u &&
                      a.centroid[0] < box[0] + box[2] - 60 * u &&
                      a.centroid[1] > box[1] + 60 * u &&
                      a.centroid[1] < box[1] + box[3] - 60 * u,
                  )
                  .map((a) => (
                    <text
                      key={a.code}
                      x={f(a.centroid[0])}
                      y={f(a.centroid[1])}
                      fontSize={f(12 * u)}
                      className="nbl"
                    >
                      {a.name}
                    </text>
                  ))}
              </g>
            )}
            {brgy && !street && scopeShape && (
              <text
                x={f(scopeShape.centroid[0])}
                y={f(scopeShape.bounds[1] + scopeShape.bounds[3] - 14 * u)}
                fontSize={f(24 * u)}
                className="bname"
                aria-hidden="true"
              >
                {areas.scope.name}
              </text>
            )}
          </g>
        )}
      </svg>
      {brgy && !flying && (
        <StoreDots
          stores={areas.stores}
          marks={street && streets ? streets : null}
          box={box}
          width={width}
          street={street}
          controls={Boolean(onZoom && pins.length)}
          filtered={filtered}
          onStore={onStore}
        />
      )}
      {brgy && onZoom && pins.length > 0 && (
        <>
          <div className="mzoom" role="group" aria-label="Map zoom">
            <button
              type="button"
              className="mz"
              aria-label="Zoom in to the stores"
              disabled={street}
              onClick={() => onZoom('street')}
            >
              <PlusIcon size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="mz"
              aria-label={`Zoom out to all of ${scopeName}`}
              disabled={!street}
              onClick={() => onZoom(undefined)}
            >
              <MinusIcon size={18} aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="mchip"
            onClick={() => onZoom(street ? undefined : 'street')}
          >
            {street ? (
              <MapTrifoldIcon size={16} aria-hidden="true" />
            ) : (
              <CrosshairIcon size={16} aria-hidden="true" />
            )}
            {street
              ? `All of ${scopeName}`
              : pins.length === 1
                ? 'Zoom to the store'
                : `Zoom to the ${formatCount(pins.length)} stores`}
          </button>
        </>
      )}
      {zoomable && (
        <>
          <div className="mzoom" role="group" aria-label="Map zoom">
            <button
              ref={zoomIn}
              type="button"
              className="mz"
              aria-label={`Zoom in on ${scopeName}`}
              disabled={
                manual && box[3] <= (target?.[3] ?? 0) / MAX_ZOOM + 1e-9
              }
              onClick={() => step(1 / 1.5)}
            >
              <PlusIcon size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="mz"
              aria-label="Zoom out"
              disabled={!manual}
              onClick={() => step(1.5)}
            >
              <MinusIcon size={18} aria-hidden="true" />
            </button>
          </div>
          {manual && (
            <button type="button" className="mchip" onClick={reset}>
              <MapTrifoldIcon size={16} aria-hidden="true" />
              {`All of ${scopeName}`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

const ROADS = ['lane', 'minor', 'mid', 'major'] as const;
/** Road widths in px at each stop (casings 1.6 px wider); service lanes only at street level. */
const ROAD_PX = {
  brgy: { lane: 0, minor: 1.8, mid: 3, major: 4.6 },
  street: { lane: 1.6, minor: 4, mid: 6, major: 9 },
};

/** The street file's own frame: integer 1e-6 map units from its origin (see lib/geo.ts Streets). */
const localFrame = (streets: Streets) =>
  `translate(${streets.origin[0]} ${streets.origin[1]}) scale(${STREET_UNIT})`;

/** Land, sea, water, roads and coast under everything, in the console's palette. */
function StreetBase({
  streets,
  box,
  street,
}: {
  streets: Streets;
  box: Box;
  street: boolean;
}) {
  const [ox, oy] = streets.origin;
  const local = (n: number) => (n / STREET_UNIT).toFixed(0);
  const px = ROAD_PX[street ? 'street' : 'brgy'];
  return (
    <g transform={localFrame(streets)} aria-hidden="true">
      <rect
        className="st-land"
        x={local(box[0] - box[2] - ox)}
        y={local(box[1] - box[3] - oy)}
        width={local(box[2] * 3)}
        height={local(box[3] * 3)}
      />
      {streets.sea && <path d={streets.sea} className="st-sea" />}
      {streets.land && <path d={streets.land} className="st-land" />}
      {streets.water && (
        <path
          d={streets.water}
          className="st-water"
          vectorEffect="non-scaling-stroke"
          style={{ strokeWidth: street ? 5 : 2.5 }}
        />
      )}
      {ROADS.map((c) =>
        px[c] && streets.roads[c] ? (
          <path
            key={`case-${c}`}
            d={streets.roads[c]}
            className={`rd-case rd-${c}`}
            vectorEffect="non-scaling-stroke"
            style={{ strokeWidth: px[c] + 1.6 }}
          />
        ) : null,
      )}
      {ROADS.map((c) =>
        px[c] && streets.roads[c] ? (
          <path
            key={c}
            d={streets.roads[c]}
            className={`rd rd-${c}`}
            vectorEffect="non-scaling-stroke"
            style={{ strokeWidth: px[c] }}
          />
        ) : null,
      )}
      {streets.coast && (
        <path
          d={streets.coast}
          className="st-coast"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
}

/** Main roads named along their own lines (all named roads at street level), above the veil. */
function StreetNames({
  streets,
  u,
  street,
  uid,
}: {
  streets: Streets;
  u: number;
  street: boolean;
  uid: string;
}) {
  const fs = (12 * u) / STREET_UNIT;
  return (
    <g transform={localFrame(streets)} aria-hidden="true">
      {streets.names
        .filter((n) => street || n.cls === 'major')
        .map((n, i) => (
          <g key={n.name}>
            <path id={`${uid}rn${i}`} d={n.d} fill="none" stroke="none" />
            <text
              className="rd-l"
              fontSize={fs.toFixed(1)}
              dy={(fs / 3).toFixed(1)}
            >
              <textPath
                href={`#${uid}rn${i}`}
                startOffset="50%"
                textAnchor="middle"
              >
                {n.name}
              </textPath>
            </text>
          </g>
        ))}
    </g>
  );
}

type Rect = [x: number, y: number, w: number, h: number];
const clear = (b: Rect, taken: Rect[]) =>
  taken.every(
    (q) =>
      b[0] >= q[0] + q[2] ||
      q[0] >= b[0] + b[2] ||
      b[1] >= q[1] + q[3] ||
      q[1] >= b[1] + b[3],
  );

/**
 * The barangay's stores as dots over the map, in pixels, so they stay one size at any camera: 9 px at
 * the overview, 12 px at street level. Dots on one spot fan out; at street level names sit beside the
 * dots wherever they touch nothing, and landmarks (`marks`) fill in after them.
 */
function StoreDots({
  stores,
  marks,
  box,
  width,
  street,
  controls,
  filtered,
  onStore,
}: {
  stores: AreasData['stores'];
  marks: Streets | null;
  box: Box;
  width: number;
  street: boolean;
  /** The zoom controls sit top left: names and landmarks keep off them. */
  controls: boolean;
  filtered: boolean;
  onStore: (id: number) => void;
}) {
  const fw = width || H;
  const scale = Math.min(fw / box[2], H / box[3]);
  const ox = (fw - box[2] * scale) / 2;
  const oy = (H - box[3] * scale) / 2;
  const toPx = (x: number, y: number): [number, number] => [
    ox + (x - box[0]) * scale,
    oy + (y - box[1]) * scale,
  ];
  const rad = street ? 6 : 4.5;
  const at = fanOut(
    stores.map((s) => toPx(...project(s.longitude, s.latitude))),
    street ? 13 : 7,
    street ? 9 : 5,
    rad * 2 + 2,
  );
  const taken: Rect[] = at.map(([x, y]) => [
    x - rad - 2,
    y - rad - 2,
    rad * 2 + 4,
    rad * 2 + 4,
  ]);
  if (controls) taken.push([0, 0, 300, 60]);
  const inside = (b: Rect) =>
    b[0] > 4 && b[0] + b[2] < fw - 4 && b[1] > 4 && b[1] + b[3] < H - 4;

  const names: { i: number; b: Rect }[] = [];
  if (street) {
    stores.forEach((s, i) => {
      const [x, y] = at[i]!;
      const w = s.name.length * 12 * 0.6;
      const spots: Rect[] = [
        [x + rad + 6, y - 7, w, 14],
        [x - rad - 6 - w, y - 7, w, 14],
        [x - w / 2, y - rad - 20, w, 14],
        [x - w / 2, y + rad + 5, w, 14],
      ];
      const b = spots.find((r) => inside(r) && clear(r, taken));
      if (b) {
        taken.push(b);
        names.push({ i, b });
      }
    });
  }
  const landmarks: { key: string; name: string; b: Rect }[] = [];
  if (marks) {
    marks.marks.forEach((m, n) => {
      const [x, y] = toPx(
        marks.origin[0] + m.x * STREET_UNIT,
        marks.origin[1] + m.y * STREET_UNIT,
      );
      const w = m.name.length * 12 * 0.56;
      const b: Rect = [x - w / 2, y - 8, w, 15];
      if (inside(b) && clear(b, taken)) {
        taken.push(b);
        landmarks.push({ key: `${n}${m.name}`, name: m.name, b });
      }
    });
  }

  return (
    <div className="sdots">
      {landmarks.map(({ key, name, b }) => (
        <span
          key={key}
          className="lm-l"
          style={{ left: b[0], top: b[1], width: b[2] }}
          aria-hidden="true"
        >
          {name}
        </span>
      ))}
      {names.map(({ i, b }) => (
        <span
          key={stores[i]!.id}
          className={cx('sd-name', filtered && !stores[i]!.matches && 'dim')}
          style={{ left: b[0], top: b[1] }}
          aria-hidden="true"
        >
          {stores[i]!.name}
        </span>
      ))}
      {stores.map((s, i) => {
        const st = storeStatus(s);
        const [x, y] = at[i]!;
        const bookings = plural(s.bookings, 'booking');
        const credits = plural(s.credits_available, 'credit');
        return (
          <button
            key={s.id}
            type="button"
            role="link"
            className={cx(
              'sdot',
              `sd-${st.dot}`,
              filtered && !s.matches && 'dim',
              y < 70 && 'below',
            )}
            style={{ left: x, top: y, '--i': i } as CSSProperties}
            aria-label={`${s.name}: ${st.word}, ${bookings}, ${credits}. Open store`}
            onClick={() => onStore(s.id)}
          >
            <i
              className="sd-c"
              style={{ width: rad * 2, height: rad * 2 }}
              aria-hidden="true"
            />
            <span className="sd-tip" aria-hidden="true">
              <b>{s.name}</b>
              <small>
                {st.word} · {bookings} · {credits}
              </small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
