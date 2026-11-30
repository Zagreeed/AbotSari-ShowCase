import {
  ArrowRightIcon,
  ArrowsClockwiseIcon,
  CheckCircleIcon,
  CoinsIcon,
  EyeIcon,
  EyeSlashIcon,
  FlagIcon,
  GaugeIcon,
  HandCoinsIcon,
  InfoIcon,
  LightbulbIcon,
  PackageIcon,
  StarIcon,
  StorefrontIcon,
  TagIcon,
  TrayIcon,
  UserCircleIcon,
  UserPlusIcon,
  UsersThreeIcon,
  WalletIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { CSSProperties, ReactNode } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';

import { TYPE_LABEL } from '@/components/booking';
import { type Series, Spark, StackedColumns } from '@/components/charts';
import { PinButton } from '@/features/reports/PinButton';
import { IconTile, Skeleton, type Tone } from '@/components/kit';
import { Storefront } from '@/components/Storefront';
import { cx } from '@/lib/cx';
import { planColor } from '@/lib/plans';
import {
  eachDay,
  formatCount,
  formatDay,
  formatPeso,
  percentChange,
  plural,
} from '@/lib/format';

import {
  accountCountsQuery,
  type AnalyticsSearch,
  type AreasData,
  bookingsQuery,
  moneyQuery,
  type Plan,
  plansQuery,
  type Range,
  ratingsQuery,
  type ScopeParams,
  shoppersOverviewQuery,
  spaceQuery,
  type Table,
} from './scope';

type Set = (patch: Partial<AnalyticsSearch>) => void;
export type TabProps = {
  search: AnalyticsSearch;
  set: Set;
  params: ScopeParams;
  range: Range;
  previous: Range;
  areas: AreasData | undefined;
  print?: boolean;
};

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const TYPE_SERIES = [
  { key: 'walk_in', color: 'var(--color-bt-w)' },
  { key: 'pre_scheduled', color: 'var(--color-bt-p)', hatch: true },
  { key: 'on_demand', color: 'var(--color-bt-o)' },
] as const;
/** Shoppers per store: one decimal under 10, so small places don't all read 1. */
const perStore = (n: number) =>
  n < 10 ? (Math.round(n * 10) / 10).toString() : formatCount(Math.round(n));
const pctOf = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : 0;
const peso = (cents: number) => formatPeso(cents / 100);
const toCents = (amount: string | number) => Math.round(Number(amount) * 100);

function Desk({
  id,
  icon,
  tone,
  title,
  extra,
  className,
  children,
}: {
  id: string;
  icon: Icon;
  tone: Tone;
  title: string;
  extra?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cx('card', className)} aria-labelledby={id}>
      <div className="dh">
        <IconTile icon={icon} tone={tone} size="sm" />
        <h2 id={id} className="h2">
          {title}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

export function ChangeTag({
  now,
  before,
  unit,
}: {
  now: number;
  before: number;
  unit?: string;
}) {
  const change = percentChange(now, before);
  if (change === null)
    return <span className="delta flat">New against the period before</span>;
  const diff = now - before;
  return (
    <span className={cx('delta', diff < 0 && 'down', diff === 0 && 'flat')}>
      {unit
        ? `${formatCount(Math.abs(diff))} ${diff < 0 ? 'fewer' : 'more'} ${unit}`
        : `${Math.abs(change)}% ${diff < 0 ? 'down' : 'up'}`}{' '}
      on the period before
    </span>
  );
}

/** The Chart/Table switch on a hero desk: Table opens the tab's records under the same filters. */
function ViewSwitch({ table, set }: { table: Table; set: Set }) {
  return (
    <RadioGroup
      className="tview"
      orientation="horizontal"
      aria-label="Show as"
      value="chart"
      onChange={(v) => v === 'table' && set({ table, page: 1 })}
    >
      <Radio value="chart">Chart</Radio>
      <Radio value="table">Table</Radio>
    </RadioGroup>
  );
}

/** The reading beside every hero chart: the figures, what they show, then why it matters and what to do. */
function Reading({
  figs,
  shows,
  matters,
  todo,
  pin,
}: {
  figs: [string, string][];
  shows: ReactNode;
  matters: string;
  todo: ReactNode[];
  /** Pin to report: this chapter with the filters on screen. Left off the printed page. */
  pin?: { section: string; chapter: string; params: ScopeParams };
}) {
  return (
    <section className="card reading" aria-labelledby="rd">
      <div className="dh">
        <IconTile icon={LightbulbIcon} tone="a" size="sm" />
        <h2 id="rd" className="h2">
          Reading
        </h2>
        {pin && <PinButton {...pin} />}
      </div>
      <div className="kpis">
        {figs.map(([v, l]) => (
          <div key={l} className="k">
            <b>{v}</b>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <p className="read">{shows}</p>
      <details className="explain">
        <summary>
          <EyeIcon size={14} aria-hidden="true" />
          Why it matters and what to do
        </summary>
        <h3>Why it matters</h3>
        <p>{matters}</p>
        <h3>What you can do</h3>
        <ul>
          {todo.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Failed({ query, what }: { query: UseQueryResult; what: string }) {
  return (
    <div className="notice n-bad" role="alert">
      <WarningIcon size={18} aria-hidden="true" />
      <div>
        <b>{what} didn&apos;t load</b>
        <p>{query.error?.message}</p>
      </div>
      <div className="acts">
        <button
          type="button"
          className="btn sec sm"
          onClick={() => void query.refetch()}
        >
          Retry
        </button>
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="an5" aria-busy="true">
      <div className="an-hero">
        <section className="card">
          <Skeleton width="40%" height={18} />
          <div className="mt-4">
            <Skeleton height={240} />
          </div>
        </section>
        <section className="card">
          <Skeleton height={300} />
        </section>
      </div>
      <section className="card">
        <Skeleton height={160} />
      </section>
    </div>
  );
}

const dayLabels = (range: Range) => eachDay(range.from, range.to);

/* REVENUE */
export function RevenueTab({ set, params, range, print }: TabProps) {
  const money = useQuery(moneyQuery(params));
  const plans = useQuery(plansQuery);
  const m = money.data;
  if (money.isError && !m) return <Failed query={money} what="Money figures" />;
  if (!m) return <Loading />;
  const days = dayLabels(range);
  const priced = [...(plans.data ?? [])].sort(
    (a, b) => Number(a.price) - Number(b.price),
  );
  const colorOf = (code: string) => planColor(priced, code);
  const sold = m.credit_sales.by_plan;
  const codes = [
    ...new Set([
      ...priced
        .map((p) => p.code)
        .filter((c) => sold.some((s) => s.code === c)),
      ...sold.map((s) => s.code),
    ]),
  ];
  const series: Series[] = codes.map((code) => ({
    key: code,
    label: sold.find((s) => s.code === code)?.name ?? code,
    color: colorOf(code),
    values: days.map((d) =>
      Number(
        (
          m.credit_sales.by_day_by_plan as Record<
            string,
            Record<string, string>
          >
        )[d]?.[code] ?? 0,
      ),
    ),
  }));
  const total = toCents(m.credit_sales.total);
  const top = sold[0];
  const owed = m.deferred_cod;
  const late = toCents(owed.overdue) + toCents(owed.defaulted);
  const sparkOf = (byDay: Record<string, string>) =>
    days.map((d) => Number(byDay[d] ?? 0));

  return (
    <div className="an5">
      <div className="an-hero">
        <section className="card an-main" aria-labelledby="cs">
          <div className="dh">
            <IconTile icon={CoinsIcon} tone="o" size="sm" />
            <h2 id="cs" className="h2">
              Credit sales per day, by plan
            </h2>
            <span className="sp" />
            {!print && <ViewSwitch table="transactions" set={set} />}
          </div>
          <div className="figrow">
            <div className="fig">
              <b>{formatPeso(m.credit_sales.total)}</b>
              <ChangeTag
                now={total}
                before={toCents(m.credit_sales.previous_total)}
              />
            </div>
            <span className="sub">
              {plural(m.credit_sales.purchases, 'purchase')} through PayMongo
            </span>
          </div>
          {series.length ? (
            <StackedColumns
              labels={days.map(formatDay)}
              series={series}
              format={(v) => formatPeso(v)}
              label={`Credit sales per day by plan, ${formatDay(range.from)} to ${formatDay(range.to)}: ${formatPeso(m.credit_sales.total)} in all (${sold.map((s) => `${s.name} ${formatPeso(s.total)}`).join(', ')})`}
            />
          ) : (
            <p className="empty">No credit sales in this period.</p>
          )}
          <div className="legend">
            {sold.map((s) => (
              <span
                key={s.code}
                style={{ '--c': colorOf(s.code) } as CSSProperties}
              >
                {s.name} <b>{formatPeso(s.total)}</b>
              </span>
            ))}
          </div>
        </section>
        <Reading
          pin={
            print
              ? undefined
              : { section: 'money_flows', chapter: 'Money by day', params }
          }
          figs={[
            [formatPeso(m.credit_sales.total), 'credit sales'],
            [formatCount(m.credit_sales.purchases), 'purchases'],
            [
              m.credit_sales.purchases
                ? peso(total / m.credit_sales.purchases)
                : '₱0',
              'average purchase',
            ],
            [top?.name ?? 'None', 'most revenue'],
          ]}
          shows={
            top ? (
              <>
                Credit sales are AbotSari&apos;s revenue: stores buy parcel
                credits through PayMongo. <b>{top.name}</b> brings{' '}
                <b>{Math.round(pctOf(toCents(top.total), total))}%</b> of it
                from <b>{plural(top.purchases, 'purchase')}</b>.
              </>
            ) : (
              'Credit sales are AbotSari’s revenue: stores buy parcel credits through PayMongo. None were confirmed in this period.'
            )
          }
          matters="Credits are what stores spend to accept parcels. Falling credit sales usually mean stores are quiet or running on welcome credits, before bookings show it."
          todo={[
            <>
              Check stores low on credits in{' '}
              <Link
                to="/stores"
                search={{ filter: 'low_credit' }}
                className="lnk"
              >
                Stores
              </Link>
              .
            </>,
            late > 0 ? (
              <>Chase the {peso(late)} of Deferred COD past due or defaulted.</>
            ) : (
              <>No Deferred COD is past due.</>
            ),
            <>
              Compare plan prices against what sells in Which plans sell, below.
            </>,
          ]}
        />
      </div>

      <Desk
        id="wp"
        icon={TagIcon}
        tone="o"
        title="Which plans sell"
        className="an-wide"
        extra={
          <span className="sub hsub">
            {formatDay(range.from)} to {formatDay(range.to)}, follows the period
            filter
          </span>
        }
      >
        {total > 0 && (
          <div
            className="share"
            role="img"
            aria-label={`Share of credit sales: ${sold.map((s) => `${s.name} ${Math.round(pctOf(toCents(s.total), total))}%`).join(', ')}`}
          >
            {sold.map((s) => (
              <i
                key={s.code}
                style={
                  {
                    flex: toCents(s.total),
                    '--c': colorOf(s.code),
                  } as CSSProperties
                }
              >
                <span>
                  {s.name} {Math.round(pctOf(toCents(s.total), total))}%
                </span>
              </i>
            ))}
          </div>
        )}
        <div className="ptags">
          {(priced.length
            ? priced
            : sold.map(
                (s) =>
                  ({
                    code: s.code,
                    name: s.name,
                    price: '0',
                    parcel_credits: 0,
                    is_active: true,
                  }) as unknown as Plan,
              )
          ).map((p) => {
            const s = sold.find((x) => x.code === p.code);
            const off = !p.is_active;
            if (off && !s) {
              return (
                <div
                  key={p.code}
                  className="ptag off"
                  aria-label={`${p.name}, not offered`}
                >
                  <span className="ph">
                    <b>{p.name}</b>
                    <small>
                      {plural(p.parcel_credits, 'credit')},{' '}
                      {formatPeso(p.price)}
                    </small>
                  </span>
                  <span className="pv">
                    <b>Not offered</b>
                    <small>Hangs greyed on the rack</small>
                  </span>
                </div>
              );
            }
            return (
              <div
                key={p.code}
                className="ptag"
                style={{ '--c': colorOf(p.code) } as CSSProperties}
              >
                <span className="ph">
                  <b>{p.name}</b>
                  <small>
                    {plural(p.parcel_credits, 'credit')}, {formatPeso(p.price)}
                    {off ? ', not offered now' : ''}
                  </small>
                </span>
                <span className="pv">
                  <b>{formatPeso(s?.total ?? 0)}</b>
                  <small>
                    {Math.round(pctOf(toCents(s?.total ?? 0), total))}% of
                    credit sales
                  </small>
                </span>
                <span className="pf">
                  <span>
                    <b>{formatCount(s?.purchases ?? 0)}</b> sold
                  </span>
                  {p.parcel_credits > 0 && (
                    <span>
                      <b>{peso(toCents(p.price) / p.parcel_credits)}</b> a
                      credit
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </Desk>

      <section className="moneyrow" aria-labelledby="wm2">
        <div className="railh">
          <h2 id="wm2" className="h2">
            Whose money it is
          </h2>
          <span className="sub">
            Four kinds of money, four receipts. They are never added together.
          </span>
        </div>
        <div className="slips">
          <Slip
            icon={CoinsIcon}
            tone="o"
            title="AbotSari's revenue"
            amount={formatPeso(m.credit_sales.total)}
            sub="credit sales to stores"
            foot={
              <>
                <CheckCircleIcon size={14} aria-hidden="true" />
                The only money AbotSari keeps
              </>
            }
            className="own"
          >
            <Spark
              values={sparkOf(m.credit_sales.by_day as Record<string, string>)}
              color="var(--color-act)"
              label="AbotSari credit sales per day"
            />
          </Slip>
          <Slip
            icon={StorefrontIcon}
            tone="t"
            title="Stores' income"
            amount={formatPeso(m.store_fees.total)}
            sub="service and COD conversion fees"
            foot={
              <>
                <ArrowRightIcon size={14} aria-hidden="true" />
                Stores keep all of it
              </>
            }
          >
            <Spark
              values={sparkOf(m.store_fees.by_day as Record<string, string>)}
              color="var(--color-teal)"
              label="Store fees per day"
            />
          </Slip>
          <Slip
            icon={HandCoinsIcon}
            tone="n"
            title="Passing through"
            amount={formatPeso(m.cod_handled.total)}
            sub={`COD paid to couriers, ${plural(m.cod_handled.parcels, 'parcel')}`}
            foot={
              <>
                <InfoIcon size={14} aria-hidden="true" />
                Not income for anyone here
              </>
            }
          >
            <Spark
              values={sparkOf(m.cod_handled.by_day as Record<string, string>)}
              color="var(--color-sub)"
              label="COD paid to couriers per day"
            />
          </Slip>
          <Slip
            icon={WalletIcon}
            tone="a"
            title="Still owed to stores"
            amount={peso(toCents(owed.not_yet_due) + late)}
            sub="Deferred COD due from shoppers, as of now"
            className="warn"
            foot={
              owed.shoppers_late ? (
                <Link
                  to="/shoppers"
                  search={{ filter: 'cod_overdue' }}
                  className="lnk"
                >
                  <ArrowRightIcon size={14} aria-hidden="true" />
                  {plural(owed.shoppers_late, 'shopper')} late
                </Link>
              ) : (
                <>No shopper is late</>
              )
            }
          >
            {toCents(owed.not_yet_due) + late > 0 && (
              <div
                className="owed"
                role="img"
                aria-label={`Deferred COD: ${formatPeso(owed.not_yet_due)} not yet due, ${peso(late)} past due or defaulted`}
              >
                <i style={{ flex: toCents(owed.not_yet_due) }} />
                <i className="late" style={{ flex: late }} />
              </div>
            )}
            <div className="owl">
              <span>
                <i />
                Not yet due <b>{formatPeso(owed.not_yet_due)}</b>
              </span>
              <span>
                <i className="late" />
                Past due <b>{formatPeso(owed.overdue)}</b>
              </span>
              <span>
                <i className="late" />
                Defaulted <b>{formatPeso(owed.defaulted)}</b>
              </span>
            </div>
          </Slip>
        </div>
        <p className="help">
          Passing through counts courier payments by the day they were made. COD
          from before courier records were kept is not included.
        </p>
      </section>
    </div>
  );
}

function Slip({
  icon,
  tone,
  title,
  amount,
  sub,
  foot,
  className,
  children,
}: {
  icon: Icon;
  tone: Tone;
  title: string;
  amount: string;
  sub: string;
  foot: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <article className={cx('slip', className)}>
      <div className="sh2">
        <IconTile icon={icon} tone={tone} size="sm" />
        <h3>{title}</h3>
      </div>
      <b className="amt">{amount}</b>
      <span className="sub">{sub}</span>
      {children}
      <div className="sf2">{foot}</div>
    </article>
  );
}

/* BOOKINGS */
export function BookingsTab({
  search,
  set,
  params,
  range,
  previous,
  print,
}: TabProps) {
  const bookings = useQuery(bookingsQuery(params));
  const b = bookings.data;
  if (bookings.isError && !b)
    return <Failed query={bookings} what="Booking figures" />;
  if (!b) return <Loading />;
  const days = dayLabels(range);
  const before = dayLabels(previous);
  const byDayByType = b.by_day_by_type as Record<
    string,
    Record<string, number>
  >;
  const series: Series[] = TYPE_SERIES.map((t) => ({
    ...t,
    label: TYPE_LABEL[t.key]!,
    values: days.map((d) => byDayByType[d]?.[t.key] ?? 0),
  }));
  const f = b.funnel;
  const week = b.by_weekday_by_type;
  const weekTotals = week.map((w) => w.walk_in + w.pre_scheduled + w.on_demand);
  const busiest = weekTotals.some(Boolean)
    ? weekTotals.indexOf(Math.max(...weekTotals))
    : -1;
  const weekTotal = weekTotals.reduce((x, y) => x + y, 0);
  const types = b.by_type as Record<string, number>;
  const prevTypes = b.previous_by_type as Record<string, number>;
  const fastest = TYPE_SERIES.map((t) => ({
    key: t.key,
    change: percentChange(types[t.key] ?? 0, prevTypes[t.key] ?? 0),
  }))
    .filter((t) => t.change !== null)
    .sort((x, y) => (y.change ?? 0) - (x.change ?? 0))[0];
  const stage = (
    label: string,
    value: number,
    drop: ReactNode,
    tone: 'wait' | 'neu' | 'ok' | '',
    last?: boolean,
  ) => (
    <div className={cx('fst', last && 'last')} key={label}>
      <div className="fcol" aria-hidden="true">
        <i style={{ height: `${Math.max(4, pctOf(value, f.requested))}%` }} />
      </div>
      <b>{formatCount(value)}</b>
      <span>{label}</span>
      <small>{pctOf(value, f.requested)}% of requests</small>
      {drop && <span className={`fdrop3 p-${tone}`}>{drop}</span>}
    </div>
  );

  return (
    <div className="an5">
      <div className="an-hero">
        <section className="card an-main" aria-labelledby="dm">
          <div className="dh">
            <IconTile icon={PackageIcon} tone="o" size="sm" />
            <h2 id="dm" className="h2">
              Bookings per day, by type
            </h2>
            <span className="sp" />
            {!print && <ViewSwitch table="bookings" set={set} />}
          </div>
          <div className="figrow">
            <div className="fig">
              <b>{formatCount(b.total)}</b>
              <ChangeTag
                now={b.total}
                before={b.previous_total}
                unit={search.compare ? 'bookings' : undefined}
              />
            </div>
            <span className="sub">
              bookings made, {Math.round((b.total / days.length) * 10) / 10} a
              day
            </span>
          </div>
          <StackedColumns
            labels={days.map(formatDay)}
            series={series}
            previous={
              search.compare
                ? before.map(
                    (d) =>
                      (b.previous_by_day as Record<string, number>)[d] ?? 0,
                  )
                : undefined
            }
            previousLabel={`${formatDay(previous.from)} to ${formatDay(previous.to)}`}
            format={formatCount}
            label={`Bookings per day by type, ${formatDay(range.from)} to ${formatDay(range.to)}: ${TYPE_SERIES.map((t) => `${TYPE_LABEL[t.key]} ${types[t.key] ?? 0}`).join(', ')}${search.compare ? `, against ${b.previous_total} in the period before` : ''}`}
          />
          <div className="legend">
            {TYPE_SERIES.map((t) => (
              <span
                key={t.key}
                className={cx('hatch' in t && 'hat')}
                style={{ '--c': t.color } as CSSProperties}
              >
                {TYPE_LABEL[t.key]} <b>{formatCount(types[t.key] ?? 0)}</b>
              </span>
            ))}
            {search.compare && (
              <span className="dash">
                {formatDay(previous.from)} to {formatDay(previous.to)},{' '}
                <b>{formatCount(b.previous_total)}</b>
              </span>
            )}
          </div>
        </section>
        <Reading
          pin={
            print
              ? undefined
              : { section: 'booking_demand', chapter: 'Booking demand', params }
          }
          figs={[
            [formatCount(b.total), 'bookings made'],
            [`${pctOf(f.picked_up, f.requested)}%`, 'picked up'],
            [
              busiest >= 0 ? WEEKDAYS[busiest]!.slice(0, 3) : 'None',
              'busiest day',
            ],
            [`${pctOf(f.declined, f.requested)}%`, 'declined'],
          ]}
          shows={
            <>
              Every booking shoppers made each day, split by type.
              {fastest && fastest.change !== null && (
                <>
                  {' '}
                  {TYPE_LABEL[fastest.key]} changed most:{' '}
                  <b>{formatCount(types[fastest.key] ?? 0)}</b>,{' '}
                  {fastest.change >= 0 ? 'up' : 'down'}{' '}
                  <b>{Math.abs(fastest.change)}%</b> on the period before.
                </>
              )}{' '}
              <b>{formatCount(f.picked_up)}</b> were picked up;{' '}
              <b>{formatCount(f.declined)}</b> were declined by the store.
            </>
          }
          matters="On-Demand needs a store to answer quickly and hold space at short notice. Rising On-Demand is the first sign an area needs more stores or more space. Declines and expiries are shoppers who were turned away."
          todo={[
            <>
              Open the{' '}
              <button
                type="button"
                className="lnk"
                onClick={() => set({ tab: 'stores', view: 'space' })}
              >
                Stores
              </button>{' '}
              tab to see which stores are near full.
            </>,
            f.not_answered.expired ? (
              <>
                {plural(f.not_answered.expired, 'request')} expired unanswered:
                check those stores&apos; hours.
              </>
            ) : (
              <>No request expired unanswered.</>
            ),
            busiest >= 0 ? (
              <>
                Expect peaks on {WEEKDAYS[busiest]}: it carries{' '}
                {Math.round(pctOf(weekTotals[busiest]!, weekTotal))}% of
                bookings.
              </>
            ) : (
              <>No weekday pattern yet.</>
            ),
          ]}
        />
      </div>
      <div className="an-row">
        <Desk
          id="fu"
          icon={FlagIcon}
          tone="t"
          title="From request to pickup"
          className="an-span2"
          extra={
            <span className="sub hsub">
              Where each booking made in the period stands now
            </span>
          }
        >
          <div
            className="funnel"
            role="img"
            aria-label={`Requested ${f.requested}, answered ${f.answered}, accepted ${f.accepted}, paid ${f.paid}, picked up ${f.picked_up}, ${f.after_paid.active} still active`}
          >
            {stage('Requested', f.requested, '', '')}
            {stage(
              'Answered',
              f.answered,
              `${formatCount(f.requested - f.answered)} not answered: ${f.not_answered.expired} expired, ${f.not_answered.waiting} still waiting${f.not_answered.other ? `, ${f.not_answered.other} withdrawn` : ''}`,
              'wait',
            )}
            {stage(
              'Accepted',
              f.accepted,
              `${formatCount(f.declined)} declined by the store`,
              'neu',
            )}
            {stage(
              'Paid',
              f.paid,
              `${formatCount(f.accepted - f.paid)} unpaid: ${f.unpaid.cancelled} cancelled or lapsed, ${f.unpaid.waiting_payment} waiting payment`,
              'wait',
            )}
            {stage(
              'Picked up',
              f.picked_up,
              `${formatCount(f.after_paid.active)} still active, parcels in custody${f.after_paid.not_picked_up ? `; ${f.after_paid.not_picked_up} paid but not picked up` : ''}`,
              'ok',
              true,
            )}
          </div>
          <p className="help">
            Cancelled includes bookings whose payment deadline passed. Expired
            means nobody answered an On-Demand request, or a Walk-In QR lapsed.
          </p>
        </Desk>
        <Desk
          id="wk"
          icon={CheckCircleIcon}
          tone="o"
          title="Busiest days"
          extra={<span className="sub hsub">the period, by weekday</span>}
        >
          <StackedColumns
            labels={WEEKDAYS.map((d) => d.slice(0, 3))}
            series={TYPE_SERIES.map((t) => ({
              ...t,
              label: TYPE_LABEL[t.key]!,
              values: week.map((w) => w[t.key]),
            }))}
            highlight={busiest >= 0 ? busiest : undefined}
            format={formatCount}
            height={170}
            label={`Bookings by weekday: ${WEEKDAYS.map((d, i) => `${d} ${weekTotals[i]}`).join(', ')}.${busiest >= 0 ? ` ${WEEKDAYS[busiest]} is busiest.` : ''}`}
          />
          <p className="help">
            {busiest >= 0
              ? `${WEEKDAYS[busiest]} carries ${Math.round(pctOf(weekTotals[busiest]!, weekTotal))}% of bookings. Plan store hours and space for it.`
              : 'No bookings in this period yet.'}
          </p>
        </Desk>
      </div>
    </div>
  );
}

/* ONLINE SHOPPERS */
export function ShoppersTab({
  range,
  previous,
  areas,
  print,
  params,
}: TabProps) {
  const now = useQuery(shoppersOverviewQuery(range));
  const before = useQuery(shoppersOverviewQuery(previous));
  const counts = useQuery(accountCountsQuery);
  const o = now.data;
  if (now.isError && !o) return <Failed query={now} what="Shopper figures" />;
  if (!o || !areas) return <Loading />;
  const days = dayLabels(range);
  const perDay = days.map(
    (d) => (o.shoppers_by_day as Record<string, number>)[d] ?? 0,
  );
  const avg = areas.totals.listed_stores
    ? areas.totals.booked_shoppers / areas.totals.listed_stores
    : 0;
  const rows = areas.children
    .filter((c) => c.listed_stores > 0)
    .map((c) => ({ ...c, per: c.booked_shoppers / c.listed_stores }))
    .sort((x, y) => y.per - x.per);
  const max = Math.max(avg * 1.4, ...rows.map((r) => r.per), 1);
  const most = rows[0];
  const c = counts.data;
  const noun = areas.child_level === 'store' ? null : areas.child_level;

  return (
    <div className="an5">
      <div className="an-hero">
        <section className="card an-main" aria-labelledby="sg">
          <div className="dh">
            <IconTile icon={UserPlusIcon} tone="t" size="sm" />
            <h2 id="sg" className="h2">
              New Online Shoppers per day
            </h2>
          </div>
          <div className="figrow">
            <div className="fig">
              <b>{formatCount(o.new_shoppers)}</b>
              {before.data && (
                <ChangeTag
                  now={o.new_shoppers}
                  before={before.data.new_shoppers}
                />
              )}
            </div>
            <span className="sub">
              joined in the period, <b>{formatCount(o.shoppers)}</b> registered
              in all
            </span>
          </div>
          <StackedColumns
            labels={days.map(formatDay)}
            series={[
              {
                key: 'new',
                label: 'New Online Shoppers',
                color: 'var(--color-teal)',
                values: perDay,
              },
            ]}
            format={formatCount}
            label={`New Online Shoppers per day, ${formatDay(range.from)} to ${formatDay(range.to)}: ${o.new_shoppers} in all`}
          />
          <p className="help">
            <InfoIcon size={14} aria-hidden="true" /> Registrations are
            network-wide: shoppers don&apos;t give an area. The place filter
            applies to the shoppers who booked, below.
          </p>
        </section>
        <Reading
          pin={
            print
              ? undefined
              : { section: 'network_growth', chapter: 'Network growth', params }
          }
          figs={[
            [formatCount(o.shoppers), 'shoppers'],
            [formatCount(o.new_shoppers), 'new in the period'],
            [avg ? perStore(avg) : '0', 'booked per listed store'],
            [most?.name ?? 'None', 'most pressure'],
          ]}
          shows={
            most ? (
              <>
                Shoppers who registered in the period, by day.{' '}
                <b>{most.name}</b> has <b>{perStore(most.per)}</b> Online
                Shoppers who booked for every listed store, against{' '}
                <b>{perStore(avg)}</b> across{' '}
                {areas.scope.level === 'network'
                  ? 'the network'
                  : areas.scope.name}
                .
              </>
            ) : (
              'Shoppers who registered in the period, by day. No listed store took bookings in this selection yet.'
            )
          }
          matters="More shoppers per store means fuller shelves and more “Full” refusals. A place where shoppers grow faster than stores is where to recruit next."
          todo={[
            <>
              Review{' '}
              <Link to="/applications" className="lnk">
                applications
              </Link>{' '}
              from the places above the line first.
            </>,
            <>Open a place on the Explore map to see its stores.</>,
          ]}
        />
      </div>
      <div className="an-row">
        <Desk
          id="pr"
          icon={UsersThreeIcon}
          tone="t"
          title={`Shoppers who booked, per listed store${noun ? `, by ${noun === 'city' ? 'city or town' : noun}` : ''}`}
          className="an-span2"
          extra={
            <span className="sub hsub">
              above the line, shoppers outgrow stores
            </span>
          }
        >
          {!rows.length ? (
            <p className="help">
              No listed store in this selection took bookings yet.
            </p>
          ) : (
            <>
              <div className="ratio" role="list">
                {rows.slice(0, 8).map((r) => {
                  const hot = r.per > avg;
                  return (
                    <div
                      key={r.code}
                      className={cx('rr', hot && 'hot')}
                      role="listitem"
                    >
                      <span className="rn">
                        <b>{r.name}</b>
                        <small>
                          {plural(r.booked_shoppers, 'shopper')},{' '}
                          {plural(r.listed_stores, 'listed store')}
                        </small>
                      </span>
                      <span className="rt" aria-hidden="true">
                        <i style={{ width: `${(r.per / max) * 100}%` }} />
                        <em style={{ left: `${(avg / max) * 100}%` }} />
                      </span>
                      <span className="rv">
                        <b>{perStore(r.per)}</b>
                        <small>
                          {r.booked_shoppers - r.previous_booked_shoppers >= 0
                            ? '+'
                            : ''}
                          {formatCount(
                            r.booked_shoppers - r.previous_booked_shoppers,
                          )}{' '}
                          vs before
                        </small>
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="ratio-key">
                <span>
                  <i className="hot" />
                  Above the average of {perStore(avg)} per store: recruit stores
                  here
                </span>
                <span>
                  <i className="ln" />
                  Average
                </span>
              </div>
            </>
          )}
        </Desk>
        <Desk id="ac" icon={UserCircleIcon} tone="t" title="Accounts">
          {!c ? (
            counts.isError ? (
              <p className="help">Account counts didn&apos;t load.</p>
            ) : (
              <Skeleton height={90} />
            )
          ) : (
            <>
              <div className="acbig">
                <b>{formatCount(c.active)}</b>
                <span>active of {formatCount(c.all)}</span>
              </div>
              <div
                className="share sm"
                role="img"
                aria-label={`Accounts: ${c.active} active (${c.not_verified} of all accounts not verified yet), ${c.deactivated} deactivated`}
              >
                {/* Active accounts can be unverified too: the strip splits verified, unverified and deactivated. */}
                <i
                  style={
                    {
                      flex: Math.max(0, c.all - c.not_verified - c.deactivated),
                      '--c': 'var(--color-teal)',
                    } as CSSProperties
                  }
                />
                <i
                  style={
                    {
                      flex: c.not_verified,
                      '--c': 'var(--color-amber)',
                    } as CSSProperties
                  }
                />
                <i
                  style={
                    {
                      flex: c.deactivated,
                      '--c': 'var(--color-field)',
                    } as CSSProperties
                  }
                />
              </div>
              <div className="acl">
                <span>
                  <i style={{ '--c': 'var(--color-amber)' } as CSSProperties} />
                  Not verified yet <b>{formatCount(c.not_verified)}</b>
                </span>
                <span>
                  <i style={{ '--c': 'var(--color-field)' } as CSSProperties} />
                  Deactivated <b>{formatCount(c.deactivated)}</b>
                </span>
              </div>
              {!print && (
                <Link to="/shoppers" className="btn sec sm">
                  Open Online Shoppers
                  <ArrowRightIcon size={14} aria-hidden="true" />
                </Link>
              )}
            </>
          )}
        </Desk>
      </div>
    </div>
  );
}

/* STORES: Space and Ratings */
export function StoresTab(props: TabProps) {
  const { search, set, print } = props;
  const sub = print ? null : (
    <RadioGroup
      className="seg sm"
      orientation="horizontal"
      aria-label="Stores view"
      value={search.view}
      onChange={(v) =>
        set({ view: v as 'space' | 'ratings', table: undefined })
      }
    >
      <Radio value="space">Space</Radio>
      <Radio value="ratings">Ratings</Radio>
    </RadioGroup>
  );
  return search.view === 'ratings' ? (
    <RatingsView {...props} sub={sub} />
  ) : (
    <SpaceView {...props} sub={sub} />
  );
}

const BANDS = [
  ['ninety', 4, '90% or more'],
  ['seventy_five', 3, '75 to 89%'],
  ['fifty', 2, '50 to 74%'],
  ['under_fifty', 1, 'Under 50%'],
] as const;

function SpaceView({ params, sub, print }: TabProps & { sub: ReactNode }) {
  const space = useQuery(spaceQuery(params));
  const s = space.data;
  if (space.isError && !s) return <Failed query={space} what="Parcel space" />;
  if (!s) return <Loading />;
  const { maximum, held, reserved } = s.capacity;
  const free = Math.max(0, maximum - held - reserved);
  const used = maximum ? Math.round(((held + reserved) / maximum) * 100) : 0;
  const bandOf = (st: (typeof s.stores)[number]) => {
    if (!st.maximum) return 0;
    const p = ((st.held + st.reserved) / st.maximum) * 100;
    return p >= 90 ? 4 : p >= 75 ? 3 : p >= 50 ? 2 : 1;
  };
  const fullest = s.stores
    .filter((st) => st.maximum && st.held + st.reserved > 0)
    .slice(0, 4);
  const stage = (
    icon: Icon,
    tone: Tone,
    label: string,
    n: number,
    to: ReactNode,
    big?: boolean,
  ) => (
    <div className={cx('stg', big && 'lead')}>
      <IconTile icon={icon} tone={tone} size="sm" />
      <b>{formatCount(n)}</b>
      <span>{label}</span>
      {to}
    </div>
  );

  return (
    <div className="an5">
      <div className="an-hero">
        <section className="card an-main" aria-labelledby="ps">
          <div className="dh">
            <IconTile icon={GaugeIcon} tone="t" size="sm" />
            <h2 id="ps" className="h2">
              Parcel space across {plural(s.stores.length, 'listed store')}
            </h2>
            <span className="sp" />
            {sub}
          </div>
          <div className="figrow">
            <div className="fig">
              <b>{used}%</b>
            </div>
            <span className="sub">
              of {formatCount(maximum)} spaces in use:{' '}
              <b>{formatCount(held)}</b> held, <b>{formatCount(reserved)}</b>{' '}
              reserved
            </span>
          </div>
          <div
            className="capbar tall"
            role="img"
            aria-label={`${held} held, ${reserved} reserved, ${free} free`}
          >
            <i className="held" style={{ flex: held }} />
            <i className="resv" style={{ flex: reserved }} />
            <i style={{ flex: free }} />
          </div>
          <div className="legend">
            <span style={{ '--c': 'var(--color-l4)' } as CSSProperties}>
              Held <b>{formatCount(held)}</b>
            </span>
            <span style={{ '--c': 'var(--color-l2)' } as CSSProperties}>
              Reserved <b>{formatCount(reserved)}</b>
            </span>
            <span style={{ '--c': 'var(--color-well)' } as CSSProperties}>
              Free <b>{formatCount(free)}</b>
            </span>
          </div>
          <div
            className="units"
            role="img"
            aria-label={`Listed stores by space in use: ${BANDS.map(([k, , l]) => `${s.bands[k]} at ${l}`).join(', ')}`}
          >
            {s.stores.map((st) => (
              <i
                key={st.id}
                className={`u lv${bandOf(st)}`}
                title={`${st.name}: ${st.maximum ? `${Math.round(((st.held + st.reserved) / st.maximum) * 100)}% in use` : 'no parcel space set'}`}
              />
            ))}
          </div>
          <div className="ukey">
            {BANDS.map(([k, lv, l]) => (
              <span key={k}>
                <i className={`u lv${lv}`} />
                {l} <b>{formatCount(s.bands[k])}</b>
              </span>
            ))}
          </div>
        </section>
        <Reading
          pin={
            print
              ? undefined
              : { section: 'parcel_space', chapter: 'Parcel space', params }
          }
          figs={[
            [`${used}%`, 'space in use'],
            [formatCount(s.bands.ninety), '90% full or more'],
            [formatCount(s.bands.under_fifty), 'under half used'],
            [formatCount(maximum), 'parcel spaces'],
          ]}
          shows={
            <>
              <b>{plural(s.stages.listed + s.stages.not_listed, 'store')}</b>,{' '}
              {formatCount(s.stages.listed)} listed. Space use is <b>{used}%</b>{' '}
              overall; <b>{formatCount(s.bands.ninety)}</b> stores are almost
              full and <b>{formatCount(s.bands.under_fifty)}</b> are less than
              half used.
            </>
          }
          matters="Averages hide hot spots: a full store refuses bookings even when the store down the street is empty."
          todo={[
            <>Recruit stores near the fullest stores, below.</>,
            <>
              Open{' '}
              <Link
                to="/stores"
                search={{ filter: 'near_full' }}
                className="lnk"
              >
                Stores
              </Link>{' '}
              to check a full store&apos;s credits and listing.
            </>,
          ]}
        />
      </div>
      <div className="an-row">
        <Desk id="sn" icon={StorefrontIcon} tone="o" title="Stores by stage">
          <div className="stages">
            {stage(
              TrayIcon,
              'a',
              'Applications waiting',
              s.stages.pending_review,
              null,
            )}
            {stage(
              ArrowsClockwiseIcon,
              'a',
              'Changes requested',
              s.stages.changes_requested,
              null,
            )}
            {stage(
              CheckCircleIcon,
              't',
              'Listed for shoppers',
              s.stages.listed,
              null,
              true,
            )}
          </div>
          <div className="stoff">
            {stage(EyeSlashIcon, 'n', 'Not listed', s.stages.not_listed, null)}
            <p className="help">
              Taken off the map by an administrator or the owner. Their records
              stay.{' '}
              <Link to="/applications" className="lnk">
                Applications
              </Link>
            </p>
          </div>
        </Desk>
        <Desk
          id="fs"
          icon={PackageIcon}
          tone="a"
          title="Fullest stores"
          extra={
            <Link
              to="/stores"
              search={{ filter: 'near_full' }}
              className="more"
            >
              Stores
              <ArrowRightIcon size={14} aria-hidden="true" />
            </Link>
          }
        >
          {!fullest.length ? (
            <p className="help">No listed store holds parcels yet.</p>
          ) : (
            <div className="fl">
              {fullest.map((st) => (
                <Link
                  key={st.id}
                  to="/stores/$storeId"
                  params={{ storeId: String(st.id) }}
                  className="flr"
                >
                  <Storefront
                    seed={st.id}
                    width={44}
                    state={bandOf(st) === 4 ? 'full' : undefined}
                  />
                  <span className="fn2">
                    <b>{st.name}</b>
                    <small>
                      {[st.barangay, st.city].filter(Boolean).join(', ')}
                    </small>
                  </span>
                  <span className="fm">
                    <span className="capbar">
                      <i
                        className="held"
                        style={{ flex: st.held + st.reserved }}
                      />
                      <i
                        style={{
                          flex: Math.max(0, st.maximum - st.held - st.reserved),
                        }}
                      />
                    </span>
                    <small>
                      <b>
                        {st.held + st.reserved} of {st.maximum}
                      </b>{' '}
                      in use
                    </small>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Desk>
      </div>
    </div>
  );
}

function RatingsView({
  params,
  set,
  sub,
  print,
}: TabProps & { sub: ReactNode }) {
  const ratings = useQuery(ratingsQuery(params));
  const r = ratings.data;
  if (ratings.isError && !r) return <Failed query={ratings} what="Ratings" />;
  if (!r) return <Loading />;
  const scores = [5, 4, 3, 2, 1] as const;
  const by = r.by_score as Record<string, number>;
  const top = Math.max(1, ...scores.map((s) => by[s] ?? 0));
  const avg = r.average ?? 0;
  return (
    <div className="an5">
      <div className="an-hero">
        <section className="card an-main" aria-labelledby="ql">
          <div className="dh">
            <IconTile icon={StarIcon} tone="a" size="sm" />
            <h2 id="ql" className="h2">
              Ratings by score
            </h2>
            <span className="sp" />
            {sub}
            {!print && <ViewSwitch table="ratings" set={set} />}
          </div>
          <div className="figrow">
            <div className="fig">
              <b>{r.average === null ? 'None' : avg.toFixed(1)}</b>
              {r.average !== null && <span className="vh">out of 5</span>}
            </div>
            <span className="sub">
              <b>{plural(r.total, 'rating')}</b>, <b>{formatCount(r.hidden)}</b>{' '}
              hidden from shoppers
            </span>
          </div>
          {!r.total ? (
            <p className="empty">No ratings in this period.</p>
          ) : (
            <div
              className="stars"
              role="img"
              aria-label={`Ratings by score: ${scores.map((s) => `${s} stars ${by[s] ?? 0}`).join(', ')}`}
            >
              {scores.map((s) => (
                <div key={s} className={cx('sc2', s <= 2 && 'low')}>
                  <span className="sn">
                    {s} <StarIcon size={14} weight="fill" aria-hidden="true" />
                  </span>
                  <span className="st">
                    <i style={{ width: `${((by[s] ?? 0) / top) * 100}%` }} />
                  </span>
                  <b>{formatCount(by[s] ?? 0)}</b>
                  <small>{Math.round(pctOf(by[s] ?? 0, r.total))}%</small>
                </div>
              ))}
            </div>
          )}
          <p className="help">
            <WarningIcon size={14} aria-hidden="true" /> 1 and 2 stars count as
            low. They are <b>{Math.round(pctOf(r.low, r.total))}%</b> of
            ratings. The average counts only ratings shoppers can see.
          </p>
        </section>
        <Reading
          pin={
            print
              ? undefined
              : {
                  section: 'service_quality',
                  chapter: 'Service quality',
                  params,
                }
          }
          figs={[
            [r.average === null ? 'None' : avg.toFixed(1), 'average rating'],
            [formatCount(r.total), 'ratings'],
            [formatCount(r.low), '1 or 2 stars'],
            [formatCount(r.hidden), 'hidden'],
          ]}
          shows={
            <>
              What shoppers say after a pickup. <b>{formatCount(r.low)}</b>{' '}
              ratings are 1 or 2 stars
              {r.most_low[0] ? (
                <>
                  , and <b>{r.most_low[0].name}</b> holds{' '}
                  {plural(r.most_low[0].low, 'of them', 'of them')}
                </>
              ) : null}
              .
            </>
          }
          matters="Low ratings cluster around a few stores and usually mention waiting or a missing parcel, which are custody problems, not manners."
          todo={[
            <>
              Read the 1 and 2 star comments in the{' '}
              <button
                type="button"
                className="lnk"
                onClick={() => set({ table: 'ratings', score: '1,2', page: 1 })}
              >
                ratings table
              </button>
              .
            </>,
            <>Open the store from a rating to check its space and bookings.</>,
          ]}
        />
      </div>
      <Desk id="lr" icon={StarIcon} tone="r" title="Most low ratings">
        {!r.most_low.length ? (
          <p className="help">No 1 or 2 star ratings in this period.</p>
        ) : (
          <div className="fl">
            {r.most_low.map((st) => (
              <Link
                key={st.id}
                to="/stores/$storeId"
                params={{ storeId: String(st.id) }}
                className="flr"
              >
                <Storefront
                  seed={st.id}
                  width={44}
                  state={st.listed ? undefined : 'off'}
                />
                <span className="fn2">
                  <b>{st.name}</b>
                  <small>
                    {[st.barangay, st.city].filter(Boolean).join(', ')}
                    {st.listed ? '' : ', not listed'}
                  </small>
                </span>
                <span className="lav">
                  <b>{st.average === null ? 'None' : st.average.toFixed(1)}</b>
                  <small>{formatCount(st.low)} low</small>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Desk>
    </div>
  );
}

export const TAB_BODY = {
  revenue: RevenueTab,
  bookings: BookingsTab,
  shoppers: ShoppersTab,
  stores: StoresTab,
} as const;
