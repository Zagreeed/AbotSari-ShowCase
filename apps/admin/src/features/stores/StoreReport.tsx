import { useQuery } from '@tanstack/react-query';
import { useParams, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';

import { TYPE_LABEL } from '@/components/booking';
import {
  eachDay,
  formatCount,
  formatDate,
  formatDayTime,
  formatPeso,
  manilaToday,
} from '@/lib/format';

import {
  periodRange,
  storeAnalyticsQuery,
  storeQuery,
  storeRatingsQuery,
} from './api';

const STATUS_LABEL: Record<string, string> = {
  completed: 'Completed',
  active: 'Active',
  pending: 'Waiting for store',
  payment_required: 'Waiting payment',
  declined: 'Declined',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

const LEDGER_LABEL: Record<string, string> = {
  purchase_credit: 'Bought',
  welcome_credit: 'Welcome credits',
  adjustment_credit: 'Added by head office',
  adjustment_debit: 'Removed by head office',
  parcel_debit: 'Used on parcels',
  reversal: 'Returned to the store',
};

/** The store page's figures on resibo paper. It prints itself once everything has loaded. */
export function StoreReport() {
  const { storeId } = useParams({ from: '/print/stores/$storeId' });
  const search = useSearch({ from: '/print/stores/$storeId' });
  const id = Number(storeId);
  const fallback = periodRange('30');
  const range = {
    from: search.from ?? fallback.from,
    to: search.to ?? fallback.to,
  };
  const sections = new Set(search.sections.split(','));
  const store = useQuery(storeQuery(id));
  const analytics = useQuery(storeAnalyticsQuery(id, range));
  const ratings = useQuery({
    ...storeRatingsQuery(id, range),
    enabled: sections.has('ratings'),
  });
  const ready =
    store.isSuccess &&
    analytics.isSuccess &&
    (!sections.has('ratings') || ratings.isSuccess);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => window.print(), 300);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
  }, []);

  if (store.isError || analytics.isError) {
    return (
      <main className="resibo">
        <p role="alert">
          The report didn&apos;t load.{' '}
          {(store.error ?? analytics.error)?.message} Close this tab and try
          again.
        </p>
      </main>
    );
  }
  if (!store.data || !analytics.data) {
    return (
      <main className="resibo" aria-busy="true">
        <p>Preparing the report…</p>
      </main>
    );
  }

  const s = store.data;
  const a = analytics.data;
  const days = eachDay(range.from, range.to).filter(
    (d) => a.store_fees.by_day[d],
  );

  return (
    <main className="resibo">
      <header>
        <img src="/abotsari-mark.png" alt="" width="40" height="40" />
        <div>
          <h1>{s.name}</h1>
          <p>
            Store report, {formatDate(range.from)} to {formatDate(range.to)}
          </p>
          <p>
            {s.address}, {s.barangay}, {s.city}
          </p>
        </div>
        <small>
          Printed {formatDayTime(new Date().toISOString())}, {manilaToday()}
        </small>
      </header>

      {sections.has('owner') && s.owner && (
        <section>
          <h2>Owner</h2>
          <p>
            {s.owner.name}, {s.owner.email}
            {s.owner.mobile_number ? `, ${s.owner.mobile_number}` : ''}
          </p>
        </section>
      )}

      {sections.has('bookings') && (
        <section>
          <h2>Bookings</h2>
          <dl className="rline">
            <dt>Bookings made</dt>
            <dd>{formatCount(a.bookings.total)}</dd>
            <dt>The period before</dt>
            <dd>{formatCount(a.bookings.previous_total)}</dd>
          </dl>
          <table>
            <thead>
              <tr>
                <th>By type</th>
                <th className="r">Bookings</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(TYPE_LABEL).map(([type, label]) => (
                <tr key={type}>
                  <td>{label}</td>
                  <td className="r">
                    {formatCount(a.bookings.by_type[type] ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <table>
            <thead>
              <tr>
                <th>By outcome</th>
                <th className="r">Bookings</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(a.bookings.by_status).map(([status, n]) => (
                <tr key={status}>
                  <td>{STATUS_LABEL[status] ?? status}</td>
                  <td className="r">{formatCount(n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {sections.has('fees') && (
        <section>
          <h2>Service fees earned</h2>
          <p className="note">
            The store&apos;s own income from paid, completed bookings.
          </p>
          <table>
            <thead>
              <tr>
                <th>Day</th>
                <th className="r">Fees</th>
              </tr>
            </thead>
            <tbody>
              {days.length === 0 ? (
                <tr>
                  <td colSpan={2}>No fees earned in this period.</td>
                </tr>
              ) : (
                days.map((d) => (
                  <tr key={d}>
                    <td>{formatDate(d)}</td>
                    <td className="r">
                      {formatPeso(a.store_fees.by_day[d] ?? '0')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <th>Total</th>
                <th className="r">{formatPeso(a.store_fees.total)}</th>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {sections.has('credits') && (
        <section>
          <h2>Parcel credits</h2>
          <p className="note">
            Credits are not money. Head office additions are never a sale.
          </p>
          <table>
            <tbody>
              {Object.entries(LEDGER_LABEL).map(([type, label]) => (
                <tr key={type}>
                  <td>{label}</td>
                  <td className="r">{formatCount(a.credits[type] ?? 0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Free now</th>
                <th className="r">{formatCount(s.credits.available)}</th>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {sections.has('ratings') && (
        <section>
          <h2>Ratings</h2>
          {(ratings.data ?? []).length === 0 ? (
            <p>No ratings in this period.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th className="r">Stars</th>
                  <th>Comment</th>
                </tr>
              </thead>
              <tbody>
                {ratings.data?.map((r) => (
                  <tr key={r.id}>
                    <td>{r.created_at ? formatDayTime(r.created_at) : ''}</td>
                    <td className="r">{r.score}</td>
                    <td>{r.comment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <footer>
        <button
          type="button"
          className="btn sec noprint"
          onClick={() => window.print()}
        >
          Print or save as PDF
        </button>
      </footer>
    </main>
  );
}
