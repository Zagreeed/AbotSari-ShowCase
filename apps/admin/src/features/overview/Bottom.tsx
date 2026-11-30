import {
  ArrowClockwiseIcon,
  MapTrifoldIcon,
  TrophyIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';

import { IconTile, Skeleton } from '@/components/kit';
import { Storefront } from '@/components/Storefront';
import { formatCount } from '@/lib/format';
import { bin, fit, shapesQuery } from '@/lib/geo';
import { plural } from '@/lib/series';

import { type Range, regionsQuery, storesQuery } from './queries';

/** Stores per region on the one ramp: none yet, then 1 to 4, 5 to 19, 20 to 49, 50 or more. */
const BINS = [5, 20, 50] as const;
const LEVELS = ['No stores yet', '1 to 4', '5 to 19', '20 to 49', '50 or more'];
const level = (n: number) => bin(n, BINS);

function RegionMap({ range }: { range: Range }) {
  const shapes = useQuery(shapesQuery({ dir: 'country' }));
  const regions = useQuery(regionsQuery(range));
  const [focus, setFocus] = useState<string | null>(null);

  const drawn = useMemo(() => {
    if (!shapes.data) return null;
    const [x, y, w, h] = fit(
      shapes.data.map((a) => a.bounds),
      0,
    );
    const pad = 0.2;
    return {
      viewBox: `${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`,
      features: shapes.data,
    };
  }, [shapes.data]);

  const byCode = new Map(regions.data?.regions.map((r) => [r.code, r]));
  const ranked = [...(regions.data?.regions ?? [])]
    .filter((r) => r.stores > 0)
    .sort((a, b) => b.stores - a.stores || b.bookings - a.bookings);
  const empty = (regions.data?.regions.length ?? 0) - ranked.length;
  const failed =
    (shapes.isError && !shapes.data) || (regions.isError && !regions.data);
  const tip = focus ? byCode.get(focus) : undefined;

  return (
    <section
      className="card"
      aria-labelledby="where"
      aria-busy={regions.isPlaceholderData || undefined}
    >
      <div className="dh">
        <IconTile icon={MapTrifoldIcon} tone="t" size="sm" />
        <h2 id="where" className="h2">
          Where the network is
        </h2>
      </div>
      {failed ? (
        <div className="empty">
          <p>The region map didn&apos;t load.</p>
          <button
            type="button"
            className="btn sec sm"
            onClick={() => {
              if (shapes.isError) void shapes.refetch();
              if (regions.isError) void regions.refetch();
            }}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : !drawn || !regions.data ? (
        <Skeleton height={250} radius={12} />
      ) : (
        <>
          <div className="mm">
            <div className="gmap">
              <svg
                viewBox={drawn.viewBox}
                role="group"
                aria-label="Map of the Philippines, approved stores per region"
              >
                {drawn.features.map((f) => {
                  const r = byCode.get(f.code);
                  const stores = r?.stores ?? 0;
                  return (
                    <path
                      key={f.code}
                      d={f.d}
                      className={`lv${level(stores)}`}
                      tabIndex={0}
                      role="img"
                      aria-label={`${f.name}: ${stores ? plural(stores, 'store') : 'no stores yet'}`}
                      onMouseEnter={() => setFocus(f.code)}
                      onMouseLeave={() => setFocus(null)}
                      onFocus={() => setFocus(f.code)}
                      onBlur={() => setFocus(null)}
                    />
                  );
                })}
              </svg>
              {tip && (
                <span className="tip" aria-hidden="true">
                  {tip.name}:{' '}
                  {tip.stores ? plural(tip.stores, 'store') : 'no stores yet'}
                  {tip.bookings ? `, ${plural(tip.bookings, 'booking')}` : ''}
                </span>
              )}
            </div>
            <div>
              {ranked.length ? (
                <ol
                  className="mmlist"
                  aria-label="Regions with the most stores"
                >
                  {ranked.slice(0, 4).map((r, i) => (
                    <li key={r.code}>
                      <span className="rk" aria-hidden="true">
                        {i + 1}
                      </span>
                      <span>{r.name}</span>
                      <b>{formatCount(r.stores)}</b>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="help">No approved stores yet.</p>
              )}
              <p className="help mt-1.5 px-2">
                {plural(empty, 'region')} {empty === 1 ? 'has' : 'have'} no
                stores yet
                {regions.data.unplaced_stores
                  ? `; ${plural(regions.data.unplaced_stores, 'store')} not placed on the map`
                  : ''}
                .
              </p>
            </div>
          </div>
          <div
            className="text-sub mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold"
            aria-label="Legend: stores per region"
          >
            {LEVELS.map((label, i) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <svg width="14" height="10" aria-hidden="true">
                  <rect width="14" height="10" rx="2" className={`lv${i}`} />
                </svg>
                {label}
              </span>
            ))}
          </div>
          <p className="text-sub mt-2 text-xs">
            Boundaries: OCHA COD-AB, NAMRIA and PSA, via
            faeldon/philippines-json-maps.
          </p>
        </>
      )}
    </section>
  );
}

function BusiestStores({ range }: { range: Range }) {
  const stores = useQuery(storesQuery(range));
  const busiest = stores.data?.busiest.slice(0, 4);
  return (
    <section
      className="card"
      aria-labelledby="busy"
      aria-busy={stores.isPlaceholderData || undefined}
    >
      <div className="dh">
        <IconTile icon={TrophyIcon} tone="o" size="sm" />
        <h2 id="busy" className="h2">
          Busiest stores
        </h2>
      </div>
      {stores.isError && !stores.data ? (
        <div className="empty">
          <p>Busiest stores didn&apos;t load.</p>
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void stores.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : !busiest ? (
        <div className="grid gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={40} />
          ))}
        </div>
      ) : busiest.length === 0 ? (
        <div className="empty">
          <p className="h3">No bookings in this period</p>
          <p>Listed stores show up here once shoppers book them.</p>
        </div>
      ) : (
        <ol className="grid list-none">
          {busiest.map((store) => (
            <li key={store.id} className="lbr">
              <Storefront seed={store.id} width={40} />
              <span className="min-w-0">
                <Link
                  to="/stores/$storeId"
                  params={{ storeId: String(store.id) }}
                  className="alink"
                >
                  <b>{store.name}</b>
                </Link>
                <small className="text-sub block truncate">
                  {store.barangay}, {store.city}
                </small>
              </span>
              <span className="lbv">
                <b>{formatCount(store.bookings)}</b>
                <small className="text-sub block">
                  {store.bookings === 1 ? 'booking' : 'bookings'}
                </small>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export { BusiestStores, RegionMap };
