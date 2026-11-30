import { zodResolver } from '@hookform/resolvers/zod';
import {
  LockIcon,
  LockOpenIcon,
  UserIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Counter, DecisionDialog, SideSheet } from '@/components/dialogs';
import { SendProblem } from '@/components/SendProblem';
import type { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import { draftOr, useDrafts, useKeepDraft } from '@/lib/drafts';

import { blockReasons, editAccount, setActive, type Account } from './api';

type Problem = { error: ApiError; unknown: boolean } | null;

const reasonSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(5, 'The reason must be at least 5 characters.')
    .max(max, `Keep the reason under ${max} characters.`);

/** One line of copy per blocker DeactivationGuard names. */
const BLOCKERS: Record<string, string> = {
  non_terminal_bookings: 'a booking that is still open',
  active_bookings: 'a booking that is still open',
  held_parcels: 'a parcel still held at a store',
  unpaid_payments: 'a booking payment not confirmed yet',
  payment_reviews: 'a payment waiting for review',
  deferred_cod: 'a Deferred COD repayment still owed',
  credit_purchases: 'a credit purchase still in progress',
  pending_application: 'a store application waiting for review',
};

export function DeactivateDialog({
  account,
  open,
  onClose,
  onDone,
}: {
  account: Account;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const name = `account:${account.id}:deactivate`;
  const [problem, setProblem] = useState<Problem>(null);
  const [blocked, setBlocked] = useState<string[] | null>(null);
  const form = useForm({
    resolver: zodResolver(z.object({ reason: reasonSchema(1000) })),
    defaultValues: draftOr(name, { reason: '' }),
  });
  useKeepDraft(name, form);
  const text = useWatch({ control: form.control, name: 'reason' }) ?? '';
  const busy = form.formState.isSubmitting;
  const error = form.formState.errors.reason?.message;

  const close = () => {
    setBlocked(null);
    setProblem(null);
    onClose();
  };

  const submit = form.handleSubmit(async ({ reason }) => {
    setProblem(null);
    const result = await setActive(queryClient, account, false, reason);
    if (result.ok) {
      useDrafts.getState().clear(name);
      form.reset({ reason: '' });
      close();
      onDone();
    } else if (
      result.error.field('domain') === 'ACCOUNT_HAS_ACTIVE_OBLIGATIONS'
    ) {
      setBlocked(blockReasons(result.error));
    } else if (result.error.status === 422 && result.error.field('reason')) {
      form.setError('reason', { message: result.error.field('reason') });
    } else {
      setProblem(result);
    }
  });

  if (blocked) {
    const lines = [...new Set(blocked.map((r) => BLOCKERS[r] ?? r))];
    return (
      <DecisionDialog
        open={open}
        onClose={close}
        tone="hold"
        icon={<WarningCircleIcon size={22} weight="bold" />}
        title="Can't deactivate this account"
        sub="This account has active operational or payment obligations."
      >
        <div className="db">
          <p>{account.first_name} still has:</p>
          <ul className="blist">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="help">
            Deactivate after they settle. Nothing was changed.
          </p>
        </div>
        <div className="df">
          <button type="button" className="btn pri" autoFocus onClick={close}>
            OK
          </button>
        </div>
      </DecisionDialog>
    );
  }

  return (
    <DecisionDialog
      open={open}
      onClose={close}
      tone="bad"
      icon={<LockIcon size={22} weight="bold" />}
      title={`Deactivate ${account.name}?`}
      sub="They won't be able to sign in. Their bookings and records stay."
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="db">
          <div className="fld">
            <label htmlFor="deact-reason">Reason (kept in the audit log)</label>
            <textarea
              id="deact-reason"
              className="inp ta"
              placeholder="Say why, for the audit log"
              maxLength={1000}
              aria-invalid={Boolean(error) || undefined}
              autoFocus
              {...form.register('reason')}
            />
            <Counter text={text} error={error} />
          </div>
          <SendProblem problem={problem} />
        </div>
        <div className="df">
          <button type="button" className="btn sec" onClick={close}>
            Keep active
          </button>
          <button
            type="submit"
            className={cx('btn dfill', busy && 'busy')}
            disabled={text.trim().length < 5 || busy}
          >
            {!busy && <LockIcon size={16} aria-hidden="true" />}
            {busy
              ? 'Deactivating'
              : problem?.unknown
                ? 'Send again'
                : 'Deactivate'}
          </button>
        </div>
      </form>
    </DecisionDialog>
  );
}

export function ReactivateDialog({
  account,
  open,
  onClose,
  onDone,
}: {
  account: Account;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const name = `account:${account.id}:reactivate`;
  const [problem, setProblem] = useState<Problem>(null);
  const form = useForm({
    resolver: zodResolver(z.object({ reason: reasonSchema(1000) })),
    defaultValues: draftOr(name, { reason: '' }),
  });
  useKeepDraft(name, form);
  const text = useWatch({ control: form.control, name: 'reason' }) ?? '';
  const busy = form.formState.isSubmitting;
  const error = form.formState.errors.reason?.message;

  const submit = form.handleSubmit(async ({ reason }) => {
    setProblem(null);
    const result = await setActive(queryClient, account, true, reason);
    if (result.ok) {
      useDrafts.getState().clear(name);
      form.reset({ reason: '' });
      onClose();
      onDone();
    } else if (result.error.status === 422 && result.error.field('reason')) {
      form.setError('reason', { message: result.error.field('reason') });
    } else {
      setProblem(result);
    }
  });

  return (
    <DecisionDialog
      open={open}
      onClose={onClose}
      tone="ok"
      icon={<LockOpenIcon size={22} weight="bold" />}
      title={`Reactivate ${account.name}?`}
      sub="They can sign in again with a new code. Old sessions and devices stay signed out."
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="db">
          <div className="fld">
            <label htmlFor="react-reason">Reason (kept in the audit log)</label>
            <textarea
              id="react-reason"
              className="inp ta"
              placeholder="Say why, for the audit log"
              maxLength={1000}
              aria-invalid={Boolean(error) || undefined}
              autoFocus
              {...form.register('reason')}
            />
            <Counter text={text} error={error} />
          </div>
          <SendProblem problem={problem} />
        </div>
        <div className="df">
          <button type="button" className="btn sec" onClick={onClose}>
            Keep deactivated
          </button>
          <button
            type="submit"
            className={cx('btn pri', busy && 'busy')}
            disabled={text.trim().length < 5 || busy}
          >
            {!busy && <LockOpenIcon size={16} aria-hidden="true" />}
            {busy
              ? 'Reactivating'
              : problem?.unknown
                ? 'Send again'
                : 'Reactivate'}
          </button>
        </div>
      </form>
    </DecisionDialog>
  );
}

/** "+639185550177" shown the way people write it, "0918 555 0177". */
export const localMobile = (mobile: string | null) =>
  mobile?.startsWith('+63')
    ? `0${mobile.slice(3, 6)} ${mobile.slice(6, 9)} ${mobile.slice(9)}`
    : (mobile ?? '');

const editSchema = z.object({
  first_name: z.string().trim().min(1, 'Add a first name.').max(100),
  last_name: z.string().trim().min(1, 'Add a last name.').max(100),
  mobile_number: z
    .string()
    .transform((v) => v.replace(/\s+/g, ''))
    .refine(
      (v) => /^(\+63|0)9\d{9}$/.test(v),
      'Use a Philippine mobile number, like 0917 555 0142.',
    ),
  reason: reasonSchema(500),
});

export function EditSheet({
  account,
  open,
  onClose,
  onDone,
}: {
  account: Account;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const name = `account:${account.id}:edit`;
  const [problem, setProblem] = useState<Problem>(null);
  const current = {
    first_name: account.first_name,
    last_name: account.last_name,
    mobile_number: localMobile(account.mobile_number),
    reason: '',
  };
  const form = useForm<
    z.input<typeof editSchema>,
    unknown,
    z.output<typeof editSchema>
  >({
    resolver: zodResolver(editSchema),
    defaultValues: draftOr(name, current),
  });
  useKeepDraft(name, form);
  const text = useWatch({ control: form.control, name: 'reason' }) ?? '';
  const busy = form.formState.isSubmitting;
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    const result = await editAccount(queryClient, account, values);
    if (result.ok) {
      useDrafts.getState().clear(name);
      onClose();
      onDone();
      return;
    }
    const { error } = result;
    if (error.status === 422) {
      let mapped = false;
      for (const field of [
        'first_name',
        'last_name',
        'mobile_number',
        'reason',
      ] as const) {
        const message = error.field(field);
        if (message) {
          form.setError(field, { message });
          mapped = true;
        }
      }
      if (mapped) return;
    }
    setProblem(result);
  });

  const field = (
    key: 'first_name' | 'last_name' | 'mobile_number',
    label: string,
    help?: string,
  ) => (
    <div className="fld">
      <label htmlFor={`acc-${key}`}>{label}</label>
      <input
        id={`acc-${key}`}
        className="inp"
        inputMode={key === 'mobile_number' ? 'tel' : undefined}
        aria-invalid={Boolean(errors[key]) || undefined}
        {...form.register(key)}
      />
      {errors[key] ? (
        <p className="ferr" role="alert">
          <WarningCircleIcon size={16} aria-hidden="true" />
          {errors[key]?.message}
        </p>
      ) : (
        help && <p className="help">{help}</p>
      )}
    </div>
  );

  return (
    <SideSheet
      open={open}
      onClose={onClose}
      icon={<UserIcon size={22} weight="bold" />}
      title="Edit shopper profile"
      sub={`${account.name}${account.created_at ? `, shopper since ${new Date(account.created_at).getFullYear()}` : ''}`}
    >
      <form className="shf-form" onSubmit={(e) => void submit(e)} noValidate>
        <div className="shb">
          <div className="grid grid-cols-2 gap-3">
            {field('first_name', 'First name')}
            {field('last_name', 'Last name')}
          </div>
          <div className="fld">
            <span className="lab">Email</span>
            <p className="ro">{account.email}</p>
            <p className="help">
              The shopper changes their own email in the app, so they can verify
              it.
            </p>
          </div>
          {field('mobile_number', 'Mobile number')}
          <div className="fld">
            <label htmlFor="acc-reason">Reason (kept in the audit log)</label>
            <textarea
              id="acc-reason"
              className="inp ta"
              placeholder="Say why you are changing this"
              maxLength={500}
              aria-invalid={Boolean(errors.reason) || undefined}
              {...form.register('reason')}
            />
            <Counter text={text} error={errors.reason?.message} max={500} />
          </div>
          <div className="notice n-neu">
            <LockIcon size={18} aria-hidden="true" />
            <p>
              Passwords, payment wallets and bookings can&apos;t be edited here.{' '}
              {account.first_name} is told by email that their profile changed.
            </p>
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
              onClose();
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={cx('btn pri', busy && 'busy')}
            disabled={busy}
          >
            {busy ? 'Saving' : problem?.unknown ? 'Send again' : 'Save changes'}
          </button>
        </div>
      </form>
    </SideSheet>
  );
}
