import {
  ArrowClockwiseIcon,
  CalendarBlankIcon,
  CaretDownIcon,
  CheckIcon,
  FileTextIcon,
  FunnelIcon,
  ShieldCheckIcon,
  UsersIcon,
  WarningIcon,
  WifiSlashIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Fragment, useState } from 'react';
import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Radio,
  RadioGroup,
  Select,
  SelectValue,
} from 'react-aria-components';

import { PriceTag, Skeleton } from '@/components/kit';
import { Paging } from '@/components/list';
import { RangeDialog } from '@/features/analytics/Filters';
import { rangeOf } from '@/features/analytics/scope';
import { cx } from '@/lib/cx';
import { formatDate, manilaToday, plural } from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import type { AuditSearch } from '@/routes/_console/audit';

import {
  ACTION_GROUP_KEYS,
  ACTION_GROUPS,
  actionLabel,
  detail,
  metaOf,
  metaText,
  refused,
  ROLE_WORD,
  subjectText,
  typeParam,
  when,
  WHO,
  type AuditRow,
  type Who,
} from './actions';
import { auditQuery, type AuditQuery } from './api';

const PERIODS = {
  today: 'Today',
  '7d': '7 days',
  '30d': '30 days',
  '90d': '90 days',
} as const;
const ALL = '_all';

/** Who did what to what, refused or not. Every platform event, narrowed by the filters in the URL. */
export function AuditPage() {
  const search = useSearch({ from: '/_console/audit' });
  const navigate = useNavigate({ from: '/audit' });
  const online = useOnline();
  const [custom, setCustom] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());

  const set = (patch: Partial<AuditSearch>) =>
    void navigate({
      search: (prev) => ({ ...prev, page: 1, ...patch }),
      replace: true,
      resetScroll: false,
    });

  const range = rangeOf(search);
  const query: AuditQuery = {
    ...range,
    outcome: search.outcome === 'all' ? undefined : search.outcome,
    role: search.who === 'all' ? undefined : search.who,
    type: search.group ? typeParam(search.group) : undefined,
    user_id: search.user,
    page: search.page,
  };
  const list = useQuery(auditQuery(query));
  const today = manilaToday();
  const refusedToday = useQuery(
    auditQuery({
      outcome: 'refused',
      from: today,
      to: today,
      page: 1,
      per_page: 1,
    }),
  );

  const latest = refusedToday.data?.items[0];
  const fact = !refusedToday.data
    ? 'Every change, and every refused attempt'
    : refusedToday.data.total === 0
      ? 'No refused attempts today'
      : `${plural(refusedToday.data.total, 'refused attempt')} today${
          latest
            ? `: the latest, ${actionLabel(latest.action).toLowerCase()} at ${when(latest.occurred_at)}`
            : ''
        }`;

  const items = list.data?.items ?? [];
  const person = search.user
    ? (items.find((r) => r.actor?.id === search.user)?.actor?.name ??
      `person #${search.user}`)
    : null;
  const filtered =
    search.outcome !== 'all' ||
    search.who !== 'all' ||
    Boolean(search.group || search.user);
  const toggle = (id: number) =>
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const periodLabel =
    search.period === 'custom'
      ? `${formatDate(range.from)} to ${formatDate(range.to)}`
      : PERIODS[search.period];

  return (
    <>
      <header className="phead teal">
        <span className="pgi" aria-hidden="true">
          <ShieldCheckIcon size={28} weight="duotone" />
        </span>
        <div>
          <h1>Audit log</h1>
          <p>{fact}</p>
        </div>
      </header>

      <div className="content">
        {!online && (
          <div className="notice n-warn" role="status">
            <WifiSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>You&apos;re offline</b>
              <p>The log shows what last loaded.</p>
            </div>
          </div>
        )}

        <div className="tools">
          <RadioGroup
            className="seg"
            aria-label="Outcome"
            orientation="horizontal"
            value={search.outcome}
            onChange={(outcome) =>
              set({ outcome: outcome as AuditSearch['outcome'] })
            }
          >
            <Radio value="all">Everything</Radio>
            <Radio value="success">Succeeded only</Radio>
            <Radio value="refused">Refused only</Radio>
          </RadioGroup>
          <span className="ml-auto" />
          <Select
            aria-label="Period"
            selectedKey={search.period === 'custom' ? 'custom' : search.period}
            onSelectionChange={(key) =>
              key === 'custom'
                ? setCustom(true)
                : set({
                    period: key as AuditSearch['period'],
                    from: undefined,
                    to: undefined,
                  })
            }
          >
            <Button className="fchip tall">
              <CalendarBlankIcon size={14} aria-hidden="true" />
              <span>{periodLabel}</span>
              <CaretDownIcon size={14} aria-hidden="true" className="ml-auto" />
            </Button>
            <Popover placement="bottom end" offset={6}>
              <ListBox className="menu opts">
                {Object.entries(PERIODS).map(([id, label]) => (
                  <ListBoxItem key={id} id={id}>
                    {label}
                  </ListBoxItem>
                ))}
                <ListBoxItem id="custom">Custom range…</ListBoxItem>
              </ListBox>
            </Popover>
          </Select>
          <Select
            aria-label="Actions"
            selectedKey={search.group ?? ALL}
            onSelectionChange={(key) =>
              set({
                group: key === ALL ? undefined : (key as AuditSearch['group']),
              })
            }
          >
            <Button className={cx('fchip tall', search.group && 'on')}>
              <FunnelIcon size={14} aria-hidden="true" />
              <SelectValue />
              <CaretDownIcon size={14} aria-hidden="true" className="ml-auto" />
            </Button>
            <Popover placement="bottom end" offset={6}>
              <ListBox className="menu opts">
                <ListBoxItem id={ALL}>All actions</ListBoxItem>
                {ACTION_GROUP_KEYS.map((g) => (
                  <ListBoxItem key={g} id={g}>
                    {ACTION_GROUPS[g][0]}
                  </ListBoxItem>
                ))}
              </ListBox>
            </Popover>
          </Select>
          <Select
            aria-label="Whose events"
            selectedKey={search.who}
            onSelectionChange={(key) => set({ who: key as Who })}
          >
            <Button className={cx('fchip tall', search.who !== 'all' && 'on')}>
              <UsersIcon size={14} aria-hidden="true" />
              <SelectValue />
              <CaretDownIcon size={14} aria-hidden="true" className="ml-auto" />
            </Button>
            <Popover placement="bottom end" offset={6}>
              <ListBox className="menu opts">
                {(Object.keys(WHO) as Who[]).map((w) => (
                  <ListBoxItem key={w} id={w}>
                    {WHO[w]}
                  </ListBoxItem>
                ))}
              </ListBox>
            </Popover>
          </Select>
          {person && (
            <button
              type="button"
              className="fchip tall on"
              style={{ width: 'auto' }}
              onClick={() => set({ user: undefined })}
              aria-label={`Show everyone, not only ${person}`}
            >
              Only {person}
              <XIcon size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        {list.isError && !list.data ? (
          <div className="notice n-warn" role="alert">
            <WarningIcon size={18} aria-hidden="true" />
            <div>
              <b>The audit log didn&apos;t load</b>
              <p>{list.error.message}</p>
            </div>
            <div className="acts">
              <button
                type="button"
                className="btn sec sm"
                onClick={() => void list.refetch()}
              >
                <ArrowClockwiseIcon size={16} aria-hidden="true" />
                Retry
              </button>
            </div>
          </div>
        ) : !list.data ? (
          <section
            className="card flush"
            aria-busy="true"
            aria-label="Loading the audit log"
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skrow">
                <Skeleton width="10%" />
                <Skeleton width="16%" />
                <Skeleton width="30%" />
                <Skeleton width="20%" />
              </div>
            ))}
          </section>
        ) : items.length === 0 ? (
          <section className="card empty">
            <span className="itl lg itl-n" aria-hidden="true">
              <FileTextIcon size={26} weight="duotone" />
            </span>
            <b>Nothing matches</b>
            <p>
              No{' '}
              {search.outcome === 'refused'
                ? 'refused '
                : search.outcome === 'success'
                  ? 'successful '
                  : ''}
              events
              {search.group
                ? ` in ${ACTION_GROUPS[search.group][0].toLowerCase()}`
                : ''}
              {search.who !== 'all'
                ? ` by ${WHO[search.who].toLowerCase()}`
                : ''}
              {person ? ` by ${person}` : ''} for {periodLabel.toLowerCase()}.
            </p>
            {filtered || search.period !== '90d' ? (
              <button
                type="button"
                className="btn sec sm"
                onClick={() =>
                  set(
                    filtered
                      ? {
                          outcome: 'all',
                          who: 'all',
                          group: undefined,
                          user: undefined,
                        }
                      : { period: '90d', from: undefined, to: undefined },
                  )
                }
              >
                {filtered ? 'Clear filters' : 'Look back 90 days'}
              </button>
            ) : null}
          </section>
        ) : (
          <section className="card flush" aria-label="Audit events">
            <div className="tscroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th scope="col" aria-sort="descending">
                      When
                    </th>
                    <th scope="col">Who</th>
                    <th scope="col">Action</th>
                    <th scope="col">On</th>
                    <th scope="col">Outcome</th>
                    <th scope="col">
                      <span className="vh">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <Event
                      key={row.id}
                      row={row}
                      open={open.has(row.id)}
                      onToggle={() => toggle(row.id)}
                      onPerson={(user) => set({ user })}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <Paging
              page={list.data.page}
              lastPage={list.data.lastPage}
              shown={items.length}
              total={list.data.total}
              onPage={(page) => set({ page })}
            />
          </section>
        )}
      </div>

      {custom && (
        <RangeDialog
          open
          initial={range}
          onClose={() => setCustom(false)}
          onApply={(r) => {
            setCustom(false);
            set({ period: 'custom', ...r });
          }}
        />
      )}
    </>
  );
}

function Event({
  row,
  open,
  onToggle,
  onPerson,
}: {
  row: AuditRow;
  open: boolean;
  onToggle: () => void;
  onPerson: (user: number) => void;
}) {
  const meta = metaOf(row);
  const no = refused(row);
  const about = detail(row);
  const entries = Object.entries(meta ?? {}).filter(
    ([k]) => !(no && (k === 'code' || k === 'message')),
  );
  const id = `ev-${row.id}`;
  return (
    <Fragment>
      <tr className={cx(open && 'open')}>
        <td className="sub whitespace-nowrap">{when(row.occurred_at)}</td>
        <td className="stk2">
          {row.actor ? (
            <>
              <button
                type="button"
                className="who-btn"
                onClick={() => onPerson(row.actor!.id)}
                aria-label={`Only ${row.actor.name}'s events`}
              >
                {row.actor.name || `Account #${row.actor.id}`}
              </button>
              <small>{ROLE_WORD[row.actor.role] ?? row.actor.role}</small>
            </>
          ) : (
            <>
              <b>System</b>
              <small>Scheduled job</small>
            </>
          )}
        </td>
        <td className="stk2">
          <b>{actionLabel(row.action)}</b>
          <small>{row.action}</small>
        </td>
        <td className="stk2">
          {subjectText(row) ?? '—'}
          {about && <small>{about}</small>}
        </td>
        <td>
          {no ? (
            <PriceTag kind="bad" icon={XIcon}>
              Refused
            </PriceTag>
          ) : (
            <PriceTag kind="ok" icon={CheckIcon}>
              Succeeded
            </PriceTag>
          )}
        </td>
        <td className="r">
          {(no || entries.length > 0) && (
            <button
              type="button"
              className="xbtn"
              aria-expanded={open}
              aria-controls={id}
              aria-label={open ? 'Hide details' : 'Show details'}
              onClick={onToggle}
            >
              <CaretDownIcon
                size={16}
                aria-hidden="true"
                style={{ transform: open ? 'rotate(180deg)' : undefined }}
              />
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr className="xrow open" id={id}>
          <td />
          <td colSpan={5}>
            {no && (
              <div className="notice n-neu mb-2">
                <FileTextIcon size={18} aria-hidden="true" />
                <p>
                  {typeof meta?.message === 'string' && (
                    <>
                      <b>Refused.</b> &ldquo;{meta.message}&rdquo;{' '}
                    </>
                  )}
                  {typeof meta?.code === 'string' && <>Code {meta.code}.</>}
                </p>
              </div>
            )}
            {entries.length > 0 && (
              <dl className="kv pb-2">
                {entries.map(([k, v]) => (
                  <Fragment key={k}>
                    <dt>{k.replace(/_/g, ' ')}</dt>
                    <dd className="break-words">{metaText(v)}</dd>
                  </Fragment>
                ))}
              </dl>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
}
