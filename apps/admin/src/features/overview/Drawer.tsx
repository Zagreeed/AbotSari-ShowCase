import {
  CalendarCheckIcon,
  GaugeIcon,
  type Icon,
  PackageIcon,
  ReceiptIcon,
  ScalesIcon,
  StorefrontIcon,
  TrayIcon,
  TrophyIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotionConfig } from 'motion/react';
import { useEffect, useRef } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';

import { cx } from '@/lib/cx';
import { IconTile } from '@/components/kit';
import { formatCount, formatDay, formatPeso } from '@/lib/format';

import { HeroChart, type Point } from '@/components/charts';
import {
  bestDay,
  busiestWeekday,
  cumulative,
  daily,
  plural,
  typeShares,
} from '@/lib/series';
import {
  attentionQuery,
  bookingsQuery,
  moneyQuery,
  overviewQuery,
  type Range,
  storesQuery,
} from './queries';
import type { Metric } from './Wall';

type Fact = [Icon, string];
type Content = {
  title: string;
  points: Point[];
  kind: 'area' | 'bar';
  format: (v: number) => string;
  facts: Fact[];
  tone: 'o' | 't';
};

function useContent(metric: Metric, range: Range): Content | null {
  const counts = useQuery(overviewQuery(range));
  const bookings = useQuery(bookingsQuery(range));
  const money = useQuery(moneyQuery(range));
  const stores = useQuery(storesQuery(range));
  const attention = useQuery(attentionQuery);

  if (metric === 'revenue' && money.data) {
    const points = daily(money.data.credit_sales.by_day, range);
    const best = bestDay(points);
    return {
      title: 'Credit sales per day',
      points,
      kind: 'area',
      format: (v) => formatPeso(v),
      tone: 'o',
      facts: [
        [
          ReceiptIcon,
          plural(money.data.credit_sales.purchases, 'credit purchase'),
        ],
        [
          TrophyIcon,
          best
            ? `Best day ${formatDay(best.date)}, ${formatPeso(best.value)}`
            : 'No sales yet this period',
        ],
        [
          ScalesIcon,
          `Store fees ${formatPeso(money.data.store_fees.total)}, kept apart`,
        ],
      ],
    };
  }
  if (metric === 'bookings' && bookings.data) {
    const points = daily(bookings.data.by_day, range);
    const shares = typeShares(bookings.data.by_type);
    const lead =
      shares &&
      Object.entries({
        'Walk-In': shares.walkIn,
        'Pre-Scheduled': shares.scheduled,
        'On-Demand': shares.onDemand,
      }).sort((a, b) => b[1] - a[1])[0];
    const weekday = busiestWeekday(points);
    return {
      title: 'Bookings per day',
      points,
      kind: 'bar',
      format: (v) => formatCount(v),
      tone: 'o',
      facts: [
        [
          PackageIcon,
          `${plural(bookings.data.total, 'booking')}, ${(bookings.data.total / points.length).toFixed(1)} a day`,
        ],
        [
          ScalesIcon,
          lead
            ? `${lead[0]} leads with ${lead[1]}%`
            : 'No bookings yet this period',
        ],
        [
          CalendarCheckIcon,
          weekday
            ? `${weekday} is busiest`
            : 'Too few days to name a busiest day',
        ],
      ],
    };
  }
  if (metric === 'shoppers' && counts.data) {
    const listed = counts.data.listed_stores;
    return {
      title: 'Registered Online Shoppers',
      points: cumulative(
        counts.data.shoppers,
        daily(counts.data.shoppers_by_day, range),
      ),
      kind: 'area',
      format: (v) => formatCount(v),
      tone: 't',
      facts: [
        [
          UserPlusIcon,
          `${plural(counts.data.new_shoppers, 'shopper')} joined this period`,
        ],
        [UsersIcon, `${formatCount(counts.data.shoppers)} registered in all`],
        [
          StorefrontIcon,
          listed
            ? `${Math.round(counts.data.shoppers / listed)} per listed store`
            : 'No listed stores yet',
        ],
      ],
    };
  }
  if (metric === 'stores' && counts.data) {
    const space = stores.data?.network_capacity;
    return {
      title: 'Approved stores',
      points: cumulative(
        counts.data.approved_stores,
        daily(counts.data.stores_by_day, range),
      ),
      kind: 'area',
      format: (v) => formatCount(v),
      tone: 'o',
      facts: [
        [
          StorefrontIcon,
          `${plural(counts.data.new_stores, 'store')} approved this period`,
        ],
        [
          TrayIcon,
          attention.data
            ? `${plural(attention.data.applications_waiting.count, 'application')} waiting`
            : 'Applications waiting not loaded',
        ],
        [
          GaugeIcon,
          space && space.maximum > 0
            ? `${Math.round(((space.held + space.reserved) / space.maximum) * 100)}% of parcel space in use`
            : 'No listed parcel space yet',
        ],
      ],
    };
  }
  return null;
}

export function Drawer({
  metric,
  range,
  table,
  onTable,
  onClose,
  revealOnOpen = false,
}: {
  metric: Metric;
  range: Range;
  table: boolean;
  onTable: (table: boolean) => void;
  onClose: () => void;
  /** Scroll just enough to show the whole drawer: set when the admin opened it from a tarp. */
  revealOnOpen?: boolean;
}) {
  const content = useContent(metric, range);
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotionConfig();
  const ready = content !== null;
  useEffect(() => {
    if (!revealOnOpen || !ready) return;
    // After the drawer has laid out; 'nearest' scrolls only as far as needed, and not at all when it already fits.
    const frame = requestAnimationFrame(() =>
      ref.current?.scrollIntoView?.({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'nearest',
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [revealOnOpen, ready, metric, reduced]);
  if (!content) return null;
  const { title, points, kind, format, facts, tone } = content;

  return (
    <motion.section
      ref={ref}
      id="overview-drawer"
      className={cx('card drawer', tone === 't' && 'dr-t')}
      aria-label={title}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="dh">
        <h2 className="h2">{title}</h2>
        <span className="ml-auto flex items-center gap-2">
          <RadioGroup
            className="tview"
            orientation="horizontal"
            aria-label="Show as"
            value={table ? 'table' : 'chart'}
            onChange={(value) => onTable(value === 'table')}
          >
            <Radio value="chart">Chart</Radio>
            <Radio value="table">Table</Radio>
          </RadioGroup>
          <button type="button" className="btn sec sm" onClick={onClose}>
            <XIcon size={16} aria-hidden="true" />
            Close
          </button>
        </span>
      </div>
      <div className="drb">
        <div className="min-w-0">
          {table ? (
            <div className="rounded-ctl border-hair max-h-[260px] overflow-auto border">
              <table className="tbl">
                <caption className="vh">{title}</caption>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col" className="r">
                      {kind === 'bar'
                        ? 'Bookings'
                        : title.startsWith('Credit')
                          ? 'Credit sales'
                          : 'Total'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.date}>
                      <td>{formatDay(p.date)}</td>
                      <td className="r">{format(p.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <HeroChart
              points={points}
              kind={kind}
              color={tone === 't' ? 'var(--color-teal)' : 'var(--color-act)'}
              label={title}
              format={format}
            />
          )}
        </div>
        <div className="drf">
          {facts.map(([glyph, text]) => (
            <div key={text} className="fact">
              <IconTile icon={glyph} tone={tone} size="sm" />
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.section>
  );
}
