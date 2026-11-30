import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowClockwiseIcon,
  CheckIcon,
  EyeIcon,
  InfoIcon,
  WarningCircleIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

import {
  ReasonField,
  reason,
  settleSend,
  type Problem,
} from '@/components/dialogs';
import { Skeleton } from '@/components/kit';
import { SendProblem } from '@/components/SendProblem';
import type { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import { draftOr, useDrafts, useKeepDraft } from '@/lib/drafts';
import { formatJoined, formatPesoExact, plural } from '@/lib/format';
import { dropKey } from '@/lib/send';

import {
  policyQuery,
  previewPolicy,
  savePolicy,
  type Candidate,
  type Policy,
  type Preview,
} from './api';

/** Draft names: the edited values, and the version the edit started from. */
export const EDIT = 'pricing:edit';
export const BASE = 'pricing:base';

type Kind = 'fee' | 'rate';
const ROWS = [
  {
    p: 'small_fee',
    label: 'Small parcel fee',
    short: 'Small fee',
    kind: 'fee',
    store: 'small_parcel_fee',
  },
  {
    p: 'medium_fee',
    label: 'Medium parcel fee',
    short: 'Medium fee',
    kind: 'fee',
    store: 'medium_parcel_fee',
  },
  {
    p: 'conversion_rate',
    label: 'COD conversion rate',
    short: 'Conversion rate',
    kind: 'rate',
    store: 'cod_conversion_rate',
  },
  {
    p: 'deferred_premium_rate',
    label: 'Deferred COD premium',
    short: 'Deferred COD premium',
    kind: 'rate',
    store: 'deferred_cod_premium_rate',
  },
] as const satisfies readonly {
  p: string;
  label: string;
  short: string;
  kind: Kind;
  store: keyof Preview['per_field'];
}[];
const BOUNDS = ['min', 'default', 'max'] as const;
const BOUND_WORD = {
  min: 'lowest',
  default: 'default',
  max: 'highest',
} as const;
const BOUND_HEAD = {
  min: 'Lowest a store can set',
  default: 'Default for new stores',
  max: 'Highest a store can set',
} as const;

type Row = (typeof ROWS)[number];
type Key = `${Row['p']}_${(typeof BOUNDS)[number]}` | 'welcome_credits';
const KEYS: Key[] = [
  ...ROWS.flatMap((r) => BOUNDS.map((b) => `${r.p}_${b}` as const)),
  'welcome_credits',
];

const show = (kind: Kind, value: string | number) =>
  kind === 'fee' ? formatPesoExact(value) : `${Number(value).toFixed(2)}%`;

/* Mirrors PreviewPricingPolicyRequest (and its hard limits); the server checks again. */
const fee = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, `${label}: use pesos with up to 2 decimals.`)
    .refine(
      (v) => Number(v) >= 0.01 && Number(v) <= 200,
      `${label}: between ₱0.01 and ₱200.00.`,
    );
const rate = (label: string) =>
  z
    .string()
    .trim()
    .regex(
      /^\d+(\.\d{1,2})?$/,
      `${label}: use a percent with up to 2 decimals.`,
    )
    .refine((v) => Number(v) <= 10, `${label}: 10.00% at most.`);

const fields = Object.fromEntries(
  ROWS.flatMap((r) =>
    BOUNDS.map((b) => [
      `${r.p}_${b}`,
      (r.kind === 'fee' ? fee : rate)(`${r.label}, ${BOUND_WORD[b]}`),
    ]),
  ),
) as unknown as Record<Exclude<Key, 'welcome_credits'>, z.ZodString>;

const schema = z
  .object({
    ...fields,
    welcome_credits: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Welcome credits: a whole number.')
      .refine((v) => Number(v) <= 50, 'Welcome credits: 50 at most.'),
    reason: z.string(),
  })
  .superRefine((v, ctx) => {
    const n = (k: Key) => Number(v[k]);
    for (const r of ROWS) {
      const [min = NaN, def = NaN, max = NaN] = BOUNDS.map((b) =>
        n(`${r.p}_${b}`),
      );
      if ([min, def, max].some(Number.isNaN)) continue;
      const say = (x: number) => show(r.kind, x);
      if (min > max)
        ctx.addIssue({
          code: 'custom',
          path: [`${r.p}_max`],
          message: `${r.label}: the highest, ${say(max)}, is below the lowest, ${say(min)}.`,
        });
      if (def < min)
        ctx.addIssue({
          code: 'custom',
          path: [`${r.p}_default`],
          message: `${r.label}: the default ${say(def)} is below the lowest, ${say(min)}. Raise the default or lower the lowest.`,
        });
      else if (def > max)
        ctx.addIssue({
          code: 'custom',
          path: [`${r.p}_default`],
          message: `${r.label}: the default ${say(def)} is above the highest, ${say(max)}. Lower the default or raise the highest.`,
        });
    }
    for (const b of BOUNDS) {
      const small = n(`small_fee_${b}`);
      const medium = n(`medium_fee_${b}`);
      if (!Number.isNaN(small) && !Number.isNaN(medium) && medium < small)
        ctx.addIssue({
          code: 'custom',
          path: [`medium_fee_${b}`],
          message: `Medium parcel fee: the ${BOUND_WORD[b]} ${show('fee', medium)} is below the small fee's, ${show('fee', small)}. Medium parcels can't cost less than small ones.`,
        });
    }
  });
type Values = z.infer<typeof schema>;

const valuesOf = (policy: Policy): Values => ({
  ...(Object.fromEntries(KEYS.map((k) => [k, String(policy[k])])) as Record<
    Key,
    string
  >),
  reason: '',
});
const candidateOf = (v: Values) =>
  Object.fromEntries(KEYS.map((k) => [k, Number(v[k])])) as Candidate;

/** The pricing rules in force, as the price board the apps share. */
export function PricingTab({ onDone }: { onDone: (message: string) => void }) {
  const policy = useQuery(policyQuery);
  const base = useDrafts((s) => s.drafts[BASE]) as
    { version: number } | undefined;

  if (policy.isError && !policy.data)
    return (
      <div className="notice n-warn" role="alert">
        <WarningIcon size={18} aria-hidden="true" />
        <div>
          <b>The pricing rules didn&apos;t load</b>
          <p>{policy.error.message}</p>
        </div>
        <div className="acts">
          <button
            type="button"
            className="btn sec sm"
            onClick={() => void policy.refetch()}
          >
            <ArrowClockwiseIcon size={16} aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>
    );
  if (!policy.data)
    return (
      <section className="card" aria-busy="true" aria-label="Loading rules">
        <div className="g2e">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={52} />
          ))}
        </div>
      </section>
    );

  return base ? (
    <Editor policy={policy.data} baseVersion={base.version} onDone={onDone} />
  ) : (
    <Board policy={policy.data} />
  );
}

const savedBy = (p: Policy) =>
  `Saved ${formatJoined(p.created_at ?? '')} by ${p.actor_name ?? 'System'}`;

function Board({ policy }: { policy: Policy }) {
  return (
    <section className="card" aria-labelledby="rules-h">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id="rules-h" className="h2">
          Current rules, version {policy.version}
        </h2>
        <span className="sub ml-auto text-[13px] font-semibold">
          {policy.created_at
            ? savedBy(policy)
            : `By ${policy.actor_name ?? 'System'}`}
        </span>
      </div>
      <div className="g2e mt-3" style={{ gap: '12px 40px' }}>
        {ROWS.map((r) => (
          <div key={r.p} className="pboard">
            <div className="pline">
              <span className="h3">{r.label}</span>
              <span className="dots" aria-hidden="true" />
              <b>{show(r.kind, policy[`${r.p}_default`])}</b>
            </div>
            <span className="sub text-[13px]">
              Stores choose between {show(r.kind, policy[`${r.p}_min`])} and{' '}
              {show(r.kind, policy[`${r.p}_max`])}
            </span>
          </div>
        ))}
        <div className="pboard">
          <div className="pline">
            <span className="h3">Welcome credits</span>
            <span className="dots" aria-hidden="true" />
            <b>{policy.welcome_credits}</b>
          </div>
          <span className="sub text-[13px]">Per newly approved store</span>
        </div>
      </div>
    </section>
  );
}

/** Rows of the preview's change table: only what the draft moves. */
function changes(policy: Policy, v: Values) {
  const out: { what: string; now: string; after: string }[] = [];
  for (const r of ROWS)
    for (const b of BOUNDS) {
      const k = `${r.p}_${b}` as const;
      if (Number(policy[k]) !== Number(v[k]))
        out.push({
          what: `${r.short}, ${b === 'default' ? 'default for new stores' : `${BOUND_WORD[b]} allowed`}`,
          now: show(r.kind, policy[k]),
          after: show(r.kind, v[k]),
        });
    }
  if (policy.welcome_credits !== Number(v.welcome_credits))
    out.push({
      what: 'Welcome credits',
      now: String(policy.welcome_credits),
      after: String(Number(v.welcome_credits)),
    });
  return out;
}

function Editor({
  policy,
  baseVersion,
  onDone,
}: {
  policy: Policy;
  baseVersion: number;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: draftOr(EDIT, valuesOf(policy)),
  });
  useKeepDraft(EDIT, form);
  const [checked, setChecked] = useState<{
    result: Preview;
    stamp: string;
  } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<ApiError | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  const [saving, setSaving] = useState(false);
  const next = policy.version + 1;

  // The preview holds only while the values it checked are unchanged; the reason may change under it.
  const stamp = JSON.stringify(useWatch({ control: form.control, name: KEYS }));
  const preview = checked?.stamp === stamp ? checked.result : null;
  const setPreview = (result: Preview | null) =>
    setChecked(
      result && { result, stamp: JSON.stringify(form.getValues(KEYS)) },
    );

  const discard = () => {
    useDrafts.getState().clear(EDIT);
    useDrafts.getState().clear(BASE);
    dropKey('pricing:save');
  };

  const runPreview = form.handleSubmit(async (values) => {
    setPreviewing(true);
    setPreviewError(null);
    try {
      setPreview(await previewPolicy(candidateOf(values)));
    } catch (error) {
      const e = error as ApiError;
      let mapped = false;
      if (e.status === 422)
        for (const k of KEYS) {
          const message = e.field(k);
          if (message) {
            form.setError(k, { message });
            mapped = true;
          }
        }
      if (!mapped) setPreviewError(e);
    } finally {
      setPreviewing(false);
    }
  });

  const save = form.handleSubmit(async (values) => {
    const why = reason(1000).safeParse(values.reason);
    if (!why.success) {
      form.setError('reason', { message: why.error.issues[0]?.message });
      return;
    }
    setSaving(true);
    const saved = await settleSend(
      form,
      setProblem,
      savePolicy(queryClient, candidateOf(values), why.data, policy.version),
    );
    setSaving(false);
    if (saved) {
      discard();
      onDone(
        `Version ${saved.version} saved. ${
          saved.stores_adjusted
            ? `${plural(saved.stores_adjusted, 'store was', 'stores were')} adjusted and their owners told.`
            : 'No store’s prices changed.'
        }`,
      );
    }
  });

  const errors = form.formState.errors;
  const moved = preview
    ? ROWS.filter((r) => preview.per_field[r.store] > 0)
    : [];
  const diff = preview ? changes(policy, form.getValues()) : [];

  return (
    <>
      {baseVersion !== policy.version && (
        <div className="notice n-warn" role="status">
          <WarningIcon size={18} aria-hidden="true" />
          <div>
            <b>
              Version {policy.version} was saved by{' '}
              {policy.actor_name ?? 'System'} since you started
            </b>
            <p>
              Your draft started from version {baseVersion}. Check every value
              against the rules now in force before saving; yours becomes
              version {next}.
            </p>
          </div>
        </div>
      )}
      <section className="card" aria-labelledby="draft-h">
        <div className="flex items-baseline gap-2">
          <h2 id="draft-h" className="h2">
            New version, draft
          </h2>
          <span className="sub ml-auto text-[13px] font-semibold">
            Not saved
          </span>
        </div>
        <div className="tscroll mt-1.5">
          <table className="tbl ptab">
            <thead>
              <tr>
                <th scope="col">Fee or rate</th>
                {BOUNDS.map((b) => (
                  <th key={b} scope="col">
                    {BOUND_HEAD[b]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => {
                const rowErrors = BOUNDS.map(
                  (b) => errors[`${r.p}_${b}`]?.message,
                ).filter(Boolean);
                return (
                  <FeeRow
                    key={r.p}
                    row={r}
                    form={form}
                    rowErrors={[...new Set(rowErrors)] as string[]}
                  />
                );
              })}
              <tr>
                <th scope="row" className="text-left">
                  <label htmlFor="welcome_credits">Welcome credits</label>
                </th>
                <td colSpan={3}>
                  <div style={{ maxWidth: 200 }}>
                    <input
                      id="welcome_credits"
                      className="inp"
                      inputMode="numeric"
                      aria-invalid={
                        Boolean(errors.welcome_credits) || undefined
                      }
                      aria-describedby="welcome-help"
                      {...form.register('welcome_credits')}
                    />
                  </div>
                  {errors.welcome_credits ? (
                    <p className="ferr" role="alert" id="welcome-help">
                      <WarningCircleIcon size={16} aria-hidden="true" />
                      {errors.welcome_credits.message}
                    </p>
                  ) : (
                    <p className="help mt-1" id="welcome-help">
                      Given to each newly approved store. 0 to 50.
                    </p>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {previewError && (
        <SendProblem problem={{ error: previewError, unknown: false }} />
      )}

      {preview &&
        (preview.stores_affected > 0 ? (
          <div className="notice n-warn" role="status">
            <WarningCircleIcon size={20} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <b className="text-base">
                Saving this changes prices for{' '}
                {plural(preview.stores_affected, 'store')}
              </b>
              <p className="mt-1">
                {moved
                  .map(
                    (r) =>
                      `${r.short}: ${plural(preview.per_field[r.store], 'store')}`,
                  )
                  .join('. ')}
                . Saving moves each to the nearest new bound and tells their
                owners. New stores start at the defaults.
              </p>
              <ChangeTable rows={diff} />
            </div>
          </div>
        ) : (
          <div className="notice n-neu" role="status">
            <InfoIcon size={20} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <b>No store&apos;s prices change</b>
              <p className="mt-1">
                Every store already sits inside the new ranges. New stores start
                at the defaults.
              </p>
              <ChangeTable rows={diff} />
            </div>
          </div>
        ))}

      {preview && (
        <ReasonField
          form={form}
          id="pricing-reason"
          label="Why you are changing it (saved with the version)"
          max={1000}
          placeholder="Say why, for the version history and the audit log"
        />
      )}
      <SendProblem problem={problem} />

      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" className="btn sec" onClick={discard}>
          Discard
        </button>
        {preview ? (
          <>
            <button
              type="button"
              className="btn sec"
              onClick={() => setPreview(null)}
            >
              Back to editing
            </button>
            <button
              type="button"
              className={cx('btn pri', saving && 'busy')}
              disabled={saving || diff.length === 0}
              onClick={() => void save()}
            >
              {!saving && <CheckIcon size={16} aria-hidden="true" />}
              {saving
                ? 'Saving'
                : problem?.unknown
                  ? 'Send again'
                  : `Save version ${next}`}
            </button>
          </>
        ) : (
          <button
            type="button"
            className={cx('btn pri', previewing && 'busy')}
            disabled={previewing}
            onClick={() => void runPreview()}
          >
            {!previewing && <EyeIcon size={16} aria-hidden="true" />}
            {previewing ? 'Checking' : 'Preview the effect'}
          </button>
        )}
      </div>
      {preview && diff.length === 0 && (
        <p className="help text-right">
          Nothing differs from version {policy.version} yet, so there is nothing
          to save.
        </p>
      )}
    </>
  );
}

function FeeRow({
  row,
  form,
  rowErrors,
}: {
  row: Row;
  form: UseFormReturn<Values>;
  rowErrors: string[];
}) {
  const errors = form.formState.errors;
  return (
    <>
      <tr>
        <th scope="row" className="text-left">
          {row.label}
        </th>
        {BOUNDS.map((b) => {
          const k = `${row.p}_${b}` as const;
          return (
            <td key={b}>
              <span className="inpx">
                {row.kind === 'fee' && (
                  <span className="pre" aria-hidden="true">
                    ₱
                  </span>
                )}
                <input
                  className="inp"
                  inputMode="decimal"
                  aria-label={`${row.label}, ${BOUND_HEAD[b].toLowerCase()}`}
                  aria-invalid={Boolean(errors[k]) || undefined}
                  {...form.register(k)}
                />
                {row.kind === 'rate' && (
                  <span className="suf" aria-hidden="true">
                    %
                  </span>
                )}
              </span>
            </td>
          );
        })}
      </tr>
      {rowErrors.length > 0 && (
        <tr className="xrow">
          <td />
          <td colSpan={3}>
            {rowErrors.map((m) => (
              <p key={m} className="ferr" role="alert">
                <WarningCircleIcon size={16} aria-hidden="true" />
                {m}
              </p>
            ))}
          </td>
        </tr>
      )}
    </>
  );
}

function ChangeTable({
  rows,
}: {
  rows: { what: string; now: string; after: string }[];
}) {
  if (!rows.length) return null;
  return (
    <div className="tscroll bg-sheet mt-3 overflow-hidden rounded-[10px]">
      <table className="tbl ctab">
        <thead>
          <tr>
            <th scope="col">Change</th>
            <th scope="col" className="r">
              Now
            </th>
            <th scope="col" className="r">
              After saving
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.what}>
              <td>{c.what}</td>
              <td className="r">{c.now}</td>
              <td className="r">
                <b>{c.after}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
