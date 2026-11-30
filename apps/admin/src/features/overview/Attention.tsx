import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  BellRingingIcon,
  CaretDownIcon,
  CaretUpIcon,
  CheckCircleIcon,
  ClockIcon,
  CloudCheckIcon,
  CoinsIcon,
  FileTextIcon,
  type Icon,
  PackageIcon,
  PulseIcon,
  ReceiptIcon,
  StackIcon,
  TimerIcon,
  TrayIcon,
  WalletIcon,
  WarningIcon,
  WarningOctagonIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { IconTile, PriceTag, Skeleton, Stamp, Sticker } from '@/components/kit';
import { formatAge, formatPeso, formatTime } from '@/lib/format';

import { plural } from '@/lib/series';
import { attentionQuery, type AttentionData } from './queries';

type Item = {
  tone: 'r' | 'o' | 'a';
  icon: Icon;
  title: string;
  detail: string;
  /** The page that handles it, when that page is open, already narrowed to the matching rows. */
  to?: '/applications' | '/stores' | '/shoppers' | '/analytics' | '/system';
  filter?: 'low_credit' | 'near_full' | 'cod_overdue';
  /** Analytics links carry their own tab and table. */
  search?: Record<string, string>;
};

/** The checks that need a hand, most urgent first: red (money and the server), orange (owner work), amber (watch). */
export function attentionItems(a: AttentionData): Item[] {
  const items: (Item | false)[] = [
    a.alerts.errors + a.alerts.warnings > 0 && {
      tone: 'r',
      icon: WarningOctagonIcon,
      title: plural(a.alerts.errors + a.alerts.warnings, 'server alert'),
      detail: a.alerts.errors
        ? `${plural(a.alerts.errors, 'error')}: failed jobs or undelivered events`
        : 'Stale heartbeats or slow events',
      to: '/system',
    },
    a.deferred_cod_overdue.count > 0 && {
      tone: 'r',
      icon: WalletIcon,
      title: `${formatPeso(a.deferred_cod_overdue.amount)} Deferred COD overdue`,
      detail: `${plural(a.deferred_cod_overdue.count, 'advance')} past the 7-day repayment window`,
      to: '/shoppers',
      filter: 'cod_overdue',
    },
    a.failed_checkouts.count > 0 && {
      tone: 'r',
      icon: ReceiptIcon,
      title: `${plural(a.failed_checkouts.count, 'credit checkout')} failed`,
      detail: 'PayMongo checkouts in the last 24 hours',
      to: '/analytics',
      search: { tab: 'revenue', table: 'failed' },
    },
    a.applications_waiting.count > 0 && {
      tone: 'o',
      icon: TrayIcon,
      title: `${plural(a.applications_waiting.count, 'application')} waiting`,
      to: '/applications',
      detail: a.applications_waiting.oldest_submitted_at
        ? `Oldest has waited ${formatAge(a.applications_waiting.oldest_submitted_at)}`
        : 'Waiting for review',
    },
    a.low_credit_stores.count > 0 && {
      tone: 'o',
      icon: CoinsIcon,
      title: `${plural(a.low_credit_stores.count, 'store')} low on credits`,
      detail: '5 or fewer parcel credits available',
      to: '/stores',
      filter: 'low_credit',
    },
    a.near_full_stores.count > 0 && {
      tone: 'a',
      icon: PackageIcon,
      title: `${plural(a.near_full_stores.count, 'store')} 90% full or more`,
      detail: 'Parcel space held or reserved',
      to: '/stores',
      filter: 'near_full',
    },
    a.unanswered_on_demand.count > 0 && {
      tone: 'a',
      icon: ClockIcon,
      title: `${plural(a.unanswered_on_demand.count, 'On-Demand request')} unanswered`,
      detail: 'Waiting for the store to accept',
      to: '/analytics',
      search: {
        tab: 'bookings',
        table: 'bookings',
        status: 'pending',
        types: 'on_demand',
      },
    },
    a.expiring_documents.count > 0 && {
      tone: 'a',
      icon: FileTextIcon,
      title: `${plural(a.expiring_documents.count, 'store document')} expire within 30 days`,
      detail: 'On approved stores, including any already expired',
    },
  ];
  return items.filter((item): item is Item => Boolean(item));
}

export function NeedsAttention({
  showAll,
  onShowAll,
}: {
  showAll: boolean;
  onShowAll: (all: boolean) => void;
}) {
  const attention = useQuery(attentionQuery);
  const data = attention.data;
  const items = data ? attentionItems(data) : [];
  const shown = showAll ? items : items.slice(0, 4);

  return (
    <section aria-labelledby="na">
      <div className="railh">
        <h2 id="na" className="h2">
          Needs attention
        </h2>
        {data && items.length > 0 && (
          <Sticker tone="r" label={`${items.length} items`}>
            {items.length}
          </Sticker>
        )}
        {data && (
          <span className="sub">
            {items.length
              ? 'most urgent first'
              : `Checked at ${formatTime(data.checked_at)}`}
          </span>
        )}
      </div>
      {attention.isError && !data ? (
        <div className="notice n-warn" role="alert">
          <WarningIcon size={18} aria-hidden="true" />
          <div>
            <b>Needs attention didn&apos;t load</b>
            <p>Nothing is shown rather than a guess. Try again in a moment.</p>
          </div>
          <div className="acts">
            <button
              type="button"
              className="btn sec sm"
              onClick={() => void attention.refetch()}
            >
              <ArrowClockwiseIcon size={16} aria-hidden="true" />
              Retry
            </button>
          </div>
        </div>
      ) : !data ? (
        <div className="tagrail" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={84} radius={12} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card allclear">
          <Stamp word="All clear" sub="Ayos lahat" />
          <div>
            <p className="h3">Nothing needs attention</p>
            <p className="text-sub">
              No applications waiting, nothing overdue, and the server is
              healthy.
            </p>
          </div>
        </div>
      ) : (
        <>
          <ul className="tagrail">
            {shown.map((item) => (
              <li key={item.title} className={`atag at-${item.tone}`}>
                <IconTile icon={item.icon} tone={item.tone} size="sm" />
                <b>
                  {item.to ? (
                    <Link
                      to={item.to}
                      search={
                        (item.search ??
                          (item.filter ? { filter: item.filter } : {})) as never
                      }
                      className="alink"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </b>
                <span className="go">{item.detail}</span>
              </li>
            ))}
          </ul>
          {items.length > 4 && (
            <button
              type="button"
              className="btn sec sm mt-2.5"
              aria-expanded={showAll}
              onClick={() => onShowAll(!showAll)}
            >
              {showAll ? (
                <CaretUpIcon size={16} aria-hidden="true" />
              ) : (
                <CaretDownIcon size={16} aria-hidden="true" />
              )}
              {showAll
                ? 'Show the top 4'
                : `${items.length - 4} more need attention`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Red is kept for the machine being unwell: a stale scheduler or queue, or jobs that failed. */
export function AlertBanner() {
  const { data } = useQuery(attentionQuery);
  if (!data) return null;
  const { scheduler, queue, failed_jobs_24h: failed } = data.system;
  if (!scheduler.stale && !queue.stale && !failed) return null;
  const stale = scheduler.stale
    ? ['scheduler', scheduler.last_seen_at]
    : queue.stale
      ? ['queue', queue.last_seen_at]
      : null;
  const lastSeen = stale?.[1] as string | null | undefined;

  return (
    <div className="notice n-bad" role="alert">
      <IconTile icon={WarningOctagonIcon} tone="r" size="sm" />
      <div>
        <b>
          {stale
            ? lastSeen
              ? `The ${stale[0]} hasn't checked in for ${formatAge(lastSeen)}`
              : `The ${stale[0]} has never checked in`
            : `${plural(failed, 'queued job')} failed in the last 24 hours`}
        </b>
        <p>
          {scheduler.stale
            ? 'Payment deadlines, On-Demand expiries and reminders may run late. '
            : ''}
          {queue.stale ? 'Notifications and emails may be delayed. ' : ''}
          {stale && failed
            ? `${plural(failed, 'queued job')} also failed.`
            : ''}
        </p>
      </div>
    </div>
  );
}

/** A healthy or needs-a-look tag for one system check. */
export function Health({
  ok,
  okText,
  badText,
}: {
  ok: boolean;
  okText: string;
  badText: string;
}) {
  return ok ? (
    <PriceTag kind="ok" icon={CheckCircleIcon}>
      {okText}
    </PriceTag>
  ) : (
    <PriceTag kind="bad" icon={WarningIcon}>
      {badText}
    </PriceTag>
  );
}

export function SystemDesk() {
  const attention = useQuery(attentionQuery);
  const system = attention.data?.system;
  const rows: [Icon, string, ReactNode][] = system
    ? [
        [
          CloudCheckIcon,
          'API',
          <Health
            key="api"
            ok={!attention.isError}
            okText="Healthy"
            badText="Not answering"
          />,
        ],
        [
          TimerIcon,
          'Scheduler',
          <Health
            key="s"
            ok={!system.scheduler.stale}
            okText="On time"
            badText={
              system.scheduler.last_seen_at
                ? `${formatAge(system.scheduler.last_seen_at)} late`
                : 'Never ran'
            }
          />,
        ],
        [
          StackIcon,
          'Queue',
          <Health
            key="q"
            ok={!system.queue.stale && !system.failed_jobs_24h}
            okText="0 failed"
            badText={
              system.failed_jobs_24h
                ? `${system.failed_jobs_24h} failed`
                : system.queue.last_seen_at
                  ? 'Not seen lately'
                  : 'Never ran'
            }
          />,
        ],
        [
          BellRingingIcon,
          'Push',
          system.push.delivery_rate === null ? (
            <PriceTag key="p" kind="neu">
              None in 24 h
            </PriceTag>
          ) : (
            <Health
              key="p"
              ok={system.push.delivery_rate >= 0.9}
              okText={`${Math.round(system.push.delivery_rate * 100)}% delivered`}
              badText={`${Math.round(system.push.delivery_rate * 100)}% delivered`}
            />
          ),
        ],
      ]
    : [];

  return (
    <section className="card" aria-labelledby="sys">
      <div className="dh">
        <IconTile icon={PulseIcon} tone="i" size="sm" />
        <h2 id="sys" className="h2">
          System
        </h2>
        <Link to="/system" className="more">
          Open System
          <ArrowRightIcon size={14} aria-hidden="true" />
        </Link>
      </div>
      {attention.isError && !system ? (
        <div className="empty">
          <p>Server health didn&apos;t load.</p>
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void attention.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : !system ? (
        <div className="grid gap-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={28} />
          ))}
        </div>
      ) : (
        <div className="syl">
          {rows.map(([Glyph, label, tag]) => (
            <div key={label}>
              <Glyph size={18} className="text-sub" aria-hidden="true" />
              <span>{label}</span>
              {tag}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
