import {
  ArrowClockwiseIcon,
  CaretDownIcon,
  CaretUpIcon,
  CheckCircleIcon,
  ClockIcon,
  CoinsIcon,
  EyeSlashIcon,
  GaugeIcon,
  type Icon,
  PackageIcon,
  ScalesIcon,
  StorefrontIcon,
  TrayIcon,
  TrendDownIcon,
  TrendUpIcon,
  UsersIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { CSSProperties, ReactNode } from 'react';

import { cx } from '@/lib/cx';
import { IconTile, PriceTag, Skeleton, Sticker } from '@/components/kit';
import { Storefront } from '@/components/Storefront';
import {
  formatAge,
  formatCount,
  formatPeso,
  percentChange,
} from '@/lib/format';

import { Ring, Spark, SparkBars } from '@/components/charts';
import { daily, plural, typeShares } from '@/lib/series';
import {
  attentionQuery,
  bookingsQuery,
  moneyQuery,
  overviewQuery,
  type Range,
  storesQuery,
  waitingApplicationsQuery,
} from './queries';

export type Metric = 'revenue' | 'bookings' | 'shoppers' | 'stores';

type TileProps = {
  id: string;
  tone: 'o' | 't';
  icon: Icon;
  label: string;
  /** Any query this tile depends on; the first failure without data turns it to "Not loaded". */
  queries: UseQueryResult[];
  value: () => ReactNode;
  viz?: () => ReactNode;
  foot?: () => ReactNode;
  /** Tiles with a chart toggle the drawer; the others are plain desks. */
  metric?: Metric;
  picked?: Metric;
  onPick?: (metric: Metric | undefined) => void;
  hot?: boolean;
  /** A way to the page behind the tile; only on tiles that aren't themselves a button. */
  link?: ReactNode;
};

function Delta({
  current,
  previous,
}: {
  current: number;
  previous: number | undefined;
}) {
  if (previous === undefined) return null;
  const change = percentChange(current, previous);
  if (change === null) return null;
  const Glyph = change < 0 ? TrendDownIcon : TrendUpIcon;
  return (
    <span className={cx('delta', change < 0 && 'down', change === 0 && 'flat')}>
      {change !== 0 && <Glyph size={14} weight="bold" aria-hidden="true" />}
      {change === 0
        ? 'Same as before'
        : `${Math.abs(change)}% ${change < 0 ? 'down' : 'up'}`}
      <span className="vh"> on the previous period</span>
    </span>
  );
}

function Tile({
  id,
  tone,
  icon,
  label,
  queries,
  value,
  viz,
  foot,
  metric,
  picked,
  onPick,
  hot,
  link,
}: TileProps) {
  const failed = queries.find((q) => q.isError && q.data === undefined);
  const loading = !failed && queries.some((q) => q.data === undefined);
  const busy = queries.some((q) => q.isPlaceholderData);
  const on = metric !== undefined && picked === metric;
  const className = cx(
    'card sc',
    tone === 't' && 'sc-t',
    hot && 'hot',
    on && 'on',
  );

  const body = (
    <>
      <span className="hem" aria-hidden="true" />
      <span className="sch">
        <IconTile icon={icon} tone={hot ? 'o' : tone} />
        <b id={`${id}-l`}>{label}</b>
        {metric && !failed && !loading && (
          <span className="door" aria-hidden="true">
            {on ? 'Hide chart' : 'Show chart'}
            {on ? <CaretUpIcon size={14} /> : <CaretDownIcon size={14} />}
          </span>
        )}
      </span>
      {failed ? (
        <>
          <span className="scb">
            <span className="scv">
              <b className="nl">Not loaded</b>
            </span>
          </span>
          <span className="scf">
            <PriceTag kind="wait" icon={WarningIcon}>
              {label} didn&apos;t load
            </PriceTag>
            <button
              type="button"
              className="btn sec sm ml-auto"
              onClick={() =>
                queries.forEach((q) => q.isError && void q.refetch())
              }
            >
              <ArrowClockwiseIcon size={16} aria-hidden="true" />
              Retry
            </button>
          </span>
        </>
      ) : loading ? (
        <>
          <span className="scb">
            <span className="scv">
              <Skeleton width="120px" height={30} />
            </span>
            <span className="scz">
              <Skeleton width="100%" height={44} />
            </span>
          </span>
          <Skeleton width="70%" height={12} />
        </>
      ) : (
        <>
          <span className="scb">
            <span className="scv">{value()}</span>
            {viz && <span className="scz">{viz()}</span>}
          </span>
          {foot && (
            <span className="scf">
              {foot()}
              {link}
            </span>
          )}
        </>
      )}
    </>
  );

  if (metric && !failed && !loading) {
    return (
      <button
        type="button"
        className={className}
        aria-expanded={on}
        aria-controls="overview-drawer"
        aria-busy={busy || undefined}
        aria-labelledby={`${id}-l`}
        aria-describedby={`${id}-d`}
        onClick={() => onPick?.(on ? undefined : metric)}
      >
        {body}
        <span id={`${id}-d`} className="vh">
          {on ? 'Hides the chart' : 'Shows a chart below the wall'}
        </span>
      </button>
    );
  }
  return (
    <section
      className={cx(className, 'sc-static')}
      aria-labelledby={`${id}-l`}
      aria-busy={busy || loading || undefined}
    >
      {body}
    </section>
  );
}

export function Wall({
  current,
  previous,
  picked,
  onPick,
}: {
  current: Range;
  previous: Range;
  picked?: Metric;
  onPick: (m: Metric | undefined) => void;
}) {
  const counts = useQuery(overviewQuery(current));
  const bookings = useQuery(bookingsQuery(current));
  const bookingsBefore = useQuery(bookingsQuery(previous));
  const money = useQuery(moneyQuery(current));
  const moneyBefore = useQuery(moneyQuery(previous));
  const stores = useQuery(storesQuery(current));
  const attention = useQuery(attentionQuery);
  const waiting = useQuery(waitingApplicationsQuery);

  const pick = { picked, onPick };
  const shares = typeShares(bookings.data?.by_type);
  const space = stores.data?.network_capacity;
  const used =
    space && space.maximum > 0
      ? Math.round(((space.held + space.reserved) / space.maximum) * 100)
      : 0;
  const waitingCount = waiting.data?.total ?? 0;
  const oldest = attention.data?.applications_waiting.oldest_submitted_at;

  return (
    <div className="wall">
      <Tile
        id="t-revenue"
        tone="o"
        icon={CoinsIcon}
        label="Revenue"
        metric="revenue"
        {...pick}
        queries={[money]}
        value={() => (
          <>
            <b>{formatPeso(money.data!.credit_sales.total)}</b>
            <Delta
              current={Number(money.data!.credit_sales.total)}
              previous={
                moneyBefore.data && Number(moneyBefore.data.credit_sales.total)
              }
            />
            <small>credit sales</small>
          </>
        )}
        viz={() => (
          <Spark
            values={daily(money.data!.credit_sales.by_day, current).map(
              (p) => p.value,
            )}
            color="var(--color-act)"
            label="Credit sales per day"
          />
        )}
        foot={() => (
          <PriceTag kind="neu" icon={ScalesIcon}>
            Store fees {formatPeso(money.data!.store_fees.total)} kept apart
          </PriceTag>
        )}
      />
      <Tile
        id="t-bookings"
        tone="o"
        icon={PackageIcon}
        label="Bookings"
        metric="bookings"
        {...pick}
        queries={[bookings]}
        value={() => (
          <>
            <b>{formatCount(bookings.data!.total)}</b>
            <Delta
              current={bookings.data!.total}
              previous={bookingsBefore.data?.total}
            />
          </>
        )}
        viz={() => (
          <SparkBars
            values={daily(bookings.data!.by_day, current).map((p) => p.value)}
            color="var(--color-act)"
            label="Bookings per day"
          />
        )}
        foot={() =>
          shares ? (
            <span
              className="mix"
              aria-label={`Walk-In ${shares.walkIn}%, Pre-Scheduled ${shares.scheduled}%, On-Demand ${shares.onDemand}%`}
            >
              <i style={{ '--c': 'var(--color-bt-w)' } as CSSProperties} />
              {shares.walkIn}%
              <i
                className="hat"
                style={{ '--c': 'var(--color-bt-p)' } as CSSProperties}
              />
              {shares.scheduled}%
              <i style={{ '--c': 'var(--color-bt-o)' } as CSSProperties} />
              {shares.onDemand}%
            </span>
          ) : (
            <PriceTag kind="neu">No bookings in this period</PriceTag>
          )
        }
      />
      <Tile
        id="t-shoppers"
        tone="t"
        icon={UsersIcon}
        label="Online Shoppers"
        metric="shoppers"
        {...pick}
        queries={[counts]}
        value={() => (
          <>
            <b>{formatCount(counts.data!.shoppers)}</b>
            <small>registered</small>
          </>
        )}
        viz={() => (
          <Spark
            values={daily(counts.data!.shoppers_by_day, current).map(
              (p) => p.value,
            )}
            color="var(--color-teal)"
            label="New shoppers per day"
          />
        )}
        foot={() => (
          <PriceTag kind="ok" icon={TrendUpIcon}>
            {plural(counts.data!.new_shoppers, 'new shopper')} this period
          </PriceTag>
        )}
      />
      <Tile
        id="t-stores"
        tone="o"
        icon={StorefrontIcon}
        label="Stores"
        metric="stores"
        {...pick}
        queries={[counts]}
        value={() => (
          <>
            <b>{formatCount(counts.data!.approved_stores)}</b>
            <small>
              {counts.data!.new_stores
                ? `${formatCount(counts.data!.new_stores)} new this period`
                : 'approved'}
            </small>
          </>
        )}
        viz={() => (
          <span className="sfrow" aria-hidden="true">
            {[0, 1, 2, 3]
              .slice(0, Math.min(4, counts.data!.approved_stores))
              .map((i) => (
                <Storefront key={i} seed={i} width={40} />
              ))}
            {counts.data!.approved_stores > 4 && (
              <Sticker tone="n">
                +{formatCount(counts.data!.approved_stores - 4)}
              </Sticker>
            )}
          </span>
        )}
        foot={() => (
          <>
            <PriceTag kind="ok" icon={CheckCircleIcon}>
              {formatCount(counts.data!.listed_stores)} listed
            </PriceTag>
            <PriceTag kind="neu" icon={EyeSlashIcon}>
              {formatCount(
                counts.data!.approved_stores - counts.data!.listed_stores,
              )}{' '}
              not listed
            </PriceTag>
          </>
        )}
      />
      <Tile
        id="t-apps"
        tone="o"
        icon={TrayIcon}
        label="Applications"
        hot={waitingCount > 0}
        queries={[waiting]}
        value={() => (
          <>
            <b>{formatCount(waitingCount)}</b>
            <small>
              {waitingCount ? 'waiting for review' : 'nothing waiting'}
            </small>
          </>
        )}
        viz={() =>
          waitingCount ? (
            <span className="q4">
              {waiting.data!.items.map((app) => (
                <span key={app.id} title={app.name}>
                  <Storefront seed={app.id} width={34} label={app.name} />
                </span>
              ))}
            </span>
          ) : null
        }
        foot={() =>
          waitingCount ? (
            <>
              {oldest && (
                <PriceTag kind="wait" icon={ClockIcon}>
                  Oldest {formatAge(oldest)}
                </PriceTag>
              )}
              <Link to="/applications" className="btn sec sm ml-auto">
                Review queue
              </Link>
            </>
          ) : (
            <PriceTag kind="ok" icon={CheckCircleIcon}>
              All reviewed
            </PriceTag>
          )
        }
      />
      <Tile
        id="t-space"
        tone="t"
        icon={GaugeIcon}
        label="Parcel space"
        queries={[stores]}
        value={() => (
          <>
            <b>{space && space.maximum > 0 ? `${used}%` : '0%'}</b>
            <small>
              {space && space.maximum > 0
                ? `in use of ${formatCount(space.maximum)} slots`
                : 'no listed space yet'}
            </small>
          </>
        )}
        viz={() => <Ring percent={used} color="var(--color-teal)" />}
        foot={() =>
          stores.data!.near_full_stores ? (
            <PriceTag kind="wait" icon={WarningIcon}>
              {plural(stores.data!.near_full_stores, 'store')} at 90% or more
            </PriceTag>
          ) : (
            <PriceTag kind="ok" icon={CheckCircleIcon}>
              No store near full
            </PriceTag>
          )
        }
        link={
          stores.data?.near_full_stores ? (
            <Link
              to="/stores"
              search={{ filter: 'near_full' }}
              className="btn sec sm ml-auto"
            >
              See them
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}
