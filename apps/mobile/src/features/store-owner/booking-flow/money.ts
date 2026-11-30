import { cents, decimal, methodName, peso } from '@/features/booking/draft';
import { copy } from '@/i18n/copy';
import { requestedAdvance } from '../owner-bookings';
import type { OwnerBooking, OwnerParcel } from '../scan/scan-api';
import { centsOf } from './flow-api';
import { settlesAtClaim } from './flow-state';
import type { CommitGroup, MoneyRow } from './flow-ui';

// The review and payment screens' money, read off the server's booking. These only add up and label
// what the booking already says; nothing here prices, decides or rounds an amount itself.

const sum = (values: (string | null | undefined)[]) =>
  values.reduce((total, v) => total + centsOf(v), 0);

/** What the store fronts the courier: the Deferred COD each parcel asks it to advance. */
export const advanceCents = (b: OwnerBooking) => cents(requestedAdvance(b));

/**
 * What a claim-settled shopper repays at pickup besides the parcel fee: each Deferred parcel's cash
 * reimbursement, less the fee its total already carries. `digital` is set only when every advanced
 * parcel offers a wallet repayment. A repaid or cancelled advance is no longer due, so it is left out.
 */
export function reimbursement(b: OwnerBooking) {
  const records = (b.parcels ?? [])
    .map((p) => p.deferred_cod)
    .filter(
      (d): d is NonNullable<OwnerParcel['deferred_cod']> =>
        !!d && d.status !== 'reimbursed' && d.status !== 'cancelled',
    );
  let cash = 0;
  let digital: number | null = records.length > 0 ? 0 : null;
  // Before acceptance the server prices it from today's settings; accepting commits the figure.
  const estimate = records.some((d) => d.reimbursement_breakdown.is_estimate);
  for (const d of records) {
    const options = d.reimbursement_breakdown.options;
    const byCash = options.find((o) => o.payment_method === 'cash');
    if (byCash) cash += centsOf(byCash.total_due) - centsOf(byCash.service_fee);
    const wallets = options.filter((o) => o.payment_method !== 'cash');
    if (wallets.length === 0 || digital === null) digital = null;
    else
      digital += Math.min(
        ...wallets.map((o) => centsOf(o.total_due) - centsOf(o.service_fee)),
      );
  }
  return { cash, digital, estimate };
}

const feeLabel = (b: OwnerBooking) =>
  (b.parcels?.length ?? 0) > 1 ? 'Parcel fees' : 'Parcel fee';

/** COD the shopper prefunds by wallet, and the conversion fee on it. */
export function codFunding(b: OwnerBooking) {
  const parcels = b.payment_breakdown?.parcels ?? [];
  const digital = sum(parcels.map((p) => p.digital_cod_amount));
  const cash = sum(parcels.map((p) => p.cash_cod_amount));
  const conversion = centsOf(b.payment_breakdown?.totals.cod_conversion_fee);
  const rate = parcels.find(
    (p) => centsOf(p.digital_cod_amount) > 0,
  )?.cod_conversion_rate;
  const provider = parcels.find(
    (p) => p.digital_payment_provider,
  )?.digital_payment_provider;
  return { digital, cash, conversion, rate, provider };
}

/** The lines a wallet payment is made of: fees, COD funding and its conversion. */
export function walletBreakdown(b: OwnerBooking): MoneyRow[] {
  const fund = codFunding(b);
  const rows: MoneyRow[] = [
    {
      label: feeLabel(b),
      value: peso(b.payment_breakdown?.totals.service_fee ?? b.service_fee),
    },
  ];
  if (fund.digital > 0)
    rows.push({ label: 'COD funding', value: peso(decimal(fund.digital)) });
  if (fund.conversion > 0)
    rows.push({
      label: fund.rate
        ? copy('Conversion, {{rate}}%', { rate: Number(fund.rate) })
        : 'Conversion fee',
      value: peso(decimal(fund.conversion)),
    });
  return rows;
}

/** What comes back to the drawer, for each way a booking is paid. */
export function collectGroup(
  b: OwnerBooking,
  icon: CommitGroup['icon'],
): CommitGroup {
  const fee = b.payment_breakdown?.totals.service_fee ?? b.service_fee;
  const method = b.service_fee_payment_method;
  const name = b.shopper?.first_name ?? 'the shopper';
  if (settlesAtClaim(b)) {
    const back = reimbursement(b);
    // Once active, the fee is due only until the first claim pays it.
    const rows: MoneyRow[] =
      b.status !== 'active' || claimFeeDue(b)
        ? [{ label: feeLabel(b), sub: 'Cash', value: peso(fee) }]
        : [];
    if (back.cash > 0)
      rows.push({
        label: 'Cash reimbursement',
        sub:
          back.digital !== null
            ? copy('Or {{amount}} if repaid digitally', {
                amount: peso(decimal(back.digital)),
              })
            : back.estimate
              ? 'At today’s rates, fixed when you accept'
              : undefined,
        value: peso(decimal(back.cash)),
      });
    return { label: 'You collect at pickup', icon, rows };
  }
  if (b.booking_type === 'walk_in') {
    const fund = codFunding(b);
    const rows: MoneyRow[] = [
      { label: feeLabel(b), sub: methodName(method), value: peso(fee) },
    ];
    if (fund.digital > 0)
      rows.push({
        label: 'COD funding',
        sub: methodName(fund.provider),
        value: peso(decimal(fund.digital)),
      });
    if (fund.conversion > 0)
      rows.push({
        label: 'Conversion fee',
        sub: methodName(fund.provider),
        value: peso(decimal(fund.conversion)),
      });
    if (fund.cash > 0)
      rows.push({
        label: 'COD in cash',
        sub: 'Cash',
        value: peso(decimal(fund.cash)),
      });
    if (fund.digital + fund.cash === 0)
      rows.push({
        label: 'COD',
        sub: copy('Already paid by {{name}}', { name }),
        value: 'Prepaid',
      });
    return { label: 'You collect at your counter', icon, rows };
  }
  const total =
    b.payment_breakdown?.totals.digital_due ??
    b.payment_breakdown?.totals.grand_total ??
    fee;
  return {
    label: 'You collect before arrival',
    icon,
    rows: [
      {
        label: 'Payment before arrival',
        sub: methodName(method),
        value: peso(total),
      },
    ],
  };
}

export const holdsLine = (count: number) =>
  count === 1
    ? 'Holds 1 space and 1 credit.'
    : copy('Holds {{count}} spaces and {{count}} credits.', { count });

/** A Deferred COD the store has paid the courier for and the shopper has not yet paid back. */
export const awaitingRepayment = (p: OwnerParcel) =>
  p.deferred_cod?.status === 'paid_by_store' ||
  p.deferred_cod?.status === 'defaulted';

/** A claim-settled booking's cash fee while no claim has paid it yet. */
export const claimFeeDue = (b: OwnerBooking) =>
  (b.payment_obligations ?? []).find(
    (o) =>
      o.parcel_id === null &&
      o.type === 'service_fee' &&
      o.due_stage === 'claim' &&
      o.direction === 'inbound' &&
      centsOf(o.outstanding_amount) > 0,
  );

export type CounterDue = {
  /** `repay` goes through the Deferred COD confirmation; `fee` is the booking fee on its own. */
  kind: 'repay' | 'fee';
  total: string;
  rows: MoneyRow[];
  dueAt: string | null;
  overdue: boolean;
};

/**
 * The cash a shopper hands over at the counter before this parcel may leave, or null when nothing
 * is owed there. The repayment total is the server's cash `total_due`, which carries the booking fee
 * only while no earlier claim has paid it — exactly what the confirmation will charge.
 */
export function counterDue(b: OwnerBooking, p: OwnerParcel): CounterDue | null {
  const d = p.deferred_cod;
  if (d && awaitingRepayment(p)) {
    const breakdown = d.reimbursement_breakdown;
    const byCash = breakdown.options.find((o) => o.payment_method === 'cash');
    if (!byCash) return null;
    const rows: MoneyRow[] = [
      {
        label: 'COD you paid the courier',
        value: peso(breakdown.principal_amount),
      },
    ];
    if (centsOf(byCash.premium_fee) > 0)
      rows.push({
        label: breakdown.premium_rate
          ? copy('Deferred COD premium, {{rate}}%', {
              rate: Number(breakdown.premium_rate),
            })
          : 'Deferred COD premium',
        value: peso(byCash.premium_fee),
      });
    if (centsOf(byCash.service_fee) > 0)
      rows.push({ label: feeLabel(b), value: peso(byCash.service_fee) });
    return {
      kind: 'repay',
      total: byCash.total_due,
      rows,
      dueAt: d.reimbursement_due_at,
      overdue: d.is_overdue || d.status === 'defaulted',
    };
  }
  const fee = claimFeeDue(b);
  return fee
    ? {
        kind: 'fee',
        total: fee.outstanding_amount,
        rows: [{ label: feeLabel(b), value: peso(fee.outstanding_amount) }],
        dueAt: null,
        overdue: false,
      }
    : null;
}

/** What is owed before activation, totalled, and the wallet it goes to (the first one, for the chip). */
export function stillDue(b: OwnerBooking) {
  const owed = b.payment_outstanding ?? [];
  return {
    cents: sum(owed.map((o) => o.amount)),
    method: owed[0]?.payment_method ?? b.service_fee_payment_method,
  };
}
