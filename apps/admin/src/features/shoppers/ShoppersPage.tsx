import {
  ArrowClockwiseIcon,
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  CaretDownIcon,
  CaretRightIcon,
  CaretUpIcon,
  ChartBarIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  InfoIcon,
  LockIcon,
  SealCheckIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
  WarningIcon,
  WifiSlashIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';

import { IconTile, PriceTag, Skeleton } from '@/components/kit';
import {
  BulkBar,
  ExportButton,
  FilterTags,
  Paging,
  SearchBox,
  type FilterTag,
} from '@/components/list';
import { overviewQuery, rangesFor } from '@/features/overview/queries';
import { cx } from '@/lib/cx';
import { useDensity, type Density } from '@/lib/density';
import {
  eachDay,
  formatCount,
  formatJoined,
  formatPeso,
  manilaToday,
  percentChange,
  plural,
} from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import type { ShoppersSearch } from '@/routes/_console/shoppers/index';

import {
  exportShoppers,
  shopperCountsQuery,
  shoppersQuery,
  type Account,
  type ShopperFilter,
} from './api';
import { daysLate, initials } from './parts';

const EMPTY: Record<ShopperFilter, string> = {
  all: 'No shopper has signed up yet.',
  active: 'No shopper account is active.',
  not_verified: 'Every shopper has verified their email.',
  deactivated: 'No shopper account is deactivated.',
  cod_overdue: 'No Deferred COD repayment is overdue.',
};

export function ShoppersPage() {
  const search = useSearch({ from: '/_console/shoppers/' });
  const navigate = useNavigate({ from: '/shoppers/' });
  const online = useOnline();
  const density = useDensity((s) => s.density);
  const setDensity = useDensity((s) => s.setDensity);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const set = useCallback(
    (patch: Partial<ShoppersSearch>) => {
      setPicked(new Set());
      void navigate({
        search: (prev) => ({ ...prev, page: 1, ...patch }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );
  const onSearch = useCallback((q: string | undefined) => set({ q }), [set]);

  const args = {
    filter: search.filter,
    q: search.q,
    sort: search.sort,
    page: search.page,
  };
  const list = useQuery(shoppersQuery(args));
  const counts = useQuery(shopperCountsQuery);
  const c = counts.data;
  const cod = search.filter === 'cod_overdue';

  const tags: FilterTag<ShopperFilter>[] = [
    {
      id: 'all',
      label: 'All shoppers',
      icon: UsersIcon,
      tone: 't',
      count: c?.all,
    },
    {
      id: 'active',
      label: 'Active',
      icon: CheckCircleIcon,
      tone: 't',
      count: c?.active,
    },
    {
      id: 'not_verified',
      label: 'Not verified',
      icon: EnvelopeSimpleIcon,
      tone: 'a',
      count: c?.not_verified,
    },
    {
      id: 'deactivated',
      label: 'Deactivated',
      icon: LockIcon,
      tone: 'n',
      count: c?.deactivated,
    },
    {
      id: 'cod_overdue',
      label: 'Deferred COD overdue',
      icon: WalletIcon,
      tone: 'a',
      count: c?.cod_overdue.count,
    },
  ];

  const fact = !c
    ? counts.isError
      ? "Shopper counts didn't load"
      : 'Counting shoppers…'
    : cod
      ? `${formatPeso(c.cod_overdue.amount)} Deferred COD overdue across ${plural(c.cod_overdue.count, 'shopper')}`
      : c.not_verified
        ? `${plural(c.not_verified, 'account')} not verified yet`
        : `${plural(c.all, 'shopper')}, all verified`;

  const items = list.data?.items ?? [];
  const allPicked = items.length > 0 && items.every((a) => picked.has(a.id));
  const toggle = (id: number) =>
    setPicked((now) => {
      const next = new Set(now);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const sortBy = (column: 'joined' | 'name') =>
    set({
      sort:
        column === 'name'
          ? search.sort === 'name'
            ? '-name'
            : 'name'
          : search.sort === 'newest'
            ? 'oldest'
            : 'newest',
    });
  const ariaSort = (column: 'joined' | 'name') =>
    column === 'name'
      ? search.sort === 'name'
        ? 'ascending'
        : search.sort === '-name'
          ? 'descending'
          : undefined
      : search.sort === 'oldest'
        ? 'ascending'
        : search.sort === 'newest'
          ? 'descending'
          : undefined;

  return (
    <>
      <header className="phead teal">
        <span className="pgi" aria-hidden="true">
          <UsersIcon size={28} weight="duotone" />
        </span>
        <div>
          <h1>Online Shoppers</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          <ExportButton
            fetchFile={() => exportShoppers(args)}
            fileName={`shoppers-${manilaToday()}.xlsx`}
          />
        </div>
      </header>

      <div className="content">
        {!online && (
          <div className="notice n-warn" role="status">
            <WifiSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>You&apos;re offline</b>
              <p>The list shows what last loaded. Changes need the server.</p>
            </div>
          </div>
        )}

        <FilterTags
          label="Show shoppers"
          tags={tags}
          value={search.filter}
          onChange={(filter) => set({ filter })}
        />

        <div className="shg">
          <div className="grid min-w-0 content-start gap-4">
            <div className="tools">
              <SearchBox
                label="Search shoppers"
                placeholder="Name or email"
                value={search.q}
                onChange={onSearch}
              />
              <RadioGroup
                className="seg ml-auto"
                aria-label="Row density"
                orientation="horizontal"
                value={density}
                onChange={(value) => setDensity(value as Density)}
              >
                <Radio value="comfortable">Comfortable</Radio>
                <Radio value="compact">Compact</Radio>
              </RadioGroup>
            </div>

            {cod && c && c.cod_overdue.count > 0 && (
              <div className="notice n-warn">
                <WalletIcon size={18} aria-hidden="true" />
                <div>
                  <b>
                    {formatPeso(c.cod_overdue.amount)} overdue across{' '}
                    {plural(c.cod_overdue.count, 'shopper')}
                  </b>
                  <p>
                    {items
                      .filter((a) => a.cod_overdue)
                      .slice(0, 3)
                      .map(
                        (a) =>
                          `${a.name} owes ${formatPeso(a.cod_overdue!.amount)}${lateText(a)}`,
                      )
                      .join('; ')}
                    {items.some((a) => a.cod_overdue) && '. '}
                    Each repays at the store counter at their next pickup. Open
                    a shopper to see the bookings behind it. Head office never
                    collects this money.
                  </p>
                </div>
              </div>
            )}

            {picked.size > 0 && (
              <BulkBar
                count={picked.size}
                noun={picked.size === 1 ? 'shopper' : 'shoppers'}
                onClear={() => setPicked(new Set())}
              >
                <ExportButton
                  className="btn sec sm"
                  label="Export selected"
                  fetchFile={() => exportShoppers(args, [...picked])}
                  fileName={`shoppers-selected-${manilaToday()}.xlsx`}
                />
              </BulkBar>
            )}

            {list.isError && !list.data ? (
              <div className="notice n-warn" role="alert">
                <WarningIcon size={18} aria-hidden="true" />
                <div>
                  <b>The shoppers didn&apos;t load</b>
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
                aria-label="Loading shoppers"
              >
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="skrow">
                    <Skeleton width="28px" height={28} radius={14} />
                    <Skeleton width="25%" />
                    <Skeleton width="35%" />
                  </div>
                ))}
              </section>
            ) : items.length === 0 ? (
              <section className="card empty">
                <span className="itl lg itl-n" aria-hidden="true">
                  <UsersIcon size={27} weight="duotone" />
                </span>
                <b>No shoppers here</b>
                <p>
                  {search.q
                    ? `Nothing matches "${search.q}".`
                    : EMPTY[search.filter]}
                </p>
                {(search.q || search.filter !== 'all') && (
                  <button
                    type="button"
                    className="btn sec sm"
                    onClick={() => set({ q: undefined, filter: 'all' })}
                  >
                    Show all shoppers
                  </button>
                )}
              </section>
            ) : (
              <section
                className="card flush"
                aria-busy={list.isFetching || undefined}
              >
                <div className="tscroll">
                  <table
                    className={cx(
                      'tbl roster',
                      density === 'compact' && 'compact',
                    )}
                  >
                    <thead>
                      <tr>
                        <th scope="col" aria-sort={ariaSort('name')}>
                          <span className="who">
                            <input
                              type="checkbox"
                              className="ckb"
                              aria-label="Select all shoppers on this page"
                              checked={allPicked}
                              onChange={() =>
                                setPicked(
                                  allPicked
                                    ? new Set()
                                    : new Set(items.map((a) => a.id)),
                                )
                              }
                            />
                            <button
                              type="button"
                              className={cx('thsort', ariaSort('name') && 'on')}
                              onClick={() => sortBy('name')}
                            >
                              Shopper
                              {search.sort === '-name' ? (
                                <CaretUpIcon size={12} aria-hidden="true" />
                              ) : (
                                <CaretDownIcon size={12} aria-hidden="true" />
                              )}
                            </button>
                          </span>
                        </th>
                        <th scope="col">Email</th>
                        <th scope="col" className="r">
                          Bookings
                        </th>
                        <th scope="col">Status</th>
                        <th scope="col" aria-sort={ariaSort('joined')}>
                          <button
                            type="button"
                            className={cx('thsort', ariaSort('joined') && 'on')}
                            onClick={() => sortBy('joined')}
                          >
                            Joined
                            {search.sort === 'oldest' ? (
                              <CaretUpIcon size={12} aria-hidden="true" />
                            ) : (
                              <CaretDownIcon size={12} aria-hidden="true" />
                            )}
                          </button>
                        </th>
                        <th scope="col">
                          <span className="vh">Open</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((account, i) => (
                        <tr
                          key={account.id}
                          className={cx(
                            !account.is_active && 'off',
                            picked.has(account.id) && 'picked',
                          )}
                        >
                          <td>
                            <span className="who">
                              <input
                                type="checkbox"
                                className="ckb"
                                aria-label={`Select ${account.name}`}
                                checked={picked.has(account.id)}
                                onChange={() => toggle(account.id)}
                              />
                              <span
                                className={cx('av', i % 2 ? 'av-o' : 'av-t')}
                                aria-hidden="true"
                              >
                                {initials(account.name)}
                              </span>
                              <b className="trunc" title={account.name}>
                                {account.name}
                              </b>
                            </span>
                          </td>
                          <td>
                            <span
                              className={cx(
                                'vf',
                                !account.email_verified && 'no',
                              )}
                            >
                              {account.email_verified ? (
                                <SealCheckIcon
                                  size={16}
                                  weight="fill"
                                  aria-hidden="true"
                                />
                              ) : (
                                <EnvelopeSimpleIcon
                                  size={16}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="vh">
                                {account.email_verified
                                  ? 'Verified: '
                                  : 'Not verified: '}
                              </span>
                              <span className="trunc" title={account.email}>
                                {account.email}
                              </span>
                            </span>
                          </td>
                          <td className="r">
                            <b>{formatCount(account.bookings_count ?? 0)}</b>
                          </td>
                          <td>
                            <StatusTag account={account} />
                          </td>
                          <td className="nowrap sub">
                            {account.created_at
                              ? formatJoined(account.created_at)
                              : '–'}
                          </td>
                          <td className="r">
                            <Link
                              to="/shoppers/$accountId"
                              params={{ accountId: String(account.id) }}
                              className="chev"
                              aria-label={`Open ${account.name}`}
                            >
                              <CaretRightIcon size={16} aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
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

            <p className="help flex items-center gap-2">
              <InfoIcon size={16} aria-hidden="true" />
              Store owners are reached from their store. Administrators are
              managed outside this console.
            </p>
          </div>

          <aside
            className="grid content-start gap-4"
            aria-label="Shopper summary"
          >
            <ShopperMix counts={c} />
            <NewShoppers />
          </aside>
        </div>
      </div>
    </>
  );
}

const lateText = (account: Account) => {
  const late = account.cod_overdue?.since
    ? daysLate(account.cod_overdue.since)
    : 0;
  return late > 0 ? `, ${plural(late, 'day')} late` : '';
};

function StatusTag({ account }: { account: Account }) {
  if (account.cod_overdue)
    return (
      <PriceTag kind="bad">
        {formatPeso(account.cod_overdue.amount)} overdue
        {lateText(account).replace(', ', ' · ')}
      </PriceTag>
    );
  return account.is_active ? (
    <PriceTag kind="ok" icon={CheckCircleIcon}>
      Active
    </PriceTag>
  ) : (
    <PriceTag kind="neu" icon={LockIcon}>
      Deactivated
    </PriceTag>
  );
}

function ShopperMix({
  counts,
}: {
  counts:
    | { all: number; active: number; not_verified: number; deactivated: number }
    | undefined;
}) {
  const rows: [string, number, string][] = counts
    ? [
        ['Active', counts.active, 'pl-t'],
        ['Not verified', counts.not_verified, 'pl-a'],
        ['Deactivated', counts.deactivated, 'pl-n'],
      ]
    : [];
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <section className="card" aria-labelledby="mix-h">
      <h2 id="mix-h" className="h2 mb-3">
        <IconTile icon={ChartBarIcon} tone="t" size="sm" />
        Shopper mix
      </h2>
      {!counts ? (
        <div className="grid gap-2">
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </div>
      ) : (
        <>
          <ul className="hbars">
            {rows.map(([label, n, tone]) => (
              <li key={label}>
                <span>{label}</span>
                <span className="hb" aria-hidden="true">
                  <i
                    className={tone}
                    style={{ width: `${(n / max) * 100}%` }}
                  />
                </span>
                <b>{formatCount(n)}</b>
              </li>
            ))}
          </ul>
          <p className="help mt-2">
            {counts.all
              ? `${Math.round((counts.active / counts.all) * 100)}% of accounts are active.`
              : 'No shoppers yet.'}
          </p>
        </>
      )}
    </section>
  );
}

/** Sign-ups over the last 30 days against the 30 before, from the same read Overview uses. */
function NewShoppers() {
  const { current, previous } = rangesFor('30d');
  const now = useQuery(overviewQuery(current));
  const before = useQuery(overviewQuery(previous));
  const data = now.data;
  const change =
    data && before.data
      ? percentChange(data.new_shoppers, before.data.new_shoppers)
      : null;
  const days = eachDay(current.from, current.to);
  const values = days.map(
    (d) =>
      (data?.shoppers_by_day as Record<string, number> | undefined)?.[d] ?? 0,
  );
  const max = Math.max(1, ...values);
  return (
    <section className="card" aria-labelledby="new-h">
      <h2 id="new-h" className="h2 mb-3">
        <IconTile icon={UserPlusIcon} tone="t" size="sm" />
        New, last 30 days
      </h2>
      {!data ? (
        now.isError ? (
          <p className="help">Sign-ups didn&apos;t load.</p>
        ) : (
          <Skeleton height={60} />
        )
      ) : (
        <>
          <span className="flex items-center gap-2">
            <b className="big">{formatCount(data.new_shoppers)}</b>
            {change !== null && (
              <span
                className={cx(
                  'delta',
                  change < 0 && 'down',
                  change === 0 && 'flat',
                )}
              >
                {change < 0 ? (
                  <ArrowDownRightIcon
                    size={12}
                    weight="bold"
                    aria-hidden="true"
                  />
                ) : (
                  <ArrowUpRightIcon
                    size={12}
                    weight="bold"
                    aria-hidden="true"
                  />
                )}
                {Math.abs(change)}% on the 30 days before
              </span>
            )}
          </span>
          <svg
            className="spark mt-2"
            viewBox="0 0 100 42"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Registered shoppers per day, ${formatCount(data.new_shoppers)} in the last 30 days`}
          >
            <polyline
              points={values
                .map(
                  (v, i) =>
                    `${(i / Math.max(1, values.length - 1)) * 100},${40 - (v / max) * 36}`,
                )
                .join(' ')}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </>
      )}
    </section>
  );
}
