import { zodResolver } from '@hookform/resolvers/zod';
import { CoinsIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { settleSend, SideSheet, type Problem } from '@/components/dialogs';
import { SendProblem } from '@/components/SendProblem';
import { cx } from '@/lib/cx';
import { draftOr, useDrafts, useKeepDraft } from '@/lib/drafts';
import { formatPesoExact } from '@/lib/format';
import { dropKey } from '@/lib/send';

import { createPlan, updatePlan, type Plan } from './api';
import { LoadCard } from './PlansTab';

/** Mirrors CreateCreditPlanRequest and UpdateCreditPlanRequest; the server checks again. */
const schema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Give the plan a code.')
    .max(50, 'Keep the code under 50 characters.')
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes only.'),
  name: z
    .string()
    .trim()
    .min(1, 'Give the plan a name stores will see.')
    .max(100, 'Keep the name under 100 characters.'),
  parcel_credits: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Use a whole number of credits.')
    .refine(
      (v) => Number(v) >= 1 && Number(v) <= 1_000_000,
      'Between 1 and 1,000,000 credits.',
    ),
  price: z
    .string()
    .trim()
    .regex(
      /^\d+(\.\d{1,2})?$/,
      'Use pesos with up to 2 decimals, like 495.00.',
    ),
  is_active: z.boolean(),
});
type Values = z.infer<typeof schema>;

/**
 * A new plan, or an edit of name, credits and price. The code is fixed once made, and offering is
 * its own action on the rack (the API won't change it here).
 */
export function PlanSheet({
  plan,
  open,
  onClose,
  onDone,
}: {
  /** null: a new plan. */
  plan: Plan | null;
  open: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const name = plan ? `plan:${plan.id}:edit` : 'plan:new';
  const [problem, setProblem] = useState<Problem>(null);
  const current: Values = plan
    ? {
        code: plan.code,
        name: plan.name,
        parcel_credits: String(plan.parcel_credits),
        price: plan.price,
        is_active: plan.is_active,
      }
    : { code: '', name: '', parcel_credits: '', price: '', is_active: false };
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: draftOr(name, current),
  });
  useKeepDraft(name, form);
  const busy = form.formState.isSubmitting;
  const errors = form.formState.errors;
  const live = useWatch({ control: form.control });

  const close = () => {
    dropKey(name);
    setProblem(null);
    onClose();
  };

  const submit = form.handleSubmit(async (values) => {
    const fields = {
      name: values.name,
      parcel_credits: Number(values.parcel_credits),
      price: Number(values.price),
    };
    setProblem(null);
    const sending = plan
      ? updatePlan(queryClient, plan, fields)
      : createPlan(queryClient, {
          ...fields,
          code: values.code,
          is_active: values.is_active,
        });
    // A taken code is a 409, not a 422: put it on the field it belongs to.
    const result = await sending;
    if (
      !result.ok &&
      result.error.field('domain') === 'CREDIT_PLAN_CODE_CONFLICT'
    ) {
      form.setError('code', {
        message: 'A credit plan with this code already exists.',
      });
      return;
    }
    const saved = await settleSend(form, setProblem, Promise.resolve(result));
    if (saved) {
      useDrafts.getState().clear(name);
      form.reset(current);
      onClose();
      onDone(
        plan
          ? `${saved.name} saved. Stores see the new terms on their next purchase.`
          : `${saved.name} created${saved.is_active ? ' and offered to stores' : '. Offer it when it’s ready'}.`,
      );
    }
  });

  const field = (
    key: 'code' | 'name' | 'parcel_credits' | 'price',
    label: string,
    opts: { help?: string; pre?: string; mode?: 'numeric' | 'decimal' } = {},
  ) => (
    <div className="fld">
      <label htmlFor={`plan-${key}`}>{label}</label>
      <span className="inpx">
        {opts.pre && (
          <span className="pre" aria-hidden="true">
            {opts.pre}
          </span>
        )}
        <input
          id={`plan-${key}`}
          className="inp"
          inputMode={opts.mode}
          readOnly={key === 'code' && Boolean(plan)}
          aria-invalid={Boolean(errors[key]) || undefined}
          {...form.register(key)}
        />
      </span>
      {errors[key] ? (
        <p className="ferr" role="alert">
          <WarningCircleIcon size={16} aria-hidden="true" />
          {errors[key]?.message}
        </p>
      ) : (
        opts.help && <p className="help">{opts.help}</p>
      )}
    </div>
  );

  const price = Number(live.price);
  return (
    <SideSheet
      open={open}
      onClose={close}
      icon={<CoinsIcon size={22} weight="bold" />}
      title={plan ? `Edit ${plan.name}` : 'New credit plan'}
      sub={
        plan
          ? 'Past purchases keep the price and credits they were bought at.'
          : 'Stores buy it through PayMongo; credits are added automatically.'
      }
    >
      <form className="shf-form" onSubmit={(e) => void submit(e)} noValidate>
        <div className="shb">
          {field('code', 'Code', {
            help: plan
              ? "The code can't change."
              : "Lowercase letters, numbers and dashes. Can't change later.",
          })}
          {field('name', 'Name stores see')}
          <div className="grid grid-cols-2 gap-3">
            {field('parcel_credits', 'Parcel credits', { mode: 'numeric' })}
            {field('price', 'Price', { pre: '₱', mode: 'decimal' })}
          </div>
          {!plan && (
            <label className="check">
              <input type="checkbox" {...form.register('is_active')} />
              Offer to stores now
            </label>
          )}
          <div>
            <span className="lbl">How it hangs in the store app</span>
            <div className="rack pkpreview" aria-hidden="true">
              <div className="rail" />
              <div className="peg">
                <span className="hook" />
                <LoadCard
                  tone="x"
                  name={live.name || 'Plan name'}
                  credits={live.parcel_credits || '0'}
                  price={
                    Number.isFinite(price) ? formatPesoExact(price) : '₱0.00'
                  }
                  tilt={-2}
                />
              </div>
            </div>
          </div>
          <SendProblem problem={problem} />
        </div>
        <div className="shf">
          <button
            type="button"
            className="btn sec ml-auto"
            onClick={() => {
              useDrafts.getState().clear(name);
              form.reset(current);
              close();
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={cx('btn pri', busy && 'busy')}
            disabled={busy}
          >
            {busy
              ? 'Saving'
              : problem?.unknown
                ? 'Send again'
                : plan
                  ? 'Save changes'
                  : 'Create plan'}
          </button>
        </div>
      </form>
    </SideSheet>
  );
}
