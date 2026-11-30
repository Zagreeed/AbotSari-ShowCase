import {
  ArrowClockwiseIcon,
  BellRingingIcon,
  ClockIcon,
  FileTextIcon,
  GearIcon,
  type Icon,
  StackIcon,
  TimerIcon,
  WarningCircleIcon,
  WarningIcon,
  WifiSlashIcon,
} from '@phosphor-icons/react';
import {
  keepPreviousData,
  queryOptions,
  useQuery,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';

import { IconTile, PriceTag, Skeleton, Stamp } from '@/components/kit';
import { Paging } from '@/components/list';
import {
  actionLabel,
  subjectText,
  when,
  type AuditRow,
} from '@/features/audit/actions';
import { activityQuery, type AuditQuery } from '@/features/audit/api';
import { Health } from '@/features/overview/Attention';
import {
  attentionQuery,
  type AttentionData,
} from '@/features/overview/queries';
import type { components } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import {
  addDays,
  formatAge,
  formatCount,
  manilaToday,
  plural,
} from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import type { SystemSearch } from '@/routes/_console/system';

type Alert = components['schemas']['AdminAlertResource'];
const ALERTS_PER_PAGE = 10;

const alertsQuery = (page: number) =>
  queryOptions({
    queryKey: ['system', 'alerts', page],
    queryFn: () =>
      call(
        api().GET('/admin/alerts', {
          params: { query: { page, per_page: ALERTS_PER_PAGE } },
        }),
      ).then((b) => ({
        items: b.data as Alert[],
        page: b.meta.current_page,
        lastPage: b.meta.last_page,
        total: b.meta.total,
      })),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

/** The activity log's type chips, as the API's role or action-prefix filters. */
const TYPES: Record<SystemSearch['type'], [string, Partial<AuditQuery>]> = {
  all: ['All types', {}],
  admin: ['Admin actions', { role: 'administrator' }],
  payments: [
    'Payments',
    {
      type: 'payment.,credit.purchase.,credit_purchase.,courier_settlement.,deferred_cod.',
    },
  ],
  signins: [
    'Sign-ins',
    { type: 'administrator.login,account.verif,account.password,device.' },
  ],
  bookings: ['Bookings', { type: 'booking.,booking_qr.,parcel.,claim' }],
};
const PERIODS: Record<SystemSearch['period'], [string, number]> = {
  today: ['Today', 1],
  '7d': ['7 days', 7],
  '30d': ['30 days', 30],
};

/** The chip on each log row: whose kind of event it is. */
function kindOf(row: AuditRow): [string, string] {
  const a = row.action;
  if (
    /^(administrator\.login|account\.verif|account\.password|device\.)/.test(a)
  )
    return ['sign', 'Sign-in'];
  if (
    /^(payment\.|credit\.purchase\.|credit_purchase\.|courier_settlement\.|deferred_cod\.)/.test(
      a,
    )
  )
    return ['pay', 'Payment'];
  if (row.actor?.role === 'administrator') return ['adm', 'Admin'];
  if (!row.actor) return ['job', 'Job'];
  if (/^(booking|parcel\.|claim)/.test(a)) return ['bk', 'Booking'];
  return ['job', 'Activity'];
}

/** One line for the tarp: what is late or failing, or that everything checked in. */
function factOf(a: AttentionData | undefined) {
  if (!a) return 'Server health, alerts and recent activity';
  const s = a.system;
  const parts = [
    s.scheduler.stale &&
      (s.scheduler.last_seen_at
        ? `the scheduler last ran ${formatAge(s.scheduler.last_seen_at)} ago`
        : 'the scheduler has never run'),
    s.queue.stale &&
      (s.queue.last_seen_at
        ? `the queue worker last ran ${formatAge(s.queue.last_seen_at)} ago`
        : 'the queue worker has never run'),
    s.failed_jobs_24h > 0 &&
      `${plural(s.failed_jobs_24h, 'job')} failed in the last 24 h`,
  ].filter(Boolean) as string[];
  if (!parts.length) return 'Every worker checked in within the last 5 minutes';
  const text = parts.join(' and ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Server health, the alerts that need a look, and what happened lately. Teal: an insight page. */
export function SystemPage() {
  const search = useSearch({ from: '/_console/system' });
  const navigate = useNavigate({ from: '/system' });
  const online = useOnline();
  const attention = useQuery(attentionQuery);

  const set = (patch: Partial<SystemSearch>) =>
    void navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
      resetScroll: false,
    });

  return (
    <>
      <header className="phead teal">
        <span className="pgi" aria-hidden="true">
          <GearIcon size={28} weight="duotone" />
        </span>
        <div>
          <h1>System</h1>
          <p>{factOf(attention.data)}</p>
        </div>
      </header>
      <div className="content">
        {!online && (
          <div className="notice n-warn" role="status">
            <WifiSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>You&apos;re offline</b>
              <p>
                Health and alerts show what last loaded. They refresh by
                themselves when you reconnect.
              </p>
            </div>
          </div>
        )}
        <HealthCards attention={attention} />
        <Alerts page={search.apage} onPage={(apage) => set({ apage })} />
        <Activity search={search} set={set} />
      </div>
    </>
  );
}

function HealthCards({
  attention,
}: {
  attention: UseQueryResult<AttentionData>;
}) {
  const s = attention.data?.system;
  if (attention.isError && !s)
    return (
      <div className="notice n-warn" role="alert">
        <WarningIcon size={18} aria-hidden="true" />
        <div>
          <b>Server health didn&apos;t load</b>
          <p>{attention.error.message}</p>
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
    );
  if (!s)
    return (
      <div className="sysh" aria-busy="true" aria-label="Loading server health">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={96} radius={14} />
        ))}
      </div>
    );

  const seen = (at: string | null) => (at ? `${formatAge(at)} ago` : 'Never');
  const cards: [Icon, string, string, ReactNode][] = [
    [
      TimerIcon,
      'Scheduler',
      seen(s.scheduler.last_seen_at),
      <Health
        key="s"
        ok={!s.scheduler.stale}
        okText="Healthy"
        badText="Needs a look"
      />,
    ],
    [
      StackIcon,
      'Queue worker',
      seen(s.queue.last_seen_at),
      <Health
        key="q"
        ok={!s.queue.stale}
        okText="Healthy"
        badText="Needs a look"
      />,
    ],
    [
      WarningCircleIcon,
      'Failed jobs, last 24 h',
      s.failed_jobs_24h ? formatCount(s.failed_jobs_24h) : 'None',
      <Health
        key="f"
        ok={!s.failed_jobs_24h}
        okText="Healthy"
        badText="Needs a look"
      />,
    ],
    [
      BellRingingIcon,
      'Push delivery, last 24 h',
      s.push.delivery_rate === null
        ? 'None sent'
        : `${Math.round(s.push.delivery_rate * 100)}% of ${formatCount(s.push.sent)}`,
      s.push.delivery_rate === null ? (
        <PriceTag key="p" kind="neu">
          Quiet
        </PriceTag>
      ) : (
        <Health
          key="p"
          ok={s.push.delivery_rate >= 0.9}
          okText="Healthy"
          badText={`${formatCount(s.push.failed)} failed`}
        />
      ),
    ],
  ];
  return (
    <div className="sysh">
      {cards.map(([Glyph, name, value, tag]) => (
        <section key={name} className="card" aria-label={name}>
          <div className="flex items-center gap-2">
            <IconTile icon={Glyph} tone="i" size="sm" />
            <b>{name}</b>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="mid" style={{ marginTop: 0 }}>
              {value}
            </span>
            <span className="ml-auto">{tag}</span>
          </div>
        </section>
      ))}
    </div>
  );
}

/** Timestamps read as Manila day and time, like the When column. */
const contextText = (context: Alert['context']) =>
  Object.entries(context)
    .map(
      ([k, v]) =>
        `${k.replace(/_/g, ' ')}: ${
          typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)
            ? when(v)
            : String(v)
        }`,
    )
    .join(', ');

function Alerts({
  page,
  onPage,
}: {
  page: number;
  onPage: (p: number) => void;
}) {
  const alerts = useQuery(alertsQuery(page));
  const data = alerts.data;
  return (
    <section className="card flush" aria-labelledby="alerts-h">
      <div className="dh" style={{ padding: '14px 18px' }}>
        <IconTile icon={WarningIcon} tone="r" size="sm" />
        <h2 id="alerts-h" className="h2">
          Alerts
        </h2>
        {data && (
          <span className="sub text-[13px] font-semibold">
            {data.total ? `${formatCount(data.total)} open` : 'None'}
          </span>
        )}
      </div>
      {alerts.isError && !data ? (
        <div className="empty">
          <p>The alerts didn&apos;t load. {alerts.error.message}</p>
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void alerts.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : !data ? (
        <div aria-busy="true" aria-label="Loading alerts">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skrow">
              <Skeleton width="10%" />
              <Skeleton width="40%" />
              <Skeleton width="25%" />
            </div>
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <div className="empty">
          <Stamp word="Running" sub="Ayos lahat" />
          <p className="h3 mt-2">No alerts</p>
          <p>
            The scheduler and queue worker checked in on time and no jobs or
            notifications failed.
          </p>
        </div>
      ) : (
        <>
          <div className="tscroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">Severity</th>
                  <th scope="col">What happened</th>
                  <th scope="col">Details</th>
                  <th scope="col" aria-sort="descending">
                    When
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {a.severity === 'error' ? (
                        <PriceTag kind="bad" icon={WarningCircleIcon}>
                          Error
                        </PriceTag>
                      ) : (
                        <PriceTag kind="wait" icon={ClockIcon}>
                          Warning
                        </PriceTag>
                      )}
                    </td>
                    <td>
                      <b>{a.message}</b>
                    </td>
                    <td className="sub">{contextText(a.context)}</td>
                    <td className="sub whitespace-nowrap">
                      {when(a.occurred_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paging
            page={data.page}
            lastPage={data.lastPage}
            shown={data.items.length}
            total={data.total}
            onPage={onPage}
          />
        </>
      )}
    </section>
  );
}

function Activity({
  search,
  set,
}: {
  search: SystemSearch;
  set: (patch: Partial<SystemSearch>) => void;
}) {
  const today = manilaToday();
  const [periodLabel, days] = PERIODS[search.period];
  const query: AuditQuery = {
    from: addDays(today, -(days - 1)),
    to: today,
    page: search.page,
    ...TYPES[search.type][1],
  };
  const log = useQuery(activityQuery(query));
  const data = log.data;
  const [typeLabel] = TYPES[search.type];

  return (
    <section className="card flush" aria-labelledby="log-h">
      <div className="dh" style={{ padding: '14px 18px' }}>
        <IconTile icon={FileTextIcon} tone="t" size="sm" />
        <h2 id="log-h" className="h2">
          Activity log
        </h2>
        <span className="sub text-[13px] font-semibold">
          What went through; refused attempts are in the Audit log
        </span>
      </div>
      <div className="tools" style={{ padding: '0 18px 12px' }}>
        <RadioGroup
          className="seg"
          aria-label="Type"
          orientation="horizontal"
          value={search.type}
          onChange={(type) =>
            set({ type: type as SystemSearch['type'], page: 1 })
          }
        >
          {(Object.keys(TYPES) as SystemSearch['type'][]).map((t) => (
            <Radio key={t} value={t}>
              {TYPES[t][0]}
            </Radio>
          ))}
        </RadioGroup>
        <RadioGroup
          className="seg ml-auto"
          aria-label="Period"
          orientation="horizontal"
          value={search.period}
          onChange={(period) =>
            set({ period: period as SystemSearch['period'], page: 1 })
          }
        >
          {(Object.keys(PERIODS) as SystemSearch['period'][]).map((p) => (
            <Radio key={p} value={p}>
              {PERIODS[p][0]}
            </Radio>
          ))}
        </RadioGroup>
      </div>
      {log.isError && !data ? (
        <div className="empty">
          <p>The activity log didn&apos;t load. {log.error.message}</p>
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void log.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : !data ? (
        <div aria-busy="true" aria-label="Loading activity">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skrow">
              <Skeleton width="10%" />
              <Skeleton width="10%" />
              <Skeleton width="45%" />
            </div>
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <div className="empty">
          <p className="h3">
            No {search.type === 'all' ? 'activity' : typeLabel.toLowerCase()}{' '}
            {search.period === 'today' ? 'today' : `in the last ${periodLabel}`}
          </p>
          <p>Widen the time range or pick another type.</p>
          {search.period !== '30d' && (
            <button
              type="button"
              className="btn sec sm"
              onClick={() => set({ period: '30d', page: 1 })}
            >
              Last 30 days
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="tscroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col" aria-sort="descending">
                    Time
                  </th>
                  <th scope="col">Type</th>
                  <th scope="col">Who</th>
                  <th scope="col">What happened</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row) => {
                  const [kind, word] = kindOf(row);
                  return (
                    <tr key={row.id}>
                      <td className="sub whitespace-nowrap">
                        {when(row.occurred_at)}
                      </td>
                      <td>
                        <span className={`ty2 ${kind}`}>{word}</span>
                      </td>
                      <td>{row.actor?.name || 'System'}</td>
                      <td>
                        {actionLabel(row.action)}
                        {subjectText(row) ? `: ${subjectText(row)}` : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Paging
            page={data.page}
            lastPage={data.lastPage}
            shown={data.items.length}
            total={data.total}
            onPage={(page) => set({ page })}
          />
        </>
      )}
    </section>
  );
}
