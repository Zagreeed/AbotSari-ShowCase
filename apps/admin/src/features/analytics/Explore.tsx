import {
  ArrowClockwiseIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CalendarBlankIcon,
  CaretRightIcon,
  ChartDonutIcon,
  CoinsIcon,
  CrosshairIcon,
  FlagIcon,
  FunnelIcon,
  GaugeIcon,
  InfoIcon,
  MapPinAreaIcon,
  MapTrifoldIcon,
  MinusIcon,
  PackageIcon,
  RankingIcon,
  StorefrontIcon,
  TableIcon,
  UsersIcon,
  UsersThreeIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';

import { Donut, Spark } from '@/components/charts';
import { IconTile, PriceTag, Skeleton, type Tone } from '@/components/kit';
import { Storefront } from '@/components/Storefront';
import { cx } from '@/lib/cx';
import { streetsQuery } from '@/lib/geo';
import {
  eachDay,
  formatCount,
  formatDay,
  formatPeso,
  percentChange,
  plural,
} from '@/lib/format';

import {
  breaksFor,
  CHILD_NOUN,
  ExploreMap,
  legendLabels,
  type Metric,
  shade,
  storeStatus,
} from './ExploreMap';
import { FindingCard, FindingsStrip } from './Findings';
import type {
  AnalyticsSearch,
  AreasData,
  BookingsData,
  FindingKey,
  FindingsData,
  Level,
  Range,
} from './scope';

const LEVEL_WORD: Record<string, string> = {
  network: 'Network',
  region: 'Region',
  province: 'Province',
  city: 'City or town',
  barangay: 'Barangay',
};
const METRICS: [Metric, string, Icon][] = [
  ['stores', 'Stores', StorefrontIcon],
  ['bookings', 'Bookings', PackageIcon],
  ['shoppers', 'Shoppers who booked', UsersIcon],
  ['ratio', 'Shoppers per store', UsersThreeIcon],
];

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
const NOT_LOADED = <b className="sub">Not loaded</b>;

export function Delta({ now, before }: { now: number; before: number }) {
  const change = percentChange(now, before);
  if (change === null) return null;
  const dir = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  const Glyph =
    dir === 'up' ? ArrowUpIcon : dir === 'down' ? ArrowDownIcon : MinusIcon;
  return (
    <span className={`dl ${dir}`} title="Against the period before">
      <Glyph size={12} weight="bold" aria-hidden="true" />
      {Math.abs(change)}%
      <span className="vh">
        {' '}
        {dir === 'up' ? 'more' : dir === 'down' ? 'fewer' : 'the same'} than the
        period before
      </span>
    </span>
  );
}

function Stat({
  icon,
  tone,
  label,
  value,
  sub,
  onOpen,
}: {
  icon: Icon;
  tone: Tone;
  label: string;
  value: React.ReactNode;
  sub?: string;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="stat"
      onClick={onOpen}
      title={`${label}${sub ? `: ${sub}` : ''}. Opens its tab with these filters.`}
    >
      <IconTile icon={icon} tone={tone} size="sm" />
      <b>{value}</b>
      <span className="sl">
        {label}
        {sub ? `, ${sub}` : ''}
      </span>
    </button>
  );
}

function Retry({ query }: { query: UseQueryResult }) {
  return (
    <button
      type="button"
      className="btn sec sm"
      onClick={() => void query.refetch()}
    >
      <ArrowClockwiseIcon size={16} aria-hidden="true" />
      Retry
    </button>
  );
}

export function Explore({
  search,
  set,
  range,
  areas,
  bookings,
  findings,
  onFinding,
}: {
  search: AnalyticsSearch;
  set: (patch: Partial<AnalyticsSearch>) => void;
  range: Range;
  areas: UseQueryResult<AreasData>;
  bookings: UseQueryResult<BookingsData>;
  findings: UseQueryResult<FindingsData>;
  onFinding: (key: FindingKey) => void;
}) {
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const [announce, setAnnounce] = useState('');
  const drilled = useRef(false);
  const a = areas.data;
  // The map joins areas and bookings by place code: while either still shows the last place (a drill
  // in flight), the booking figures wait rather than paint one place's numbers on another's shapes.
  const b =
    areas.isPlaceholderData || bookings.isPlaceholderData
      ? undefined
      : bookings.data;
  const bk: 'ok' | 'err' | 'empty' =
    bookings.isError && !b ? 'err' : b && b.total === 0 ? 'empty' : 'ok';
  const filtered = Boolean(search.stores);
  const placeKey = `${search.level ?? ''}${search.area ?? ''}`;

  // After a drill (flown, or instant under reduced motion), focus moves to the map heading and the new place is said.
  useEffect(() => {
    if (
      !drilled.current ||
      !a ||
      `${a.scope.level === 'network' ? '' : a.scope.level}${a.scope.code ?? ''}` !==
        placeKey
    )
      return;
    drilled.current = false;
    // preventScroll: a plain focus() scrolls the heading into view and throws the page back up off the map.
    heading.current?.focus({ preventScroll: true });
    setAnnounce(
      `Showing ${a.scope.level === 'network' ? 'the Philippines' : a.scope.name}, by ${CHILD_NOUN[a.child_level]![0]}. ${plural(a.totals.stores, 'store')}.`,
    );
  }, [a, placeKey]);

  const go = (level?: Level, area?: string) => {
    drilled.current = true;
    set({ level, area });
  };

  if (!a) {
    return areas.isError ? (
      <div className="notice n-bad" role="alert">
        <WarningIcon size={18} aria-hidden="true" />
        <div>
          <b>The map didn&apos;t load</b>
          <p>{areas.error?.message}</p>
        </div>
        <div className="acts">
          <Retry query={areas} />
        </div>
      </div>
    ) : (
      <div className="explore" aria-busy="true">
        <section className="card mapcard">
          <Skeleton height={640} radius={0} />
        </section>
        <aside className="stack">
          {[220, 150, 190].map((h) => (
            <section key={h} className="card" aria-hidden="true">
              <Skeleton width="50%" height={18} />
              <div className="mt-3.5">
                <Skeleton height={h} />
              </div>
            </section>
          ))}
        </aside>
      </div>
    );
  }

  const network = a.scope.level === 'network';
  const barangay = a.scope.level === 'barangay';
  const path = a.scope.path;
  const parent = path.length > 1 ? path[path.length - 2] : null;
  const title = `${network ? 'Philippines' : a.scope.name}, by ${CHILD_NOUN[a.child_level]![0]}`;
  const space = a.totals.space;
  const used = space.maximum
    ? Math.round(((space.held + space.reserved) / space.maximum) * 100)
    : null;
  const metric = (
    search.metric === 'bookings' && bk === 'err' ? 'stores' : search.metric
  ) as Metric;
  const noBookings =
    bk === 'err'
      ? "Booking figures didn't load"
      : 'No bookings in this period yet';
  const openTab = (tab: AnalyticsSearch['tab']) =>
    set({ tab, table: undefined, page: 1 });
  const openStore = (id: number) =>
    void navigate({ to: '/stores/$storeId', params: { storeId: String(id) } });

  return (
    <>
      {bk === 'err' && (
        <div className="notice n-bad" role="alert">
          <WarningIcon size={18} aria-hidden="true" />
          <div>
            <b>Booking figures didn&apos;t load</b>
            <p>
              Stores and shoppers loaded. Every booking figure on this page
              waits for the retry.
            </p>
          </div>
          <div className="acts">
            <Retry query={bookings} />
          </div>
        </div>
      )}
      {bk === 'empty' && search.period === 'today' && (
        <div className="notice n-neu">
          <CalendarBlankIcon size={18} aria-hidden="true" />
          <div>
            <p>No bookings yet today. Store and shopper figures still show.</p>
          </div>
        </div>
      )}
      <div className="explore">
        <section
          className="card mapcard"
          aria-labelledby="mt"
          aria-busy={areas.isPlaceholderData || undefined}
        >
          <div className="ch">
            <IconTile icon={MapTrifoldIcon} tone="t" size="sm" />
            <div className="grid min-w-0 gap-0.5">
              <h2 id="mt" className="h2" tabIndex={-1} ref={heading}>
                {title}
              </h2>
              <nav className="trail" aria-label="Location path">
                <button
                  type="button"
                  onClick={() => go()}
                  aria-current={network ? 'location' : undefined}
                >
                  Philippines
                </button>
                {path.map((p, i) => (
                  <span key={p.code} className="contents">
                    <CaretRightIcon size={12} aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => go(p.level as Level, p.code)}
                      aria-current={
                        i === path.length - 1 ? 'location' : undefined
                      }
                    >
                      {p.name}
                    </button>
                  </span>
                ))}
              </nav>
            </div>
          </div>
          <div className="mbar">
            {!network && (
              <button
                type="button"
                className="btn sec sm"
                onClick={() =>
                  parent ? go(parent.level as Level, parent.code) : go()
                }
              >
                <ArrowLeftIcon size={14} aria-hidden="true" />
                Up to {parent ? parent.name : 'Philippines'}
              </button>
            )}
            <RadioGroup
              className="seg"
              orientation="horizontal"
              aria-label="Shade areas by"
              value={barangay ? null : metric}
              isDisabled={barangay}
              onChange={(value) => set({ metric: value as Metric })}
            >
              {METRICS.map(([id, label, Glyph]) => (
                <Radio
                  key={id}
                  value={id}
                  isDisabled={id === 'bookings' && bk === 'err'}
                >
                  <Glyph size={15} aria-hidden="true" />
                  {label}
                </Radio>
              ))}
            </RadioGroup>
            {barangay ? (
              <span className="help">
                Store level: each store is drawn on the map.
              </span>
            ) : bk === 'err' ? (
              <span className="help">
                Bookings shading is off: {noBookings.toLowerCase()}.
              </span>
            ) : null}
          </div>
          <div className="wm" role="group" aria-labelledby="wm">
            <span className="wml" id="wm">
              In this selection
            </span>
            {filtered && a.totals.matching_stores === 0 ? (
              <div className="empty">
                <IconTile icon={FunnelIcon} tone="n" />
                <p className="h3">No stores match</p>
                <p>
                  {network ? 'The network' : a.scope.name} has no store with the
                  picked status. Online Shoppers still count:{' '}
                  {formatCount(a.totals.booked_shoppers)} booked here.
                </p>
                <button
                  type="button"
                  className="btn sec sm"
                  onClick={() => set({ stores: undefined })}
                >
                  Clear store filters
                </button>
              </div>
            ) : (
              <>
                <Stat
                  icon={StorefrontIcon}
                  tone="o"
                  label="Stores"
                  value={formatCount(a.totals.matching_stores)}
                  sub={
                    filtered
                      ? 'match the filter'
                      : `${formatCount(a.totals.listed_stores)} listed`
                  }
                  onOpen={() => openTab('stores')}
                />
                <Stat
                  icon={PackageIcon}
                  tone="o"
                  label="Bookings"
                  value={
                    bk === 'err' ? NOT_LOADED : b ? formatCount(b.total) : '–'
                  }
                  sub="in the period"
                  onOpen={() => openTab('bookings')}
                />
                <Stat
                  icon={UsersIcon}
                  tone="t"
                  label="Online Shoppers"
                  value={formatCount(a.totals.booked_shoppers)}
                  sub="booked here"
                  onOpen={() => openTab('shoppers')}
                />
                <Stat
                  icon={CoinsIcon}
                  tone="a"
                  label="Credit sales"
                  value={formatPeso(a.totals.credit_sales)}
                  sub="platform revenue"
                  onOpen={() => openTab('revenue')}
                />
                <Stat
                  icon={GaugeIcon}
                  tone="t"
                  label="Parcel space used"
                  value={used === null ? 'none' : `${used}%`}
                  onOpen={() => openTab('stores')}
                />
              </>
            )}
          </div>
          <div className="mapsea">
            <ExploreMap
              areas={a}
              bookings={b}
              metric={metric}
              filtered={filtered}
              zoom={search.zoom}
              busy={areas.isPlaceholderData}
              picked={search.area}
              onZoom={(zoom) => set({ zoom })}
              onDrill={go}
              onStore={openStore}
            />
          </div>
          <div className="mkeys">
            <Legend areas={a} metric={metric} filtered={filtered} />
            <MapCredit areas={a} className="help ml-auto" />
            <MapTable areas={a} bookings={b} />
          </div>
        </section>
        <aside
          className="stack"
          aria-label={`${network ? 'Whole network' : a.scope.name} at a glance`}
        >
          <Profile
            areas={a}
            bookings={b}
            bk={bk}
            range={range}
            findings={findings.data?.findings ?? []}
            onFinding={onFinding}
          />
          <Mix bookings={b} bk={bk} used={used} />
          <Leaderboard
            areas={a}
            bookings={b}
            bk={bk}
            rank={search.rank}
            onRank={(rank) => set({ rank })}
            onDrill={go}
            onStore={openStore}
          />
        </aside>
      </div>
      {network && (
        <FindingsStrip
          findings={(findings.data?.findings ?? []).slice(1)}
          onOpen={onFinding}
        />
      )}
      <p className="vh" aria-live="polite">
        {announce}
      </p>
    </>
  );
}

function Legend({
  areas,
  metric,
  filtered,
}: {
  areas: AreasData;
  metric: Metric;
  filtered: boolean;
}) {
  if (areas.scope.level === 'barangay') {
    const key = (state: Parameters<typeof storeStatus>[0], label: string) => (
      <span className="lgi" key={label}>
        <i className={`kdot sd-${storeStatus(state).dot}`} aria-hidden="true" />
        {label}
      </span>
    );
    return (
      <div className="lgd" role="group" aria-label="Store key">
        <span className="lgt">
          {plural(areas.stores.length, 'store')}, one dot each
        </span>
        {key({ listed: true, low_credit: false, near_full: false }, 'Listed')}
        {key(
          { listed: true, low_credit: true, near_full: false },
          'Low on credits',
        )}
        {key({ listed: true, low_credit: false, near_full: true }, 'Near full')}
        {key(
          { listed: false, low_credit: false, near_full: false },
          'Not listed',
        )}
        <span className="help">
          Hover or focus a dot for its name and figures.
        </span>
      </div>
    );
  }
  const m = filtered ? 'stores' : metric;
  const noun = CHILD_NOUN[areas.child_level]![0];
  const title = filtered
    ? `Stores matching the store filter, per ${noun}`
    : {
        stores: `Stores per ${noun}`,
        bookings: `Bookings per ${noun}`,
        shoppers: `Online Shoppers who booked, per ${noun}`,
        ratio: `Online Shoppers who booked, per store, by ${noun}`,
      }[m];
  return (
    <div className="lgd" role="group" aria-label={`Legend: ${title}`}>
      <span className="lgt">{title}</span>
      <span className="lgi">
        <i className="sw lv0" />
        None yet
      </span>
      {legendLabels(breaksFor(areas.child_level, m)).map((label, i) => (
        <span className="lgi" key={label}>
          <i className={`sw lv${i + 1}`} />
          {label}
        </span>
      ))}
    </div>
  );
}

/** Where the map's data comes from; the street map's OpenStreetMap credit is an ODbL requirement. */
export function MapCredit({
  areas,
  className,
}: {
  areas: AreasData;
  className: string;
}) {
  const streets = useQuery({
    ...streetsQuery(String(areas.scope.code ?? '')),
    enabled: areas.scope.level === 'barangay',
  });
  return (
    <span className={className}>
      {areas.scope.level === 'barangay' && streets.data && (
        <>
          Streets ©{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
          >
            OpenStreetMap contributors
          </a>
          .{' '}
        </>
      )}
      Boundaries: OCHA COD-AB, NAMRIA and PSA, via
      faeldon/philippines-json-maps.
    </span>
  );
}

/** The map's figures as a table, for screen readers and quick scanning. */
function MapTable({
  areas,
  bookings,
}: {
  areas: AreasData;
  bookings: BookingsData | undefined;
}) {
  const byArea = bookings?.by_area ?? {};
  return (
    <details className="mtab">
      <summary>
        <TableIcon size={16} aria-hidden="true" />
        View as table
      </summary>
      <div className="mtw">
        {areas.scope.level === 'barangay' ? (
          <table>
            <thead>
              <tr>
                {['Store', 'Status', 'Bookings', 'Credits free'].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {areas.stores.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.name}</th>
                  <td>{storeStatus(s).word}</td>
                  <td>{formatCount(s.bookings)}</td>
                  <td>{formatCount(s.credits_available)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table>
            <thead>
              <tr>
                {[
                  CHILD_NOUN[areas.child_level]![0].replace(/^./, (c) =>
                    c.toUpperCase(),
                  ),
                  'Stores',
                  'Bookings',
                  'Online Shoppers who booked',
                  'Shoppers per store',
                ].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shade(areas, bookings, 'stores', false)
                .filter((c) => c.data)
                .sort(
                  (x, y) =>
                    y.stores - x.stores ||
                    y.booked_shoppers - x.booked_shoppers,
                )
                .map((c) => (
                  <tr key={c.code}>
                    <th scope="row">{c.name}</th>
                    <td>{c.stores ? formatCount(c.stores) : 'none'}</td>
                    <td>
                      {bookings
                        ? formatCount(byArea[c.code]?.bookings ?? 0)
                        : 'not loaded'}
                    </td>
                    <td>{formatCount(c.booked_shoppers)}</td>
                    <td>
                      {c.stores
                        ? formatCount(Math.round(c.booked_shoppers / c.stores))
                        : 'no store'}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </details>
  );
}

function Profile({
  areas,
  bookings,
  bk,
  range,
  findings,
  onFinding,
}: {
  areas: AreasData;
  bookings: BookingsData | undefined;
  bk: 'ok' | 'err' | 'empty';
  range: Range;
  findings: FindingsData['findings'];
  onFinding: (key: FindingKey) => void;
}) {
  const network = areas.scope.level === 'network';
  const days = eachDay(range.from, range.to);
  const perDay = days.map((d) => bookings?.by_day?.[d] ?? 0);
  const peak = Math.max(0, ...perDay);
  const avg = perDay.length
    ? Math.round((perDay.reduce((x, y) => x + y, 0) / perDay.length) * 10) / 10
    : 0;
  const share = (
    icon: Icon,
    label: string,
    part: number | null,
    whole: number,
    value: string,
  ) => (
    <div className="pfr" key={label}>
      {(() => {
        const Glyph = icon;
        return <Glyph size={16} aria-hidden="true" />;
      })()}
      <span className="pl">
        <span>{label}</span>
        <small className="sub">{value}</small>
      </span>
      {part === null ? (
        <b className="sub nl">Not loaded</b>
      ) : (
        <>
          <span className="gbar" aria-hidden="true">
            <i
              style={{ width: `${Math.max(part ? 2 : 0, pct(part, whole))}%` }}
            />
          </span>
          <b>{pct(part, whole)}%</b>
        </>
      )}
    </div>
  );
  return (
    <section className="card prof" aria-labelledby="pf">
      <div className="dh">
        <IconTile icon={MapPinAreaIcon} tone="t" size="sm" />
        <div>
          <h2 id="pf" className="h2">
            {network ? 'Whole network' : areas.scope.name}
          </h2>
          <PriceTag kind="ok" icon={FlagIcon}>
            {LEVEL_WORD[areas.scope.level]}
          </PriceTag>
        </div>
      </div>
      {network && (
        <p className="help">
          <CrosshairIcon size={14} aria-hidden="true" /> Open any area to see it
          here.
        </p>
      )}
      <div className="pspark">
        <div className="flex justify-between">
          <span className="lbl">Bookings per day</span>
          <span className="pv">
            {bk === 'err' ? (
              'Not loaded'
            ) : (
              <>
                Peak <b>{formatCount(peak)}</b> Avg <b>{avg}</b>
              </>
            )}
          </span>
        </div>
        {bk === 'err' ? (
          <p className="help">Booking figures didn&apos;t load. Retry above.</p>
        ) : (
          <>
            <Spark
              values={perDay}
              color="var(--color-teal)"
              label={`Bookings per day in ${network ? 'the whole network' : areas.scope.name}`}
            />
            <div className="axis">
              <span>{formatDay(range.from)}</span>
              <span>{formatDay(range.to)}</span>
            </div>
          </>
        )}
      </div>
      {network ? (
        findings[0] && bk !== 'empty' ? (
          <>
            <div className="lbh">
              <span>Biggest change</span>
            </div>
            <FindingCard
              finding={findings[0]}
              onOpen={() => onFinding(findings[0]!.key as FindingKey)}
            />
          </>
        ) : null
      ) : (
        <>
          <div className="lbh">
            <span>Share of the network</span>
          </div>
          {share(
            StorefrontIcon,
            'Stores',
            areas.totals.matching_stores,
            areas.network.stores,
            plural(areas.totals.matching_stores, 'store'),
          )}
          {share(
            PackageIcon,
            'Bookings',
            bk === 'err' || !bookings ? null : bookings.total,
            bookings?.network_total ?? 0,
            bookings ? plural(bookings.total, 'booking') : 'not loaded',
          )}
          {share(
            UsersIcon,
            'Shoppers who booked',
            areas.totals.booked_shoppers,
            areas.network.booked_shoppers,
            formatCount(areas.totals.booked_shoppers),
          )}
          {share(
            CoinsIcon,
            'Credit sales',
            Number(areas.totals.credit_sales),
            Number(areas.network.credit_sales),
            formatPeso(areas.totals.credit_sales),
          )}
        </>
      )}
    </section>
  );
}

function Mix({
  bookings,
  bk,
  used,
}: {
  bookings: BookingsData | undefined;
  bk: 'ok' | 'err' | 'empty';
  used: number | null;
}) {
  const t = bookings?.by_type ?? {};
  const parts = [
    { color: 'var(--color-bt-w)', value: t.walk_in ?? 0, label: 'Walk-In' },
    {
      color: 'var(--color-bt-p)',
      value: t.pre_scheduled ?? 0,
      label: 'Pre-Scheduled',
      hat: true,
    },
    { color: 'var(--color-bt-o)', value: t.on_demand ?? 0, label: 'On-Demand' },
  ];
  const funnel = bookings?.funnel;
  const done =
    funnel && funnel.requested ? pct(funnel.picked_up, funnel.requested) : null;
  return (
    <section className="card" aria-labelledby="mx">
      <div className="dh">
        <IconTile icon={ChartDonutIcon} tone="o" size="sm" />
        <h2 id="mx" className="h2">
          Booking mix and health
        </h2>
      </div>
      {bk === 'err' ? (
        <p className="help">
          Booking figures didn&apos;t load, so the mix isn&apos;t shown. Retry
          above.
        </p>
      ) : !bookings ? (
        <Skeleton height={104} />
      ) : bk === 'empty' ? (
        <p className="help">No bookings in this selection yet.</p>
      ) : (
        <div className="mixb">
          <Donut
            parts={parts}
            total={formatCount(bookings.total)}
            label={`Booking mix: ${parts.map((p) => `${p.label} ${p.value}`).join(', ')}`}
          />
          <div className="legend col">
            {parts.map((p) => (
              <span
                key={p.label}
                className={cx(p.hat && 'hat')}
                style={{ '--c': p.color } as React.CSSProperties}
              >
                {p.label} <b>{formatCount(p.value)}</b>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="health">
        <div className="hl">
          <span className="lbl">Parcel space</span>
          <span className="gbar" aria-hidden="true">
            <i style={{ width: `${used ?? 0}%` }} />
          </span>
          <b>{used === null ? 'none' : `${used}%`}</b>
        </div>
        <div className="hl">
          <span className="lbl">Picked up</span>
          {bk === 'err' ? (
            <>
              <span />
              <b className="sub">Not loaded</b>
            </>
          ) : done === null ? (
            <>
              <span />
              <b className="sub">None yet</b>
            </>
          ) : (
            <>
              <span className="gbar ok" aria-hidden="true">
                <i style={{ width: `${done}%` }} />
              </span>
              <b>{done}%</b>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Leaderboard({
  areas,
  bookings,
  bk,
  rank,
  onRank,
  onDrill,
  onStore,
}: {
  areas: AreasData;
  bookings: BookingsData | undefined;
  bk: 'ok' | 'err' | 'empty';
  rank: 'areas' | 'stores';
  onRank: (rank: 'areas' | 'stores') => void;
  onDrill: (level: Level, code: string) => void;
  onStore: (id: number) => void;
}) {
  const barangay = areas.scope.level === 'barangay';
  const byStores = bk === 'err' || !bookings;
  const mode = barangay ? 'stores' : rank;
  const noun = CHILD_NOUN[areas.child_level]!;
  const rows =
    mode === 'areas'
      ? areas.children
          .map((c) => ({
            key: c.code,
            name: c.name,
            sub: undefined as string | undefined,
            value: byStores
              ? c.stores
              : (bookings?.by_area?.[c.code]?.bookings ?? 0),
            before: bookings?.by_area?.[c.code]?.previous ?? 0,
            open: () => onDrill(areas.child_level as Level, c.code),
            store: false,
          }))
          .filter((r) => r.value > 0)
          .sort((x, y) => y.value - x.value)
      : barangay
        ? areas.stores
            .map((s) => ({
              key: String(s.id),
              name: s.name,
              sub: storeStatus(s).word,
              value: s.bookings,
              before: bookings?.by_area?.[String(s.id)]?.previous ?? 0,
              open: () => onStore(s.id),
              store: true,
            }))
            .sort((x, y) => y.value - x.value)
        : (bookings?.top_stores ?? []).map((s) => ({
            key: String(s.id),
            name: s.name,
            sub: s.barangay ?? undefined,
            value: s.bookings,
            before: s.previous_bookings,
            open: () => onStore(s.id),
            store: true,
          }));
  const max = Math.max(1, ...rows.map((r) => r.value));
  const empty = areas.children.filter((c) => !c.stores).length;
  return (
    <section className="card" aria-labelledby="lb">
      <div className="dh">
        <IconTile icon={RankingIcon} tone="a" size="sm" />
        <h2 id="lb" className="h2">
          Leaderboard
        </h2>
        {!barangay && (
          <RadioGroup
            className="seg sm"
            orientation="horizontal"
            aria-label="Rank"
            value={rank}
            onChange={(v) => onRank(v as 'areas' | 'stores')}
          >
            <Radio value="areas">
              {noun[1].replace(/^./, (c) => c.toUpperCase())}
            </Radio>
            <Radio value="stores">Stores</Radio>
          </RadioGroup>
        )}
      </div>
      <div className="lbh">
        <span>
          {mode === 'areas'
            ? noun[0].replace(/^./, (c) => c.toUpperCase())
            : barangay
              ? 'Stores here'
              : 'Store'}
        </span>
        <span>
          {mode === 'areas' && byStores ? 'Stores' : 'Bookings, vs before'}
        </span>
      </div>
      {mode === 'stores' && byStores && !barangay ? (
        <p className="help">
          Booking figures didn&apos;t load, so stores can&apos;t be ranked.
          Retry above.
        </p>
      ) : !rows.length ? (
        <p className="help">Nothing to rank in this selection yet.</p>
      ) : (
        <ol className="lbl-list">
          {rows.slice(0, 5).map((r, i) => (
            <li key={r.key}>
              <button type="button" className="lbx" onClick={r.open}>
                <span className="rk">{i + 1}</span>
                {r.store && <Storefront seed={Number(r.key)} width={30} />}
                <span className="ln">
                  <b>{r.name}</b>
                  {r.sub ? (
                    <small className="sub">{r.sub}</small>
                  ) : (
                    <span className="lt" aria-hidden="true">
                      <i
                        style={{
                          width: `${Math.max(3, (r.value / max) * 100)}%`,
                        }}
                      />
                    </span>
                  )}
                </span>
                <span className="lv">
                  <b>{formatCount(r.value)}</b>
                  {!byStores && <Delta now={r.value} before={r.before} />}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {mode === 'areas' && byStores && (
        <p className="help mt-2">
          {bk === 'err' ? "Booking figures didn't load" : 'No bookings yet'}, so
          areas are ranked by stores.
        </p>
      )}
      {mode === 'areas' && empty > 0 && (
        <p className="help mt-2">
          <InfoIcon size={14} aria-hidden="true" />{' '}
          {plural(empty, noun[0], noun[1])} {empty === 1 ? 'has' : 'have'} no
          stores yet.
        </p>
      )}
    </section>
  );
}
