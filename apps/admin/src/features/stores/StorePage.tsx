import {
  ArrowClockwiseIcon,
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  CalendarCheckIcon,
  CaretRightIcon,
  ChartLineUpIcon,
  CheckCircleIcon,
  CoinsIcon,
  DownloadSimpleIcon,
  EyeIcon,
  EyeSlashIcon,
  PackageIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  StarIcon,
  StorefrontIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import { useState } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';

import { BookingStatusTag, TypeChip, TYPE_LABEL } from '@/components/booking';
import { Toast } from '@/components/dialogs';
import { IconTile, PriceTag, Skeleton } from '@/components/kit';
import { Storefront } from '@/components/Storefront';
import { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import {
  eachDay,
  formatCount,
  formatDayTime,
  formatJoined,
  formatPeso,
  percentChange,
  plural,
} from '@/lib/format';

import {
  ledgerQuery,
  periodRange,
  PERIODS,
  storeAnalyticsQuery,
  storeBookingsQuery,
  storeQuery,
  type LedgerEntry,
  type Period,
  type Store,
  type StoreAnalyticsData,
} from './api';
import {
  CreditsDialog,
  EditSheet,
  ExportDialog,
  ListDialog,
  RefusedDialog,
  UnlistDialog,
} from './dialogs';
import { CapBar, isListed, ListingTag, storeState } from './parts';

type Open =
  'unlist' | 'list' | 'refused' | 'credits' | 'export' | 'edit' | null;

const PERIOD_LABEL: Record<Period, string> = {
  '7': '7 days',
  '30': '30 days',
  '90': '90 days',
  '365': 'Year',
};

export function StorePage() {
  const { storeId } = useParams({ from: '/_console/stores/$storeId' });
  const { period } = useSearch({ from: '/_console/stores/$storeId' });
  const navigate = useNavigate({ from: '/stores/$storeId' });
  const id = Number(storeId);
  const detail = useQuery(storeQuery(id));
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const store = detail.data;

  if (!store) {
    const gone =
      detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <>
        <header className="phead">
          <span className="pgi" aria-hidden="true">
            <StorefrontIcon size={28} weight="duotone" />
          </span>
          <div>
            <Crumb />
            <h1>
              {detail.isError ? (
                gone ? (
                  'Store not found'
                ) : (
                  'Store'
                )
              ) : (
                <Skeleton width="220px" height={28} />
              )}
            </h1>
          </div>
        </header>
        <div className="content">
          {detail.isError ? (
            <div className="notice n-warn" role="alert">
              <WarningIcon size={18} aria-hidden="true" />
              <div>
                <b>
                  {gone
                    ? 'This store no longer exists'
                    : "The store didn't load"}
                </b>
                <p>
                  {gone
                    ? 'It may have been removed. Go back to Stores.'
                    : detail.error.message}
                </p>
              </div>
              {!gone && (
                <div className="acts">
                  <button
                    type="button"
                    className="btn sec sm"
                    onClick={() => void detail.refetch()}
                  >
                    <ArrowClockwiseIcon size={16} aria-hidden="true" />
                    Retry
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="g4" aria-busy="true" aria-label="Loading store">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="card kp">
                  <Skeleton width="60%" />
                  <Skeleton width="40%" height={28} />
                </div>
              ))}
            </div>
          )}
        </div>
      </>
    );
  }

  const listed = isListed(store);
  const offSince = [...(store.status_history ?? [])]
    .reverse()
    .find((h) => h.type === 'listing' && h.to === 'inactive');
  const cap = store.capacity;
  const place = `${store.barangay}, ${store.city}.`;
  const fact = listed
    ? `${plural(store.credits.available, 'credit')} free${cap ? `, ${cap.held + cap.reserved} of ${cap.maximum} parcel spaces taken` : ''}. ${place}`
    : offSince?.occurred_at
      ? `Off the map since ${formatJoined(offSince.occurred_at)}. ${place}`
      : `Not listed for shoppers. ${place}`;

  return (
    <>
      <header className="phead">
        <span className="pgi" aria-hidden="true">
          <StorefrontIcon size={28} weight="duotone" />
        </span>
        <div className="min-w-0">
          <Crumb name={store.name} />
          <h1>{store.name}</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          <span className="ontarp">
            <ListingTag store={store} />
          </span>
          <button
            type="button"
            className="btn sec"
            onClick={() => setOpen('edit')}
          >
            <SlidersHorizontalIcon size={16} aria-hidden="true" />
            Edit store
          </button>
          {listed ? (
            <button
              type="button"
              className="btn pri"
              onClick={() => setOpen('credits')}
            >
              <PlusIcon size={16} aria-hidden="true" />
              Add credits
            </button>
          ) : (
            <button
              type="button"
              className="btn pri"
              onClick={() => setOpen('list')}
            >
              <EyeIcon size={16} aria-hidden="true" />
              List again
            </button>
          )}
        </div>
      </header>

      <div className="content">
        {!listed && (
          <div className="notice n-neu">
            <EyeSlashIcon size={18} aria-hidden="true" />
            <div>
              <b>
                {offSince?.occurred_at
                  ? `Taken off the map on ${formatJoined(offSince.occurred_at)}${offSince.actor ? ` by ${offSince.actor.name}` : ''}`
                  : 'Not listed for shoppers'}
              </b>
              <p>
                {offSince?.reason && <>&ldquo;{offSince.reason}&rdquo; </>}
                Shoppers can&apos;t find or book it.
              </p>
            </div>
          </div>
        )}

        <Kpis store={store} period={period} />

        <StoreAnalytics
          store={store}
          period={period}
          onPeriod={(next) =>
            void navigate({
              search: { period: next },
              replace: true,
              resetScroll: false,
            })
          }
          onExport={() => setOpen('export')}
        />

        <div className="g2">
          <div className="grid content-start gap-4">
            <Ledger store={store} highlight={added} />
            <RecentBookings store={store} />
          </div>
          <div className="grid content-start gap-4">
            <Profile store={store} />
            {listed && (
              <section className="card" aria-labelledby="listing-h">
                <h2 id="listing-h" className="h2">
                  <IconTile icon={EyeSlashIcon} tone="n" size="sm" />
                  Listing
                </h2>
                <p className="help mt-2">
                  Taking a store off the map hides it from shoppers. Use it when
                  a store stops answering or asks to pause.
                </p>
                <div className="danger">
                  <button
                    type="button"
                    className="btn dout"
                    onClick={() => setOpen('unlist')}
                  >
                    <EyeSlashIcon size={16} aria-hidden="true" />
                    Take off the map
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      <UnlistDialog
        store={store}
        open={open === 'unlist'}
        onClose={() => setOpen(null)}
        onDone={() => setToast(`${store.name} is off the map.`)}
      />
      <ListDialog
        store={store}
        open={open === 'list'}
        onClose={() => setOpen(null)}
        onDone={() => setToast(`${store.name} is listed again.`)}
        onRefused={() => setOpen('refused')}
      />
      <RefusedDialog
        store={store}
        open={open === 'refused'}
        onClose={() => setOpen(null)}
      />
      <CreditsDialog
        store={store}
        open={open === 'credits'}
        onClose={() => setOpen(null)}
        onDone={(fresh, credits) => {
          setAdded(true);
          setToast(
            `${plural(credits, 'credit')} added. ${fresh.name} now has ${fresh.credits.available} free.`,
          );
        }}
      />
      <ExportDialog
        store={store}
        period={period}
        open={open === 'export'}
        onClose={() => setOpen(null)}
      />
      <EditSheet
        store={store}
        open={open === 'edit'}
        onClose={() => setOpen(null)}
        onDone={() =>
          setToast('Store profile saved. The change is in the audit log.')
        }
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Crumb({ name }: { name?: string }) {
  return (
    <nav className="crumb" aria-label="Breadcrumb">
      <Link to="/stores">Stores</Link>
      {name && (
        <>
          <CaretRightIcon size={12} aria-hidden="true" />
          <span aria-current="page" className="trunc">
            {name}
          </span>
        </>
      )}
    </nav>
  );
}

function Kpis({ store, period }: { store: Store; period: Period }) {
  const analytics = useQuery(storeAnalyticsQuery(store.id, period));
  const listed = isListed(store);
  const b = analytics.data?.bookings;
  const completed = b?.by_status.completed ?? 0;
  const declined = b?.by_status.declined ?? 0;
  const cap = store.capacity;
  return (
    <div className="g4">
      <div className="card kp">
        <IconTile icon={CoinsIcon} tone="a" size="lg" />
        <div>
          <span className="lbl">Parcel credits</span>
          <b className="big">{formatCount(store.credits.available)}</b>
          <small className="sub">
            {listed
              ? `free for new parcels${store.credits.reserved ? `, ${store.credits.reserved} reserved` : ''}`
              : 'Not listed'}
          </small>
        </div>
      </div>
      <div className="card kp">
        <IconTile icon={PackageIcon} tone="t" size="lg" />
        <div>
          <span className="lbl">Parcel space now</span>
          <b className="big">
            {cap ? `${cap.held + cap.reserved} of ${cap.maximum}` : '–'}
          </b>
          <CapBar capacity={cap} />
        </div>
      </div>
      <div className="card kp">
        <IconTile icon={CalendarCheckIcon} tone="o" size="lg" />
        <div>
          <span className="lbl">
            Bookings, {PERIOD_LABEL[period].toLowerCase()}
          </span>
          <b className="big">
            {b ? formatCount(b.total) : <Skeleton width="48px" height={28} />}
          </b>
          <small className="sub">
            {b && b.total > 0
              ? `${Math.round((completed / b.total) * 100)}% completed, ${formatCount(declined)} declined`
              : listed
                ? 'None in this period'
                : 'Not listed'}
          </small>
        </div>
      </div>
      <div className="card kp">
        <IconTile icon={StarIcon} tone="a" size="lg" />
        <div>
          <span className="lbl">Rating</span>
          <b className="big">
            {store.ratings_avg === null ? '–' : store.ratings_avg.toFixed(1)}
          </b>
          <small className="sub">
            from {plural(store.ratings_count ?? 0, 'rating')}
          </small>
        </div>
      </div>
    </div>
  );
}

const TYPES = ['walk_in', 'pre_scheduled', 'on_demand'] as const;

function StoreAnalytics({
  store,
  period,
  onPeriod,
  onExport,
}: {
  store: Store;
  period: Period;
  onPeriod: (p: Period) => void;
  onExport: () => void;
}) {
  const analytics = useQuery(storeAnalyticsQuery(store.id, period));
  const data = analytics.data;
  const range = periodRange(period);
  const days = eachDay(range.from, range.to);

  return (
    <section className="card" aria-labelledby="sa-h">
      <div className="dh wrap">
        <IconTile icon={ChartLineUpIcon} tone="t" size="sm" />
        <h2 id="sa-h" className="h2">
          Store analytics
        </h2>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <RadioGroup
            className="seg"
            aria-label="Period"
            orientation="horizontal"
            value={period}
            onChange={(value) => onPeriod(value as Period)}
          >
            {(Object.keys(PERIODS) as Period[]).map((p) => (
              <Radio key={p} value={p}>
                {PERIOD_LABEL[p]}
              </Radio>
            ))}
          </RadioGroup>
          <button type="button" className="btn sec" onClick={onExport}>
            <DownloadSimpleIcon size={16} aria-hidden="true" />
            Export
          </button>
        </span>
      </div>

      {analytics.isError && !data ? (
        <div className="notice n-warn" role="alert">
          <WarningIcon size={18} aria-hidden="true" />
          <div>
            <b>The store&apos;s figures didn&apos;t load</b>
            <p>{analytics.error.message}</p>
          </div>
          <div className="acts">
            <button
              type="button"
              className="btn sec sm"
              onClick={() => void analytics.refetch()}
            >
              <ArrowClockwiseIcon size={16} aria-hidden="true" />
              Retry
            </button>
          </div>
        </div>
      ) : !data ? (
        <div className="g3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="panel">
              <Skeleton width="50%" />
              <Skeleton width="30%" height={22} />
              <Skeleton height={60} />
            </div>
          ))}
        </div>
      ) : !isListed(store) && data.bookings.total === 0 ? (
        <div className="empty">
          <p>
            No bookings in this period while it&apos;s off the map. Earlier
            periods are in the export.
          </p>
        </div>
      ) : (
        <div className="g3" aria-busy={analytics.isFetching || undefined}>
          <BookingsPanel data={data} days={days} />
          <FeesPanel data={data} days={days} />
          <CreditsPanel data={data} store={store} days={days.length} />
        </div>
      )}
    </section>
  );
}

function BookingsPanel({
  data,
  days,
}: {
  data: StoreAnalyticsData;
  days: string[];
}) {
  const { total, previous_total, by_type, by_day } = data.bookings;
  const change = percentChange(total, previous_total);
  const max = Math.max(1, ...days.map((d) => by_day[d] ?? 0));
  const typeTotal = Math.max(1, ...TYPES.map((t) => by_type[t] ?? 0));
  return (
    <div className="panel">
      <span className="lbl">Bookings by type</span>
      <span className="flex items-center gap-2">
        <b className="mid">{formatCount(total)}</b>
        {change !== null && (
          <span
            className={cx(
              'delta',
              change < 0 && 'down',
              change === 0 && 'flat',
            )}
          >
            {change < 0 ? (
              <ArrowDownRightIcon size={12} weight="bold" aria-hidden="true" />
            ) : (
              <ArrowUpRightIcon size={12} weight="bold" aria-hidden="true" />
            )}
            {Math.abs(change)}% on the period before
          </span>
        )}
      </span>
      <div
        className="dbars"
        role="img"
        aria-label={`Bookings per day: ${TYPES.map((t) => `${TYPE_LABEL[t]} ${by_type[t] ?? 0}`).join(', ')}`}
      >
        {days.map((d) => (
          <i key={d} style={{ height: `${((by_day[d] ?? 0) / max) * 100}%` }} />
        ))}
      </div>
      <ul className="hbars">
        {TYPES.map((t) => (
          <li key={t}>
            <span>{TYPE_LABEL[t]}</span>
            <span className="hb" aria-hidden="true">
              <i
                className={`bt-${t}`}
                style={{ width: `${((by_type[t] ?? 0) / typeTotal) * 100}%` }}
              />
            </span>
            <b>{formatCount(by_type[t] ?? 0)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The store's own income: a line, never added to credit sales (the Separate Money Rule). */
function FeesPanel({
  data,
  days,
}: {
  data: StoreAnalyticsData;
  days: string[];
}) {
  const values = days.map((d) => Number(data.store_fees.by_day[d] ?? 0));
  const max = Math.max(1, ...values);
  const points = values
    .map(
      (v, i) =>
        `${(i / Math.max(1, values.length - 1)) * 100},${40 - (v / max) * 36}`,
    )
    .join(' ');
  return (
    <div className="panel">
      <span className="lbl">Service fees earned</span>
      <b className="mid">{formatPeso(data.store_fees.total)}</b>
      <small className="sub">
        the store&apos;s income, from paid and completed bookings
      </small>
      <svg
        className="spark"
        viewBox="0 0 100 42"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Service fees per day, ${formatPeso(data.store_fees.total)} in total`}
      >
        <polyline
          points={points}
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

function CreditsPanel({
  data,
  store,
  days,
}: {
  data: StoreAnalyticsData;
  store: Store;
  days: number;
}) {
  const c = data.credits;
  const used = -(c.parcel_debit ?? 0);
  const rows: [string, number, string][] = [
    ['Bought', c.purchase_credit ?? 0, 'pl-t'],
    ['Welcome credits', c.welcome_credit ?? 0, 'pl-t'],
    [
      'Added by head office',
      (c.adjustment_credit ?? 0) + (c.adjustment_debit ?? 0),
      'pl-a',
    ],
    ['Used on parcels', used, 'pl-o'],
  ];
  const max = Math.max(1, ...rows.map(([, n]) => Math.abs(n)));
  const pace =
    used > 0 ? Math.floor(store.credits.available / (used / days)) : null;
  return (
    <div className="panel">
      <span className="lbl">Credits</span>
      <b className="mid">{formatCount(store.credits.available)} free</b>
      <small className="sub">
        {pace === null
          ? 'None used in this period'
          : `about ${plural(pace, 'day')} at this pace`}
      </small>
      <ul className="hbars">
        {rows.map(([label, n, tone]) => (
          <li key={label}>
            <span>{label}</span>
            <span className="hb" aria-hidden="true">
              <i
                className={tone}
                style={{ width: `${(Math.abs(n) / max) * 100}%` }}
              />
            </span>
            <b>{formatCount(n)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

const WHY: Record<string, string> = {
  goodwill: 'goodwill',
  fix_mistake: 'fixing a mistake',
  promotion: 'promotion',
};

function ledgerLine(entry: LedgerEntry): [string, string] {
  const who = entry.actor?.name ?? 'head office';
  switch (entry.entry_type) {
    case 'purchase_credit':
      return [
        `Bought ${entry.purchase?.plan_name ?? 'credits'}`,
        'PayMongo checkout',
      ];
    case 'parcel_debit':
      return [
        entry.booking_id
          ? `Parcel received, Booking #${entry.booking_id}`
          : 'Parcel received',
        'Parcel debit',
      ];
    case 'adjustment_credit':
      return [
        `Added by ${who}${entry.why ? `: ${WHY[entry.why] ?? entry.why}` : ''}`,
        entry.reason ?? 'Manual adjustment',
      ];
    case 'adjustment_debit':
      return [`Removed by ${who}`, entry.reason ?? 'Manual adjustment'];
    case 'welcome_credit':
      return [
        'Welcome credits',
        entry.policy_version
          ? `Pricing policy v${entry.policy_version}`
          : 'On approval',
      ];
    case 'reversal':
      return [
        'Returned to the store',
        entry.booking_id ? `Booking #${entry.booking_id}` : 'Reversal',
      ];
    default:
      return [entry.entry_type, ''];
  }
}

function Ledger({ store, highlight }: { store: Store; highlight: boolean }) {
  const [page, setPage] = useState(1);
  const ledger = useQuery(ledgerQuery(store.id, page));
  return (
    <section className="card flush" aria-labelledby="ledger-h">
      <div className="ch">
        <IconTile icon={CoinsIcon} tone="a" size="sm" />
        <h2 id="ledger-h" className="h2">
          Credit ledger
        </h2>
      </div>
      {ledger.isError && !ledger.data ? (
        <div className="p-4">
          <div className="notice n-warn" role="alert">
            <WarningIcon size={18} aria-hidden="true" />
            <p>The ledger didn&apos;t load. {ledger.error.message}</p>
            <div className="acts">
              <button
                type="button"
                className="btn sec sm"
                onClick={() => void ledger.refetch()}
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      ) : !ledger.data ? (
        <div className="grid gap-2 p-4">
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </div>
      ) : ledger.data.items.length === 0 ? (
        <p className="empty">No credits have moved yet.</p>
      ) : (
        <>
          <div className="tscroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">What</th>
                  <th scope="col" className="r">
                    Credits
                  </th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>
                {ledger.data.items.map((entry, i) => {
                  const [what, source] = ledgerLine(entry);
                  return (
                    <tr
                      key={entry.id}
                      className={cx(
                        highlight &&
                          page === 1 &&
                          i === 0 &&
                          entry.entry_type === 'adjustment_credit' &&
                          'new',
                      )}
                    >
                      <td className="nowrap sub">
                        {entry.occurred_at
                          ? formatDayTime(entry.occurred_at)
                          : '–'}
                      </td>
                      <td>
                        <b>{what}</b>
                      </td>
                      <td className="r">
                        <b className={cx(entry.delta > 0 && 't-shop')}>
                          {entry.delta > 0 ? '+' : ''}
                          {entry.delta}
                        </b>
                      </td>
                      <td className="sub trunc max-w-[260px]" title={source}>
                        {source}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {ledger.data.lastPage > 1 && (
            <div className="tfoot">
              <span className="sub">
                Page {ledger.data.page} of {ledger.data.lastPage}
              </span>
              <span className="ml-auto flex gap-2">
                <button
                  type="button"
                  className="btn sec sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  Newer
                </button>
                <button
                  type="button"
                  className="btn sec sm"
                  disabled={page >= ledger.data.lastPage}
                  onClick={() => setPage(page + 1)}
                >
                  Older
                </button>
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function RecentBookings({ store }: { store: Store }) {
  const bookings = useQuery(storeBookingsQuery(store.id));
  return (
    <section className="card flush" aria-labelledby="rb-h">
      <div className="ch">
        <IconTile icon={PackageIcon} tone="o" size="sm" />
        <h2 id="rb-h" className="h2">
          Recent bookings
        </h2>
      </div>
      {bookings.isError && !bookings.data ? (
        <p className="empty">
          The bookings didn&apos;t load. {bookings.error.message}
        </p>
      ) : !bookings.data ? (
        <div className="grid gap-2 p-4">
          <Skeleton />
          <Skeleton />
        </div>
      ) : bookings.data.length === 0 ? (
        <p className="empty">
          {isListed(store)
            ? 'No bookings yet.'
            : 'No bookings since it was taken off the map.'}
        </p>
      ) : (
        <div className="tscroll">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">Booking</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col" className="r">
                  Parcels
                </th>
                <th scope="col" className="r">
                  Service fee
                </th>
              </tr>
            </thead>
            <tbody>
              {bookings.data.map((b) => (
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
                  <td className="r">{b.parcel_count}</td>
                  <td className="r">₱{Number(b.service_fee).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Profile({ store }: { store: Store }) {
  return (
    <section className="card sprof" aria-labelledby="prof-h">
      <Storefront
        seed={store.id}
        width={120}
        label={store.name}
        state={storeState(store)}
      />
      <h2 id="prof-h" className="h3">
        Store profile
      </h2>
      <dl className="kv">
        <dt>Owner</dt>
        <dd>
          <b>{store.owner?.name}</b>
          {store.owner && !store.owner.is_active && (
            <small className="sub"> (account deactivated)</small>
          )}
        </dd>
        <dt>Address</dt>
        <dd>
          {store.address}, {store.barangay}, {store.city}
        </dd>
        <dt>Contact</dt>
        <dd>
          {store.owner?.mobile_number && (
            <>
              {store.owner.mobile_number}
              <br />
            </>
          )}
          <span className="trunc">{store.owner?.email}</span>
        </dd>
        <dt>Application</dt>
        <dd>
          {store.application_status === 'approved' ? (
            <PriceTag kind="ok" icon={CheckCircleIcon}>
              Approved
            </PriceTag>
          ) : (
            <PriceTag kind="neu" icon={EyeSlashIcon}>
              Inactive
            </PriceTag>
          )}
        </dd>
        <dt>On AbotSari since</dt>
        <dd>{store.reviewed_at ? formatJoined(store.reviewed_at) : '–'}</dd>
      </dl>
    </section>
  );
}
