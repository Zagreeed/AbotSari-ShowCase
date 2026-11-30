import {
  ArrowLeftIcon,
  CaretDownIcon,
  CaretUpIcon,
  InfoIcon,
  StarIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { BookingStatusTag, TypeChip } from '@/components/booking';
import { PriceTag, Skeleton } from '@/components/kit';
import { ExportButton, Paging, SearchBox } from '@/components/list';
import { api, call } from '@/lib/api-client';
import { cx } from '@/lib/cx';
import { formatDayTime, formatPeso, manilaToday } from '@/lib/format';

import { type AnalyticsSearch, type ScopeParams, type Table } from './scope';

type Set = (patch: Partial<AnalyticsSearch>) => void;

const PURPOSE: Record<string, string> = {
  service_fee: 'Service fee',
  booking_payment: 'Booking payment',
  cod_prefunding: 'COD prefunding',
  deferred_cod_reimbursement: 'Deferred COD repayment',
  refund: 'Refund',
  adjustment: 'Adjustment',
  credit_purchase: 'Credit purchase',
};
const PAYMENT: Record<
  string,
  [Parameters<typeof PriceTag>[0]['kind'], string]
> = {
  confirmed: ['ok', 'Confirmed'],
  submitted: ['wait', 'Submitted'],
  pending: ['wait', 'Pending'],
  cash_due: ['wait', 'Cash due'],
  rejected: ['bad', 'Rejected'],
  superseded: ['neu', 'Superseded'],
};
const WALLET: Record<string, string> = {
  gcash: 'GCash',
  maya: 'Maya',
  cash: 'Cash',
};

type Column = { label: string; sort?: [string, string]; right?: boolean };

/** One record table: search, its own filters, sortable heads, paging and an Excel export, under the page's filter bar. */
function Shell({
  title,
  notice,
  search,
  set,
  placeholder,
  filters,
  columns,
  rows,
  page,
  exportFile,
  fileName,
}: {
  title: string;
  notice?: ReactNode;
  search: AnalyticsSearch;
  set: Set;
  placeholder: string;
  filters?: ReactNode;
  columns: Column[];
  rows: {
    data?: {
      data: unknown[];
      meta: { current_page: number; last_page: number; total: number };
    };
    isError: boolean;
    error: Error | null;
    refetch: () => unknown;
    isPlaceholderData: boolean;
  };
  page: (row: never) => ReactNode;
  exportFile: () => Promise<Blob>;
  fileName: string;
}) {
  const sortBy = (pair: [string, string]) =>
    set({ sort: search.sort === pair[0] ? pair[1] : pair[0], page: 1 });
  return (
    <section className="card flush" aria-labelledby="rc">
      <div className="ch">
        <button
          type="button"
          className="btn sec sm"
          onClick={() =>
            set({
              table: undefined,
              q: undefined,
              page: 1,
              sort: undefined,
              status: undefined,
              purpose: undefined,
              score: undefined,
              shown: undefined,
            })
          }
        >
          <ArrowLeftIcon size={14} aria-hidden="true" />
          Chart
        </button>
        <h2 className="h2" id="rc">
          {title}
        </h2>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {filters}
          <SearchBox
            value={search.q}
            onChange={(q) => set({ q, page: 1 })}
            placeholder={placeholder}
            label={`Search ${title.toLowerCase()}`}
          />
          <ExportButton
            fetchFile={exportFile}
            fileName={fileName}
            label="Export"
            className="btn sec sm"
          />
        </span>
      </div>
      {notice}
      {rows.isError && !rows.data ? (
        <div className="notice n-bad m-4" role="alert">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <div>
            <b>The table didn&apos;t load</b>
            <p>{rows.error?.message}</p>
          </div>
          <div className="acts">
            <button
              type="button"
              className="btn sec sm"
              onClick={() => void rows.refetch()}
            >
              Retry
            </button>
          </div>
        </div>
      ) : !rows.data ? (
        <div className="p-4" aria-busy="true">
          <Skeleton height={240} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table
            className="tbl"
            aria-busy={rows.isPlaceholderData || undefined}
          >
            <caption className="vh">{title}</caption>
            <thead>
              <tr>
                {columns.map((c) => {
                  const active =
                    c.sort &&
                    (search.sort === c.sort[0] || search.sort === c.sort[1]);
                  const descending = c.sort && search.sort === c.sort[1];
                  return (
                    <th
                      key={c.label}
                      scope="col"
                      className={cx(c.right && 'r', active && 'sort')}
                      aria-sort={
                        active
                          ? descending
                            ? 'descending'
                            : 'ascending'
                          : undefined
                      }
                    >
                      {c.sort ? (
                        <button
                          type="button"
                          className="thb"
                          onClick={() => sortBy(c.sort!)}
                        >
                          {c.label}
                          {active ? (
                            descending ? (
                              <CaretDownIcon size={12} aria-hidden="true" />
                            ) : (
                              <CaretUpIcon size={12} aria-hidden="true" />
                            )
                          ) : null}
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.data.data.length ? (
                rows.data.data.map((row) => page(row as never))
              ) : (
                <tr>
                  <td colSpan={columns.length} className="empty">
                    Nothing matches these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <Paging
            page={rows.data.meta.current_page}
            lastPage={rows.data.meta.last_page}
            shown={rows.data.data.length}
            total={rows.data.meta.total}
            onPage={(p) => set({ page: p })}
          />
        </div>
      )}
    </section>
  );
}

/** A select of one filter's values, written to the URL. */
function Pick({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value?: string;
  options: [string, string][];
  onChange: (v?: string) => void;
}) {
  return (
    <select
      className="inp sm"
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || undefined)}
    >
      <option value="">{label}: all</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

type Paged<T> = {
  data: T[];
  meta: { current_page: number; last_page: number; total: number };
};
const list = (path: string, query: object) =>
  call(
    (
      api().GET as unknown as (
        p: string,
        o: object,
      ) => Promise<{ data?: unknown; response: Response }>
    )(path, { params: { query } }),
  ) as Promise<Paged<never>>;
const file = (path: string, query: object) =>
  call<Blob>(
    (
      api().GET as unknown as (
        p: string,
        o: object,
      ) => Promise<{ data?: Blob; response: Response }>
    )(path, { params: { query }, parseAs: 'blob' }),
  );

const PATHS: Record<Table, string> = {
  bookings: '/admin/bookings',
  ratings: '/admin/ratings',
  failed: '/admin/credit-purchases',
  transactions: '/admin/transactions',
};

function useRecords(path: string, query: Record<string, unknown>) {
  const clean = Object.fromEntries(
    Object.entries(query).filter(([, v]) => v !== undefined && v !== ''),
  );
  return useQuery({
    queryKey: ['analytics', 'records', path, clean],
    queryFn: () => list(path, clean),
    placeholderData: keepPreviousData,
  });
}

export function Records({
  table,
  search,
  set,
  params,
}: {
  table: Table;
  search: AnalyticsSearch;
  set: Set;
  params: ScopeParams;
}) {
  const base = {
    ...params,
    search: search.q,
    sort: search.sort,
    page: search.page,
    per_page: 15,
  };
  const day = manilaToday();
  const query =
    table === 'bookings'
      ? { ...base, status: search.status }
      : table === 'ratings'
        ? { ...base, score: search.score, visibility: search.shown }
        : table === 'failed'
          ? { ...base, status: 'failed' }
          : { ...base, status: search.status, purpose: search.purpose };
  const rows = useRecords(PATHS[table], query);
  if (table === 'bookings') {
    return (
      <Shell
        title="Bookings"
        search={search}
        set={set}
        placeholder="Booking number or store"
        filters={
          <Pick
            label="Status"
            value={search.status}
            onChange={(status) => set({ status, page: 1 })}
            options={[
              ['pending', 'Waiting for store'],
              ['payment_required', 'Waiting payment'],
              ['active', 'Active'],
              ['completed', 'Completed'],
              ['declined', 'Declined'],
              ['cancelled', 'Cancelled'],
              ['expired', 'Expired'],
            ]}
          />
        }
        columns={[
          { label: 'Booking', sort: ['oldest', 'newest'] },
          { label: 'Type' },
          { label: 'Status' },
          { label: 'Store' },
          { label: 'Parcels', right: true },
          { label: 'Service fee', right: true },
          { label: 'Payment' },
          { label: 'Made' },
        ]}
        rows={rows}
        exportFile={() => file('/admin/bookings/export', query)}
        fileName={`bookings-${day}.xlsx`}
        page={(b: {
          id: number;
          booking_type: string;
          status: string;
          store: { id: number; name: string };
          parcel_count: number;
          cod_parcel_count: number;
          service_fee: string;
          payment_method: string;
          payment_status: string;
          created_at: string | null;
        }) => (
          <tr key={b.id}>
            <td>
              <b>Booking #{b.id}</b>
            </td>
            <td>
              <TypeChip type={b.booking_type} />
            </td>
            <td>
              <BookingStatusTag status={b.status} />
            </td>
            <td>
              <Link
                to="/stores/$storeId"
                params={{ storeId: String(b.store.id) }}
                className="lnk"
              >
                {b.store.name}
              </Link>
            </td>
            <td className="r">
              {b.parcel_count}
              {b.cod_parcel_count ? ` (${b.cod_parcel_count} COD)` : ''}
            </td>
            <td className="r">{formatPeso(b.service_fee)}</td>
            <td>
              <span className="row">
                <span className={`wal w-${b.payment_method}`}>
                  {WALLET[b.payment_method] ?? b.payment_method}
                </span>
                <PaymentTag status={b.payment_status} />
              </span>
            </td>
            <td className="sub">
              {b.created_at ? formatDayTime(b.created_at) : ''}
            </td>
          </tr>
        )}
      />
    );
  }
  if (table === 'ratings') {
    return (
      <Shell
        title="Ratings"
        search={search}
        set={set}
        placeholder="Comment or store"
        filters={
          <>
            <Pick
              label="Stars"
              value={search.score}
              onChange={(score) => set({ score, page: 1 })}
              options={[
                ['1,2', '1 or 2 stars'],
                ['3', '3 stars'],
                ['4,5', '4 or 5 stars'],
              ]}
            />
            <Pick
              label="Shown"
              value={search.shown}
              onChange={(shown) =>
                set({ shown: shown as 'shown' | 'hidden' | undefined, page: 1 })
              }
              options={[
                ['shown', 'Shown to shoppers'],
                ['hidden', 'Hidden'],
              ]}
            />
          </>
        }
        columns={[
          { label: 'Score', sort: ['-score', 'score'] },
          { label: 'Comment' },
          { label: 'Store' },
          { label: 'Booking' },
          { label: 'Shown to shoppers' },
          { label: 'Left', sort: ['oldest', 'newest'] },
        ]}
        rows={rows}
        exportFile={() => file('/admin/ratings/export', query)}
        fileName={`ratings-${day}.xlsx`}
        page={(r: {
          id: number;
          booking_id: number;
          store: { id: number; name: string };
          score: number;
          comment: string | null;
          is_visible: boolean;
          created_at: string | null;
        }) => (
          <tr key={r.id} className={cx(!r.is_visible && 'off')}>
            <td>
              <span className="row">
                <b>{r.score}</b>
                <StarIcon size={14} weight="fill" aria-label="stars" />
              </span>
            </td>
            <td className="max-w-[440px]">{r.comment}</td>
            <td>
              <Link
                to="/stores/$storeId"
                params={{ storeId: String(r.store.id) }}
                className="lnk"
              >
                {r.store.name}
              </Link>
            </td>
            <td>Booking #{r.booking_id}</td>
            <td>
              {r.is_visible ? (
                <PriceTag kind="ok">Shown</PriceTag>
              ) : (
                <PriceTag kind="neu">Hidden</PriceTag>
              )}
            </td>
            <td className="sub">
              {r.created_at ? formatDayTime(r.created_at) : ''}
            </td>
          </tr>
        )}
      />
    );
  }
  if (table === 'failed') {
    return (
      <Shell
        title="Failed credit checkouts"
        notice={
          <div className="notice n-neu mx-4 mt-3">
            <InfoIcon size={18} aria-hidden="true" />
            <div>
              <p>
                A failed checkout charges nothing and adds no credits. The store
                can start a new one from its app.
              </p>
            </div>
          </div>
        }
        search={search}
        set={set}
        placeholder="Purchase number or store"
        columns={[
          { label: 'Purchase' },
          { label: 'Store' },
          { label: 'Plan' },
          { label: 'Amount', right: true, sort: ['amount', '-amount'] },
          { label: 'Status' },
          { label: 'Started', sort: ['oldest', 'newest'] },
        ]}
        rows={rows}
        exportFile={() => file('/admin/credit-purchases/export', query)}
        fileName={`failed-checkouts-${day}.xlsx`}
        page={(p: {
          id: number;
          store?: { id: number; name: string };
          plan_name: string;
          parcel_credits: number;
          amount: string;
          created_at?: string | null;
        }) => (
          <tr key={p.id}>
            <td>
              <b>Purchase #{p.id}</b>
            </td>
            <td>
              {p.store ? (
                <Link
                  to="/stores/$storeId"
                  params={{ storeId: String(p.store.id) }}
                  className="lnk"
                >
                  {p.store.name}
                </Link>
              ) : null}
            </td>
            <td>
              {p.plan_name}, {p.parcel_credits} credits
            </td>
            <td className="r">
              <b>{formatPeso(p.amount)}</b>
            </td>
            <td>
              <PriceTag kind="bad">Failed</PriceTag>
            </td>
            <td className="sub">
              {p.created_at ? formatDayTime(p.created_at) : ''}
            </td>
          </tr>
        )}
      />
    );
  }
  return (
    <Shell
      title="Transactions"
      notice={
        <div className="notice n-neu mx-4 mt-3">
          <WarningCircleIcon size={18} aria-hidden="true" />
          <div>
            <p>
              Each row is one purpose. Amounts of different purposes are never
              added together here.
            </p>
          </div>
        </div>
      }
      search={search}
      set={set}
      placeholder="Payment, booking or store"
      filters={
        <>
          <Pick
            label="Purpose"
            value={search.purpose}
            onChange={(purpose) => set({ purpose, page: 1 })}
            options={Object.entries(PURPOSE)}
          />
          <Pick
            label="Status"
            value={search.status}
            onChange={(status) => set({ status, page: 1 })}
            options={Object.entries(PAYMENT).map(([k, [, l]]) => [k, l])}
          />
        </>
      }
      columns={[
        { label: 'Purpose' },
        { label: 'For' },
        { label: 'Amount', right: true, sort: ['amount', '-amount'] },
        { label: 'Method' },
        { label: 'Reference' },
        { label: 'Status' },
        { label: 'Submitted', sort: ['oldest', 'newest'] },
      ]}
      rows={rows}
      exportFile={() => file('/admin/transactions/export', query)}
      fileName={`transactions-${day}.xlsx`}
      page={(t: {
        id: number;
        booking_id: number | null;
        credit_purchase_id: number | null;
        store: { id: number; name: string } | null;
        purpose: string;
        payment_method: string;
        amount: string;
        status: string;
        external_reference_hint: string | null;
        submitted_at: string | null;
      }) => (
        <tr key={t.id}>
          <td>
            <b>{PURPOSE[t.purpose] ?? t.purpose}</b>
          </td>
          <td>
            {t.credit_purchase_id
              ? `Purchase #${t.credit_purchase_id}`
              : t.booking_id
                ? `Booking #${t.booking_id}`
                : ''}
            {t.store ? (
              <>
                ,{' '}
                <Link
                  to="/stores/$storeId"
                  params={{ storeId: String(t.store.id) }}
                  className="lnk"
                >
                  {t.store.name}
                </Link>
              </>
            ) : null}
          </td>
          <td className="r">
            <b>{formatPeso(t.amount)}</b>
          </td>
          <td>
            <span className={`wal w-${t.payment_method}`}>
              {WALLET[t.payment_method] ?? t.payment_method}
            </span>
          </td>
          <td className="sub">{t.external_reference_hint ?? 'none'}</td>
          <td>
            <PaymentTag status={t.status} />
          </td>
          <td className="sub">
            {t.submitted_at ? formatDayTime(t.submitted_at) : ''}
          </td>
        </tr>
      )}
    />
  );
}

function PaymentTag({ status }: { status: string }) {
  const [kind, label] = PAYMENT[status] ?? ['neu', status];
  return <PriceTag kind={kind}>{label}</PriceTag>;
}
