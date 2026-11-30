import { useIsFetching, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';

import { formatCount, formatDay, formatPeso, formatTime } from '@/lib/format';

import { MapCredit } from './Explore';
import { CHILD_NOUN, ExploreMap } from './ExploreMap';
import { COPY } from './Findings';
import { Records } from './Records';
import {
  type AnalyticsSearch,
  areasQuery,
  bookingsQuery,
  type FindingKey,
  findingsQuery,
  previousOf,
  type Range,
  scopeParams,
} from './scope';
import { TAB_BODY } from './tabs';

const TITLE: Record<AnalyticsSearch['tab'], string> = {
  explore: 'Explore',
  revenue: 'Revenue',
  bookings: 'Bookings',
  shoppers: 'Online Shoppers',
  stores: 'Stores',
};
const span = (r: Range) =>
  r.from === r.to
    ? formatDay(r.to)
    : `${formatDay(r.from)} to ${formatDay(r.to)}`;

/** The Explore view on paper: the map as it stands, the figures, and the findings in words. */
function ExplorePaper({ search }: { search: AnalyticsSearch }) {
  const params = scopeParams(search);
  const areas = useQuery(areasQuery(params));
  const bookings = useQuery(bookingsQuery(params));
  const findings = useQuery(findingsQuery(params));
  const a = areas.data;
  if (!a)
    return (
      <p>
        {areas.isError ? "The map figures didn't load." : 'Preparing the map…'}
      </p>
    );
  const byArea = bookings.data?.by_area ?? {};
  return (
    <>
      <section>
        <h2>In this selection</h2>
        <dl className="rline">
          <dt>Stores</dt>
          <dd>{formatCount(a.totals.matching_stores)}</dd>
          <dt>Bookings</dt>
          <dd>
            {bookings.data ? formatCount(bookings.data.total) : 'not loaded'}
          </dd>
          <dt>Online Shoppers who booked</dt>
          <dd>{formatCount(a.totals.booked_shoppers)}</dd>
          <dt>Credit sales (AbotSari&apos;s revenue)</dt>
          <dd>{formatPeso(a.totals.credit_sales)}</dd>
        </dl>
      </section>
      <section className="paper-map">
        <ExploreMap
          areas={a}
          bookings={bookings.data}
          metric={search.metric}
          filtered={Boolean(search.stores)}
          still
          zoom={search.zoom}
          onDrill={() => undefined}
          onStore={() => undefined}
        />
        <p className="note">
          <MapCredit areas={a} className="" />
        </p>
      </section>
      {a.child_level !== 'store' && (
        <section>
          <h2>By {CHILD_NOUN[a.child_level]![0]}</h2>
          <table>
            <thead>
              <tr>
                <th>Place</th>
                <th className="r">Stores</th>
                <th className="r">Bookings</th>
                <th className="r">Online Shoppers who booked</th>
              </tr>
            </thead>
            <tbody>
              {a.children
                .filter((c) => c.stores || c.booked_shoppers)
                .sort((x, y) => y.stores - x.stores)
                .map((c) => (
                  <tr key={c.code}>
                    <td>{c.name}</td>
                    <td className="r">{formatCount(c.stores)}</td>
                    <td className="r">
                      {formatCount(byArea[c.code]?.bookings ?? 0)}
                    </td>
                    <td className="r">{formatCount(c.booked_shoppers)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
      {(findings.data?.findings.length ?? 0) > 0 && (
        <section>
          <h2>Findings</h2>
          <ol>
            {findings.data!.findings.map((f) => {
              const copy = COPY[f.key as FindingKey];
              return (
                <li key={f.key}>
                  <b>{copy.title(f)}.</b> {copy.summary(f)}{' '}
                  <span className="note">{copy.how}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );
}

/** "Export this view" on resibo paper: the same components without their controls. It prints itself once everything has loaded. */
export function AnalyticsReport() {
  const search = useSearch({ from: '/print/analytics' });
  const navigate = useNavigate({ from: '/print/analytics' });
  const params = scopeParams(search);
  const range = { from: params.from, to: params.to };
  const previous = previousOf(range);
  const areas = useQuery(areasQuery(params));
  const fetching = useIsFetching({
    predicate: (q) => q.queryKey[0] === 'analytics' || q.queryKey[0] === 'geo',
  });
  const printed = useRef(false);
  const [printedAt] = useState(() => Date.now());
  const ready = areas.isSuccess && fetching === 0;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
  }, []);
  useEffect(() => {
    if (!ready || printed.current) return;
    const timer = setTimeout(() => {
      printed.current = true;
      window.print();
    }, 600);
    return () => clearTimeout(timer);
  }, [ready]);

  const set = (patch: Partial<AnalyticsSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });
  const where = areas.data
    ? areas.data.scope.level === 'network'
      ? 'Whole network'
      : areas.data.scope.path.map((p) => p.name).join(', ')
    : '';
  const Body = search.tab === 'explore' ? null : TAB_BODY[search.tab];

  return (
    <main className="resibo wide" aria-busy={!ready || undefined}>
      <header>
        <img src="/abotsari-mark.png" alt="" width="40" height="40" />
        <div>
          <h1>{search.title || `${where}, ${span(range)}`}</h1>
          <p>
            Analytics, {TITLE[search.tab]}. {where}, {span(range)}
            {search.compare ? `, against ${span(previous)}` : ''}. Printed{' '}
            {formatTime(printedAt)}.
          </p>
        </div>
      </header>
      {search.table ? (
        <Records
          table={search.table}
          search={search}
          set={set}
          params={params}
        />
      ) : Body ? (
        <Body
          search={search}
          set={set}
          params={params}
          range={range}
          previous={previous}
          areas={areas.data}
          print
        />
      ) : (
        <ExplorePaper search={search} />
      )}
      <footer>
        <p className="note">
          Money kinds are never added together: credit sales are AbotSari&apos;s
          revenue; store fees are the stores&apos; income; COD passes through.
        </p>
        <button
          type="button"
          className="btn sec noprint"
          onClick={() => window.print()}
        >
          Print again
        </button>
      </footer>
    </main>
  );
}
