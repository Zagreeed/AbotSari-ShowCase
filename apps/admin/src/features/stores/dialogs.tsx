import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRightIcon,
  CoinsIcon,
  DownloadSimpleIcon,
  EyeIcon,
  EyeSlashIcon,
  LockIcon,
  PlusIcon,
  StorefrontIcon,
  WalletIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Radio, RadioGroup } from 'react-aria-components';
import { z } from 'zod';

import {
  DecisionDialog,
  ReasonField,
  reason,
  settleSend,
  SideSheet,
  type Problem,
} from '@/components/dialogs';
import { saveBlob } from '@/components/list';
import { SendProblem } from '@/components/SendProblem';
import { cx } from '@/lib/cx';
import { draftOr, useDrafts, useKeepDraft } from '@/lib/drafts';
import { plural } from '@/lib/format';
import { dropKey } from '@/lib/send';

import {
  addCredits,
  editStore,
  exportStoreAnalytics,
  periodRange,
  PERIODS,
  setListing,
  type Period,
  type Store,
} from './api';

const reasonOnly = z.object({ reason: reason(1000) });

export function UnlistDialog({
  store,
  open,
  onClose,
  onDone,
}: {
  store: Store;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const name = `store:${store.id}:unlist`;
  const [problem, setProblem] = useState<Problem>(null);
  const form = useForm({
    resolver: zodResolver(reasonOnly),
    defaultValues: draftOr(name, { reason: '' }),
  });
  useKeepDraft(name, form);
  const ready =
    (useWatch({ control: form.control, name: 'reason' }) ?? '').trim().length >=
    5;
  const busy = form.formState.isSubmitting;
  const cap = store.capacity;

  const submit = form.handleSubmit(async ({ reason: value }) => {
    if (
      await settleSend(
        form,
        setProblem,
        setListing(queryClient, store, false, value),
      )
    ) {
      useDrafts.getState().clear(name);
      form.reset({ reason: '' });
      onClose();
      onDone();
    }
  });

  return (
    <DecisionDialog
      open={open}
      onClose={onClose}
      tone="bad"
      icon={<EyeSlashIcon size={22} weight="bold" />}
      title={`Take ${store.name} off the map?`}
      sub="Shoppers stop finding it in search and on the map. You can list it again later."
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="db">
          <ReasonField
            form={form}
            id="unlist-reason"
            label="Reason (kept in the audit log)"
            max={1000}
          />
          {cap && cap.held + cap.reserved > 0 ? (
            <div className="notice n-warn">
              <WarningCircleIcon size={18} aria-hidden="true" />
              <div>
                <b>
                  {plural(cap.held, 'parcel')} {cap.held === 1 ? 'is' : 'are'}{' '}
                  held here and {cap.reserved}{' '}
                  {cap.reserved === 1 ? 'is' : 'are'} reserved
                </b>
                <p>
                  Those bookings stay open: the owner can still receive and
                  release their parcels. Only new bookings stop. Low-credit and
                  almost-full warnings to the owner also pause while it&apos;s
                  off the map.
                </p>
              </div>
            </div>
          ) : (
            <div className="notice n-neu">
              <WarningCircleIcon size={18} aria-hidden="true" />
              <p>
                No parcels are held here. Only new bookings stop; low-credit and
                almost-full warnings to the owner pause while it&apos;s off the
                map.
              </p>
            </div>
          )}
          <SendProblem problem={problem} />
        </div>
        <div className="df">
          <button type="button" className="btn sec" onClick={onClose}>
            Keep listed
          </button>
          <button
            type="submit"
            className={cx('btn dfill', busy && 'busy')}
            disabled={!ready || busy}
          >
            {!busy && <EyeSlashIcon size={16} aria-hidden="true" />}
            {busy
              ? 'Taking off'
              : problem?.unknown
                ? 'Send again'
                : 'Take off the map'}
          </button>
        </div>
      </form>
    </DecisionDialog>
  );
}

export function ListDialog({
  store,
  open,
  onClose,
  onDone,
  onRefused,
}: {
  store: Store;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  onRefused: () => void;
}) {
  const queryClient = useQueryClient();
  const name = `store:${store.id}:list`;
  const [problem, setProblem] = useState<Problem>(null);
  const form = useForm({
    resolver: zodResolver(reasonOnly),
    defaultValues: draftOr(name, { reason: '' }),
  });
  useKeepDraft(name, form);
  const ready =
    (useWatch({ control: form.control, name: 'reason' }) ?? '').trim().length >=
    5;
  const busy = form.formState.isSubmitting;

  const submit = form.handleSubmit(async ({ reason: value }) => {
    setProblem(null);
    const result = await setListing(queryClient, store, true, value);
    if (result.ok) {
      useDrafts.getState().clear(name);
      form.reset({ reason: '' });
      onClose();
      onDone();
    } else if (
      result.error.field('domain') === 'STORE_LISTING_NOT_ACTIVATABLE'
    ) {
      onRefused();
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
      icon={<EyeIcon size={22} weight="bold" />}
      title={`List ${store.name} again?`}
      sub="Shoppers can find and book it again as soon as it's listed."
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="db">
          <ReasonField
            form={form}
            id="list-reason"
            label="Reason (kept in the audit log)"
            max={1000}
          />
          <SendProblem problem={problem} />
        </div>
        <div className="df">
          <button type="button" className="btn sec" onClick={onClose}>
            Keep off the map
          </button>
          <button
            type="submit"
            className={cx('btn pri', busy && 'busy')}
            disabled={!ready || busy}
          >
            {!busy && <EyeIcon size={16} aria-hidden="true" />}
            {busy ? 'Listing' : problem?.unknown ? 'Send again' : 'List again'}
          </button>
        </div>
      </form>
    </DecisionDialog>
  );
}

export function RefusedDialog({
  store,
  open,
  onClose,
}: {
  store: Store;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <DecisionDialog
      open={open}
      onClose={onClose}
      tone="bad"
      icon={<WarningCircleIcon size={22} weight="bold" />}
      title="This store can't be listed"
      sub="Only an approved store can be activated."
    >
      <div className="db">
        <p>
          {store.name}&apos;s application is{' '}
          <b>{store.application_status.replace('_', ' ')}</b>. The owner needs
          to submit a new application, and it needs your approval first.
        </p>
      </div>
      <div className="df">
        <button type="button" className="btn pri" autoFocus onClick={onClose}>
          OK
        </button>
      </div>
    </DecisionDialog>
  );
}

const WHYS = [
  { id: 'goodwill', label: 'Goodwill' },
  { id: 'fix_mistake', label: 'Fix a mistake' },
  { id: 'promotion', label: 'Promotion' },
] as const;

const creditsSchema = z.object({
  credits: z.coerce
    .number({ message: 'Add between 1 and 500 credits.' })
    .int('Add whole credits.')
    .min(1, 'Add between 1 and 500 credits.')
    .max(500, 'Add between 1 and 500 credits.'),
  why: z.enum(['goodwill', 'fix_mistake', 'promotion']),
  reason: reason(500),
});

export function CreditsDialog({
  store,
  open,
  onClose,
  onDone,
}: {
  store: Store;
  open: boolean;
  onClose: () => void;
  onDone: (fresh: Store, credits: number) => void;
}) {
  const queryClient = useQueryClient();
  const name = `store:${store.id}:credits`;
  const [problem, setProblem] = useState<Problem>(null);
  const form = useForm<
    z.input<typeof creditsSchema>,
    unknown,
    z.output<typeof creditsSchema>
  >({
    resolver: zodResolver(creditsSchema),
    defaultValues: draftOr(name, {
      credits: '' as unknown as number,
      why: 'goodwill' as const,
      reason: '',
    }),
  });
  useKeepDraft(name, form);
  const amount = Number(useWatch({ control: form.control, name: 'credits' }));
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 500;
  const busy = form.formState.isSubmitting;
  const errors = form.formState.errors;

  const close = () => {
    // A definite answer already dropped the key; closing after "couldn't confirm" starts a new decision.
    if (problem?.unknown) dropKey(name);
    setProblem(null);
    onClose();
  };

  const submit = form.handleSubmit(async (values) => {
    const fresh = await settleSend(
      form,
      setProblem,
      addCredits(queryClient, store, values),
    );
    if (fresh) {
      useDrafts.getState().clear(name);
      form.reset({
        credits: '' as unknown as number,
        why: 'goodwill',
        reason: '',
      });
      onClose();
      onDone(fresh, values.credits);
    }
  });

  return (
    <DecisionDialog
      open={open}
      onClose={close}
      tone="own"
      wide
      icon={<CoinsIcon size={22} weight="bold" />}
      title={`Add parcel credits to ${store.name}`}
      sub="Credits are added to the store's balance right away and written to its ledger as a manual adjustment."
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="db">
          <div className="crow">
            <div className="fld">
              <label htmlFor="credits-amount">Credits to add</label>
              <input
                id="credits-amount"
                className="inp w-[180px]"
                type="number"
                inputMode="numeric"
                min={1}
                max={500}
                aria-invalid={Boolean(errors.credits) || undefined}
                aria-describedby="credits-help"
                autoFocus
                {...form.register('credits')}
              />
              {errors.credits ? (
                <p className="ferr" role="alert" id="credits-help">
                  <WarningCircleIcon size={16} aria-hidden="true" />
                  {errors.credits.message}
                </p>
              ) : (
                <p className="help" id="credits-help">
                  1 to 500 at a time.
                </p>
              )}
            </div>
            <div className="bal" aria-live="polite">
              <span className="lbl">Free credits</span>
              <span>
                <b>{store.credits.available}</b>
                <ArrowRightIcon size={16} aria-hidden="true" />
                <b className="t-shop">
                  {store.credits.available + (valid ? amount : 0)}
                </b>
              </span>
            </div>
          </div>
          <Controller
            control={form.control}
            name="why"
            render={({ field }) => (
              <div className="fld">
                <span className="lab" id="why-l">
                  Why
                </span>
                <RadioGroup
                  className="seg self-start"
                  aria-labelledby="why-l"
                  orientation="horizontal"
                  value={field.value}
                  onChange={field.onChange}
                >
                  {WHYS.map((w) => (
                    <Radio key={w.id} value={w.id}>
                      {w.label}
                    </Radio>
                  ))}
                </RadioGroup>
              </div>
            )}
          />
          <ReasonField
            form={form}
            id="credits-reason"
            label="Reason (kept in the audit log, shown to the owner)"
            max={500}
            placeholder="Say why the store is getting these credits"
          />
          <div className="notice n-neu">
            <WalletIcon size={18} aria-hidden="true" />
            <p>
              No money moves. These credits are not a sale, so they never count
              as revenue.
            </p>
          </div>
          <SendProblem problem={problem} />
        </div>
        <div className="df">
          <button type="button" className="btn sec" onClick={close}>
            Cancel
          </button>
          <button
            type="submit"
            className={cx('btn pri', busy && 'busy')}
            disabled={busy}
          >
            {!busy && <PlusIcon size={16} aria-hidden="true" />}
            {busy
              ? 'Adding'
              : problem?.unknown
                ? 'Send again'
                : valid
                  ? `Add ${plural(amount, 'credit')}`
                  : 'Add credits'}
          </button>
        </div>
      </form>
    </DecisionDialog>
  );
}

const SECTIONS = [
  { id: 'bookings', label: 'Bookings by type and outcome', on: true },
  { id: 'fees', label: 'Service fees earned', on: true },
  { id: 'credits', label: 'Credits bought and used', on: true },
  { id: 'ratings', label: 'Ratings and comments', on: false },
  { id: 'owner', label: 'Owner name and contact', on: false },
] as const;

const PERIOD_LABEL: Record<Period, string> = {
  '7': '7 days',
  '30': '30 days',
  '90': '90 days',
  '365': 'Year',
};

export function ExportDialog({
  store,
  period: pagePeriod,
  open,
  onClose,
}: {
  store: Store;
  period: Period;
  open: boolean;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<'pdf' | 'xlsx'>('pdf');
  const [period, setPeriod] = useState<Period>(pagePeriod);
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(SECTIONS.filter((s) => s.on).map((s) => s.id)),
  );
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  const range = periodRange(period);
  const sections = SECTIONS.map((s) => s.id).filter((id) => picked.has(id));
  const hasData = sections.some((s) => s !== 'owner');

  const run = () => {
    if (format === 'pdf') {
      const query = new URLSearchParams({
        ...range,
        sections: sections.join(','),
      });
      // Same tab family, so the print page reads the same session (sessionStorage is copied on open).
      window.open(`/print/stores/${store.id}?${query}`, '_blank');
      onClose();
      return;
    }
    setState('busy');
    exportStoreAnalytics(store.id, range, sections).then(
      (blob) => {
        saveBlob(blob, `store-${store.id}-${range.from}-to-${range.to}.xlsx`);
        setState('idle');
        onClose();
      },
      (error: Error) =>
        setState(error.message || "The export didn't download."),
    );
  };

  return (
    <DecisionDialog
      open={open}
      onClose={onClose}
      tone="own"
      wide
      icon={<DownloadSimpleIcon size={22} weight="bold" />}
      title={`Export ${store.name} analytics`}
      sub="The same figures this page shows, for the period you pick."
    >
      <div className="db">
        <div className="fld">
          <span className="lab" id="fmt-l">
            Format
          </span>
          <RadioGroup
            className="seg self-start"
            aria-labelledby="fmt-l"
            orientation="horizontal"
            value={format}
            onChange={(v) => setFormat(v as 'pdf' | 'xlsx')}
          >
            <Radio value="pdf">PDF report</Radio>
            <Radio value="xlsx">Excel tables</Radio>
          </RadioGroup>
        </div>
        <div className="fld">
          <span className="lab" id="per-l">
            Period
          </span>
          <RadioGroup
            className="seg self-start"
            aria-labelledby="per-l"
            orientation="horizontal"
            value={period}
            onChange={(v) => setPeriod(v as Period)}
          >
            {(Object.keys(PERIODS) as Period[]).map((p) => (
              <Radio key={p} value={p}>
                {PERIOD_LABEL[p]}
              </Radio>
            ))}
          </RadioGroup>
        </div>
        <fieldset className="fld">
          <legend className="lab">What to include</legend>
          {SECTIONS.map((s) => (
            <label key={s.id} className="check">
              <input
                type="checkbox"
                checked={picked.has(s.id)}
                onChange={(e) =>
                  setPicked((now) => {
                    const next = new Set(now);
                    if (e.target.checked) next.add(s.id);
                    else next.delete(s.id);
                    return next;
                  })
                }
              />
              {s.label}
            </label>
          ))}
        </fieldset>
        <div className="notice n-neu">
          <LockIcon size={18} aria-hidden="true" />
          <p>
            Owner name and contact are off by default. Turn them on only for
            internal use.
          </p>
        </div>
        {state !== 'idle' && state !== 'busy' && (
          <p className="ferr" role="alert">
            <WarningCircleIcon size={16} aria-hidden="true" />
            {state}
          </p>
        )}
      </div>
      <div className="df">
        {!hasData && (
          <span className="help mr-auto">
            Pick at least one section with figures.
          </span>
        )}
        <button type="button" className="btn sec" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={cx('btn pri', state === 'busy' && 'busy')}
          disabled={!hasData || state === 'busy'}
          onClick={run}
        >
          {state !== 'busy' && (
            <DownloadSimpleIcon size={16} aria-hidden="true" />
          )}
          {state === 'busy'
            ? 'Exporting'
            : format === 'pdf'
              ? 'Open PDF report'
              : 'Export Excel'}
        </button>
      </div>
    </DecisionDialog>
  );
}

const editSchema = z.object({
  name: z.string().trim().min(1, 'The store needs a name.').max(200),
  address: z.string().trim().min(1, 'Add the street address.').max(2000),
  barangay: z.string().trim().min(1, 'Add the barangay.').max(100),
  city: z.string().trim().min(1, 'Add the city.').max(100),
  reason: reason(500),
});

export function EditSheet({
  store,
  open,
  onClose,
  onDone,
}: {
  store: Store;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const name = `store:${store.id}:edit`;
  const [problem, setProblem] = useState<Problem>(null);
  const current = {
    name: store.name,
    address: store.address,
    barangay: store.barangay,
    city: store.city,
    reason: '',
  };
  const form = useForm({
    resolver: zodResolver(editSchema),
    defaultValues: draftOr(name, current),
  });
  useKeepDraft(name, form);
  const busy = form.formState.isSubmitting;
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    if (
      await settleSend(form, setProblem, editStore(queryClient, store, values))
    ) {
      useDrafts.getState().clear(name);
      onClose();
      onDone();
    }
  });

  const text = (
    field: 'name' | 'address' | 'barangay' | 'city',
    label: string,
    help?: string,
  ) => (
    <div className="fld">
      <label htmlFor={`edit-${field}`}>{label}</label>
      <input
        id={`edit-${field}`}
        className="inp"
        aria-invalid={Boolean(errors[field]) || undefined}
        {...form.register(field)}
      />
      {errors[field] ? (
        <p className="ferr" role="alert">
          <WarningCircleIcon size={16} aria-hidden="true" />
          {errors[field]?.message}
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
      icon={<StorefrontIcon size={22} weight="bold" />}
      title="Edit store profile"
      sub={`${store.name}${store.owner ? `, owner ${store.owner.name}` : ''}`}
    >
      <form className="shf-form" onSubmit={(e) => void submit(e)} noValidate>
        <div className="shb">
          {text(
            'name',
            'Store name',
            'Shoppers see this name on the map and in bookings.',
          )}
          {text('address', 'Street address')}
          <div className="grid grid-cols-2 gap-3">
            {text('barangay', 'Barangay')}
            {text('city', 'City')}
          </div>
          <p className="help">
            The map pin stays where the owner put it. If shoppers can&apos;t
            find the store, ask the owner to move the pin in the store app.
          </p>
          <ReasonField
            form={form}
            id="edit-reason"
            label="Reason (kept in the audit log)"
            max={500}
          />
          <div className="notice n-neu">
            <LockIcon size={18} aria-hidden="true" />
            <p>
              Hours, parcel space, fees, receiving wallets and the owner&apos;s
              contact stay with the owner. Ask them to change those in the store
              app.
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
