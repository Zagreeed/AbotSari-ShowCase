import {
  ArrowClockwiseIcon,
  CaretRightIcon,
  ChartDonutIcon,
  CheckCircleIcon,
  ClockIcon,
  EnvelopeSimpleIcon,
  HandCoinsIcon,
  LockIcon,
  LockOpenIcon,
  PackageIcon,
  SealCheckIcon,
  StarIcon,
  StorefrontIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';

import { BookingStatusTag, TypeChip, TYPE_LABEL } from '@/components/booking';
import { Toast } from '@/components/dialogs';
import { IconTile, PriceTag, Skeleton } from '@/components/kit';
import { Storefront } from '@/components/Storefront';
import { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import {
  formatCount,
  formatDayTime,
  formatJoined,
  formatPeso,
  plural,
} from '@/lib/format';

import { accountQuery, shopperBookingsQuery, type Account } from './api';
import {
  DeactivateDialog,
  EditSheet,
  localMobile,
  ReactivateDialog,
} from './dialogs';
import { daysLate, daysUntil, initials } from './parts';

type Open = 'deactivate' | 'reactivate' | 'edit' | null;

export function ShopperPage() {
  const { accountId } = useParams({ from: '/_console/shoppers/$accountId' });
  const detail = useQuery(accountQuery(Number(accountId)));
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<string | null>(null);
  const account = detail.data;

  if (!account) {
    const gone =
      detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <>
        <header className="phead teal">
          <span className="pgi" aria-hidden="true">
            <UsersIcon size={28} weight="duotone" />
          </span>
          <div>
            <Crumb />
            <h1>
              {detail.isError ? (
                gone ? (
                  'Account not found'
                ) : (
                  'Shopper'
                )
              ) : (
                <Skeleton width="200px" height={28} />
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
                    ? 'This account no longer exists'
                    : "The account didn't load"}
                </b>
                <p>
                  {gone ? 'Go back to Online Shoppers.' : detail.error.message}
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
            <div className="g3" aria-busy="true" aria-label="Loading account">
              {[0, 1, 2].map((i) => (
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

  const activity = account.activity;
  const shopper = account.role === 'shopper';
  const fact = [
    activity && account.created_at
      ? `${plural(activity.bookings, 'booking')} since ${formatJoined(account.created_at)}.`
      : account.created_at && `Joined ${formatJoined(account.created_at)}.`,
    account.email_verified ? 'Email verified.' : 'Email not verified yet.',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <header className="phead teal">
        <span className="pgi" aria-hidden="true">
          <UsersIcon size={28} weight="duotone" />
        </span>
        <div className="min-w-0">
          <Crumb name={account.name} />
          <h1>{account.name}</h1>
          <p>{fact}</p>
        </div>
        <div className="acts">
          <span className="ontarp">
            {account.is_active ? (
              <PriceTag kind="ok" icon={CheckCircleIcon}>
                Active
              </PriceTag>
            ) : (
              <PriceTag kind="neu" icon={LockIcon}>
                Deactivated
              </PriceTag>
            )}
          </span>
          {shopper && (
            <button
              type="button"
              className="btn sec"
              onClick={() => setOpen('edit')}
            >
              <UserIcon size={16} aria-hidden="true" />
              Edit profile
            </button>
          )}
        </div>
      </header>

      <div className="content">
        {!shopper && (
          <div className="notice n-neu">
            <StorefrontIcon size={18} aria-hidden="true" />
            <p>
              This account isn&apos;t a shopper. Store owners are managed from
              their store.
            </p>
          </div>
        )}
        <div className="g2">
          <div className="grid min-w-0 content-start gap-4">
            {activity && (
              <>
                <div className="g3">
                  <Kp
                    icon={PackageIcon}
                    tone="t"
                    label="Bookings"
                    value={activity.bookings}
                  />
                  <Kp
                    icon={CheckCircleIcon}
                    tone="t"
                    label="Completed"
                    value={activity.completed}
                  />
                  <Kp
                    icon={StarIcon}
                    tone="a"
                    label="Ratings left"
                    value={activity.ratings_left}
                  />
                </div>
                <div className="g2e">
                  <MoneyOwed owed={activity.money_owed} />
                  <HowTheyBook activity={activity} />
                </div>
              </>
            )}
            <Bookings account={account} />
          </div>

          <div className="grid content-start gap-4">
            <Profile account={account} />
            <History account={account} />
            {shopper && (
              <section className="card" aria-labelledby="access-h">
                <h2 id="access-h" className="h2">
                  <IconTile icon={LockIcon} tone="n" size="sm" />
                  Access
                </h2>
                <p className="help mt-2">
                  {account.is_active
                    ? "Deactivating stops sign-in. It's blocked while the account has open bookings or money owed."
                    : 'Reactivating lets them sign in again with a new code.'}
                </p>
                <div className="danger">
                  {account.is_active ? (
                    <button
                      type="button"
                      className="btn dout"
                      onClick={() => setOpen('deactivate')}
                    >
                      <LockIcon size={16} aria-hidden="true" />
                      Deactivate account
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn sec"
                      onClick={() => setOpen('reactivate')}
                    >
                      <LockOpenIcon size={16} aria-hidden="true" />
                      Reactivate account
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      <DeactivateDialog
        account={account}
        open={open === 'deactivate'}
        onClose={() => setOpen(null)}
        onDone={() =>
          setToast(`${account.name} is deactivated and signed out everywhere.`)
        }
      />
      <ReactivateDialog
        account={account}
        open={open === 'reactivate'}
        onClose={() => setOpen(null)}
        onDone={() => setToast(`${account.name} can sign in again.`)}
      />
      <EditSheet
        account={account}
        open={open === 'edit'}
        onClose={() => setOpen(null)}
        onDone={() =>
          setToast(
            `Profile saved. ${account.first_name} was emailed about the change.`,
          )
        }
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Crumb({ name }: { name?: string }) {
  return (
    <nav className="crumb" aria-label="Breadcrumb">
      <Link to="/shoppers">Online Shoppers</Link>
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

function Kp({
  icon,
  tone,
  label,
  value,
}: {
  icon: typeof PackageIcon;
  tone: 't' | 'a';
  label: string;
  value: number;
}) {
  return (
    <div className="card kp">
      <IconTile icon={icon} tone={tone} size="lg" />
      <div>
        <span className="lbl">{label}</span>
        <b className="big">{formatCount(value)}</b>
      </div>
    </div>
  );
}

type Activity = NonNullable<Account['activity']>;

function MoneyOwed({ owed }: { owed: Activity['money_owed'] }) {
  const late = owed?.overdue && owed.due_at ? daysLate(owed.due_at) : 0;
  const left = owed?.due_at && !owed.overdue ? daysUntil(owed.due_at) : null;
  return (
    <section className="card" aria-labelledby="owed-h">
      <h2 id="owed-h" className="h2 mb-3">
        <IconTile icon={WalletIcon} tone={owed ? 'r' : 'n'} size="sm" />
        Money owed
      </h2>
      {!owed ? (
        <p className="help">
          Nothing owed. No Deferred COD is waiting to be repaid.
        </p>
      ) : (
        <dl className="pfr">
          <div>
            <dt>
              <HandCoinsIcon size={16} aria-hidden="true" />
              Deferred COD to repay
            </dt>
            <dd>
              <b>{formatPeso(owed.amount)}</b>
            </dd>
          </div>
          <div>
            <dt>
              <ClockIcon size={16} aria-hidden="true" />
              Due
            </dt>
            <dd>
              {owed.overdue ? (
                <PriceTag kind="bad" icon={WarningIcon}>
                  {late ? `${plural(late, 'day')} late` : 'Due today'}
                </PriceTag>
              ) : left !== null ? (
                <PriceTag kind="wait" icon={ClockIcon}>
                  {left === 0 ? 'Today' : `In ${plural(left, 'day')}`}
                </PriceTag>
              ) : (
                <span className="sub">Not set yet</span>
              )}
            </dd>
          </div>
          {owed.store && (
            <div>
              <dt>
                <StorefrontIcon size={16} aria-hidden="true" />
                Owed to
              </dt>
              <dd>
                <Link
                  to="/stores/$storeId"
                  params={{ storeId: String(owed.store.id) }}
                  className="alink"
                >
                  <b>{owed.store.name}</b>
                </Link>
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}

const TYPES = ['walk_in', 'pre_scheduled', 'on_demand'] as const;

function HowTheyBook({ activity }: { activity: Activity }) {
  const max = Math.max(1, ...TYPES.map((t) => activity.by_type[t] ?? 0));
  return (
    <section className="card" aria-labelledby="how-h">
      <h2 id="how-h" className="h2 mb-3">
        <IconTile icon={ChartDonutIcon} tone="t" size="sm" />
        How they book
      </h2>
      <ul className="hbars">
        {TYPES.map((t) => (
          <li key={t}>
            <span>{TYPE_LABEL[t]}</span>
            <span className="hb" aria-hidden="true">
              <i
                className={`bt-${t}`}
                style={{
                  width: `${((activity.by_type[t] ?? 0) / max) * 100}%`,
                }}
              />
            </span>
            <b>{formatCount(activity.by_type[t] ?? 0)}</b>
          </li>
        ))}
      </ul>
      {activity.top_stores.length > 0 && (
        <>
          <div className="lbh">
            <span>Stores they use</span>
            <span>Bookings</span>
          </div>
          <ol className="lbx">
            {activity.top_stores.map((s, i) => (
              <li key={s.id}>
                <span className="rk" aria-hidden="true">
                  {i + 1}
                </span>
                <Storefront seed={s.id} width={30} />
                <Link
                  to="/stores/$storeId"
                  params={{ storeId: String(s.id) }}
                  className="alink trunc"
                >
                  {s.name}
                </Link>
                <b>{formatCount(s.bookings)}</b>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function Bookings({ account }: { account: Account }) {
  const bookings = useQuery({
    ...shopperBookingsQuery(account.id),
    enabled: account.role === 'shopper',
  });
  if (account.role !== 'shopper') return null;
  return (
    <section className="card flush" aria-labelledby="bk-h">
      <div className="ch">
        <IconTile icon={PackageIcon} tone="t" size="sm" />
        <h2 id="bk-h" className="h2">
          Latest bookings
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
        <p className="empty">No bookings yet.</p>
      ) : (
        <div className="tscroll">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">Booking</th>
                <th scope="col">Store</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.data.map((b) => (
                <tr key={b.id}>
                  <td>
                    <b>Booking #{b.id}</b>
                  </td>
                  <td>
                    <span className="who">
                      <Storefront seed={b.store.id} width={36} />
                      <Link
                        to="/stores/$storeId"
                        params={{ storeId: String(b.store.id) }}
                        className="alink trunc"
                      >
                        {b.store.name}
                      </Link>
                    </span>
                  </td>
                  <td>
                    <TypeChip type={b.booking_type} />
                  </td>
                  <td>
                    <BookingStatusTag status={b.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Profile({ account }: { account: Account }) {
  return (
    <section className="card sprof" aria-labelledby="pf-h">
      <span className="medal" aria-hidden="true">
        {initials(account.name)}
        {account.email_verified && (
          <SealCheckIcon size={20} weight="fill" className="seal" />
        )}
      </span>
      <h2 id="pf-h" className="h3">
        Profile
      </h2>
      <dl className="kv">
        <dt>Name</dt>
        <dd>{account.name}</dd>
        <dt>Email</dt>
        <dd>
          <span className={cx('vf', !account.email_verified && 'no')}>
            {account.email_verified ? (
              <SealCheckIcon size={16} weight="fill" aria-hidden="true" />
            ) : (
              <EnvelopeSimpleIcon size={16} aria-hidden="true" />
            )}
            <span className="trunc">{account.email}</span>
          </span>
          {!account.email_verified && (
            <small className="sub">Not verified yet</small>
          )}
        </dd>
        <dt>Mobile</dt>
        <dd>
          {account.mobile_number ? localMobile(account.mobile_number) : '–'}
        </dd>
      </dl>
    </section>
  );
}

const FIELD_NAMES: Record<string, string> = {
  first_name: 'first name',
  last_name: 'last name',
  mobile_number: 'mobile number',
};

function History({ account }: { account: Account }) {
  const items = [
    ...(account.status_history ?? []).map((h) => ({
      at: h.occurred_at,
      tone: h.to === 'active' ? 'ok' : 'off',
      title: `${h.to === 'active' ? 'Reactivated' : 'Deactivated'}${h.actor ? ` by ${h.actor.name}` : ''}`,
      note: h.reason,
    })),
    ...(account.profile_edits ?? []).map((e) => ({
      at: e.occurred_at,
      tone: 'on',
      title: `Profile edited${e.actor ? ` by ${e.actor.name}` : ''}`,
      note: [
        e.fields.map((f) => FIELD_NAMES[f] ?? f).join(', ') + ' updated',
        e.reason,
      ]
        .filter(Boolean)
        .join(': '),
    })),
  ].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  return (
    <section className="card" aria-labelledby="hist-h">
      <h2 id="hist-h" className="h2 mb-3">
        <IconTile icon={ClockIcon} tone="n" size="sm" />
        Status history
      </h2>
      <ol className="tl">
        {items.map((item, i) => (
          <li key={i} className={item.tone}>
            <b>{item.title}</b>
            <small className="sub">
              {item.at ? formatDayTime(item.at) : ''}
              {item.note ? `: ${item.note}` : ''}
            </small>
          </li>
        ))}
        <li className="ok">
          <b>Signed up</b>
          <small className="sub">
            {account.created_at ? formatJoined(account.created_at) : ''}
          </small>
        </li>
      </ol>
    </section>
  );
}
