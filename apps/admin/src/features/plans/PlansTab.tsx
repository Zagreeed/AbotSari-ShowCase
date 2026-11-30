import {
  ArrowClockwiseIcon,
  CheckCircleIcon,
  EyeSlashIcon,
  NotePencilIcon,
  WalletIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type CSSProperties } from 'react';

import { DecisionDialog, type Problem } from '@/components/dialogs';
import { PriceTag, Skeleton } from '@/components/kit';
import { SendProblem } from '@/components/SendProblem';
import { cx } from '@/lib/cx';
import {
  formatCount,
  formatDate,
  formatPeso,
  formatPesoExact,
} from '@/lib/format';
import { planRank } from '@/lib/plans';
import { dropKey } from '@/lib/send';

import {
  planSalesQuery,
  plansQuery,
  salesRange,
  setPlanOffered,
  type Plan,
} from './api';

const TONES = ['s', 'k', 'b'] as const;
/** Each card hangs a little crooked, as on the store app's rack. */
const TILTS = [-1, 1.5, -1.5, 1];

/** One load card: the store app's printed credit card, hung on the rack. */
export function LoadCard({
  tone,
  name,
  credits,
  price,
  tilt = 0,
  off,
}: {
  tone: (typeof TONES)[number] | 'x';
  name: string;
  credits: string | number;
  price: string;
  tilt?: number;
  off?: boolean;
}) {
  return (
    <div
      className={cx('load', `ld-${tone}`, off && 'off')}
      style={{ '--r': `${tilt}deg` } as CSSProperties}
    >
      <span className="nm">{name}</span>
      <b>{credits}</b>
      <span className="font-bold">parcel credits</span>
      <span className="pr">{price}</span>
    </div>
  );
}

/** The rack of every plan, offered or not, cheapest first; the sales line under each. */
export function PlansTab({
  onEdit,
  onDone,
}: {
  onEdit: (plan: Plan) => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const plans = useQuery(plansQuery);
  const range = salesRange();
  const sales = useQuery(planSalesQuery(range));
  const [stopping, setStopping] = useState<Plan | null>(null);
  const [offering, setOffering] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem>(null);

  if (plans.isError && !plans.data) {
    return (
      <div className="notice n-warn" role="alert">
        <WarningIcon size={18} aria-hidden="true" />
        <div>
          <b>The credit plans didn&apos;t load</b>
          <p>{plans.error.message}</p>
        </div>
        <div className="acts">
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void plans.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>
    );
  }
  if (!plans.data) {
    return (
      <section className="card" aria-busy="true" aria-label="Loading plans">
        <div className="pegs">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={170} radius={14} />
          ))}
        </div>
      </section>
    );
  }

  const all = plans.data;
  const sorted = [...all].sort((a, b) => Number(a.price) - Number(b.price));
  if (!sorted.length) {
    return (
      <section className="card empty">
        <span className="itl lg itl-a" aria-hidden="true">
          <WalletIcon size={26} weight="duotone" />
        </span>
        <b>No credit plans yet</b>
        <p>
          Stores can&apos;t buy parcel credits until there is a plan. Make the
          first one with New plan.
        </p>
      </section>
    );
  }

  const sold = (code: string) => {
    if (sales.isError && !sales.data) return 'Sales unavailable';
    if (!sales.data) return '…';
    const row = sales.data.find((s) => s.code === code);
    return row
      ? `${formatCount(row.purchases)} sold, ${formatPeso(row.total)}`
      : '0 sold';
  };

  const offerAgain = async (plan: Plan) => {
    setOffering(plan.id);
    setProblem(null);
    const result = await setPlanOffered(queryClient, plan, true);
    setOffering(null);
    if (result.ok) onDone(`${plan.name} is offered to stores again.`);
    else setProblem(result);
  };

  return (
    <>
      <p className="sub text-right text-[13px] font-semibold">
        Sales since {formatDate(range.from).replace(/ \d{4}$/, '')}, confirmed
        purchases
      </p>
      {!stopping && <SendProblem problem={problem} />}
      <section className="card" style={{ padding: '24px 28px 20px' }}>
        <div className="rack">
          <ul className="pegs" aria-label="Credit plans, cheapest first">
            {sorted.map((plan, i) => {
              const rank = planRank(all, plan.code);
              return (
                <li key={plan.id} className="peg">
                  <span className="hook" aria-hidden="true" />
                  <LoadCard
                    tone={TONES[rank] ?? 'x'}
                    name={plan.name}
                    credits={formatCount(plan.parcel_credits)}
                    price={formatPesoExact(plan.price)}
                    tilt={TILTS[i % TILTS.length]}
                    off={!plan.is_active}
                  />
                  <div className="mt-3.5 flex w-full items-center gap-1.5">
                    {plan.is_active ? (
                      <PriceTag kind="ok" icon={CheckCircleIcon}>
                        Offered
                      </PriceTag>
                    ) : (
                      <PriceTag kind="neu" icon={EyeSlashIcon}>
                        Not offered
                      </PriceTag>
                    )}
                    <span className="sub ml-auto text-[13px] font-semibold">
                      {sold(plan.code)}
                    </span>
                  </div>
                  <div className="mt-2.5 flex w-full items-center gap-2">
                    <button
                      type="button"
                      className="btn sec sm flex-1"
                      aria-label={`Edit ${plan.name}`}
                      onClick={() => onEdit(plan)}
                    >
                      <NotePencilIcon size={16} aria-hidden="true" />
                      Edit
                    </button>
                    {!plan.is_active && (
                      <button
                        type="button"
                        className={cx(
                          'btn sec sm flex-1',
                          offering === plan.id && 'busy',
                        )}
                        disabled={offering === plan.id}
                        aria-label={`Offer ${plan.name} again`}
                        onClick={() => void offerAgain(plan)}
                      >
                        {offering === plan.id ? 'Offering' : 'Offer again'}
                      </button>
                    )}
                  </div>
                  {plan.is_active && (
                    <div className="stopr">
                      <button
                        type="button"
                        className="btn ghost sm dang"
                        aria-label={`Stop offering ${plan.name}`}
                        onClick={() => {
                          setProblem(null);
                          setStopping(plan);
                        }}
                      >
                        Stop offering
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      <div className="notice n-neu">
        <WalletIcon size={18} aria-hidden="true" />
        <p>
          Stores pay through PayMongo and credits are added automatically. A
          plan that stops being offered stays on the rack, greyed, so past
          purchases still make sense.
        </p>
      </div>
      {stopping && (
        <StopDialog
          plan={stopping}
          onClose={() => {
            dropKey(`plan:${stopping.id}:stop`);
            setStopping(null);
          }}
          onDone={(message) => {
            setStopping(null);
            onDone(message);
          }}
        />
      )}
    </>
  );
}

function StopDialog({
  plan,
  onClose,
  onDone,
}: {
  plan: Plan;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  const stop = async () => {
    setBusy(true);
    setProblem(null);
    const result = await setPlanOffered(queryClient, plan, false);
    setBusy(false);
    if (result.ok)
      onDone(`${plan.name} is no longer offered. It stays on the rack.`);
    else setProblem(result);
  };

  return (
    <DecisionDialog
      open
      onClose={onClose}
      tone="hold"
      icon={<EyeSlashIcon size={22} weight="bold" />}
      title={`Stop offering ${plan.name}?`}
      sub="Stores can't buy it any more. Past purchases keep their credits, and you can offer it again later."
    >
      <div className="db">
        <SendProblem problem={problem} />
      </div>
      <div className="df">
        <button type="button" className="btn sec" onClick={onClose}>
          Keep offering
        </button>
        <button
          type="button"
          className={cx('btn dfill', busy && 'busy')}
          disabled={busy}
          onClick={() => void stop()}
        >
          {!busy && <EyeSlashIcon size={16} aria-hidden="true" />}
          {busy
            ? 'Stopping'
            : problem?.unknown
              ? 'Send again'
              : 'Stop offering'}
        </button>
      </div>
    </DecisionDialog>
  );
}
