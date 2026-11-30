import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowCounterClockwiseIcon,
  WarningCircleIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { Counter, DecisionDialog } from '@/components/dialogs';
import { cx } from '@/lib/cx';

import { type Application, sendDecision } from './api';
import { DOC_NAMES, docsByType } from './format';
import { useReview } from './review-store';

const MAX = 1000;
const reason = z
  .string()
  .trim()
  .min(5, 'The reason must be at least 5 characters.')
  .max(MAX, `Keep the reason under ${MAX} characters.`);

const rejectSchema = z.object({ reason });

export function RejectDialog({
  app,
  open,
  onClose,
}: {
  app: Application;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const draftKey = `${app.id}:reject`;
  const setDraft = useReview((s) => s.setDraft);
  const form = useForm({
    resolver: zodResolver(rejectSchema),
    defaultValues: { reason: useReview.getState().drafts[draftKey] ?? '' },
  });
  const text = useWatch({ control: form.control, name: 'reason' });
  const ready = text.trim().length >= 5;
  const error = form.formState.errors.reason?.message;

  const submit = form.handleSubmit(async ({ reason: value }) => {
    const failed = await sendDecision(queryClient, app, {
      kind: 'reject',
      reason: value,
    });
    if (failed?.status === 422) {
      form.setError('reason', {
        message: failed.field('reason') ?? failed.message,
      });
      return;
    }
    onClose();
  });

  return (
    <DecisionDialog
      open={open}
      onClose={onClose}
      tone="bad"
      icon={<XIcon size={22} weight="bold" />}
      title={`Reject ${app.name}?`}
      sub="This ends the application. It can't be reopened; the owner would have to apply again."
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="db">
          <div className="fld">
            <label htmlFor="reject-reason">Reason the owner will read</label>
            <textarea
              id="reject-reason"
              className="inp ta"
              placeholder="Write what the owner needs to know"
              maxLength={MAX}
              aria-invalid={Boolean(error) || undefined}
              autoFocus
              {...form.register('reason', {
                onChange: (e: { target: { value: string } }) =>
                  setDraft(draftKey, e.target.value),
              })}
            />
            <Counter text={text} error={error} />
          </div>
          <div className="notice n-neu">
            <WarningCircleIcon size={18} aria-hidden="true" />
            <p>
              Prefer <b>Request changes</b> when a document can be fixed.
            </p>
          </div>
        </div>
        <div className="df">
          <button type="button" className="btn sec" onClick={onClose}>
            Keep reviewing
          </button>
          <button
            type="submit"
            className={cx('btn dfill', form.formState.isSubmitting && 'busy')}
            disabled={!ready || form.formState.isSubmitting}
            title={ready ? undefined : 'Write at least 5 characters first'}
          >
            {!form.formState.isSubmitting && (
              <XIcon size={16} aria-hidden="true" />
            )}
            {form.formState.isSubmitting ? 'Rejecting' : 'Reject application'}
          </button>
        </div>
      </form>
    </DecisionDialog>
  );
}

const changesSchema = z.object({
  documentIds: z
    .array(z.coerce.number())
    .min(1, 'Pick at least one document to redo.'),
  reason,
});

export function ChangesDialog({
  app,
  open,
  preselect,
  onClose,
}: {
  app: Application;
  open: boolean;
  preselect: number[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const draftKey = `${app.id}:changes`;
  const setDraft = useReview((s) => s.setDraft);
  const form = useForm({
    resolver: zodResolver(changesSchema),
    defaultValues: {
      documentIds: preselect.map(String),
      reason: useReview.getState().drafts[draftKey] ?? '',
    },
  });
  const text = useWatch({ control: form.control, name: 'reason' });
  const docs = docsByType(app);
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async ({ documentIds, reason: value }) => {
    const failed = await sendDecision(queryClient, app, {
      kind: 'changes',
      reason: value,
      documentIds,
    });
    if (failed?.status === 422) {
      const docError =
        failed.field('document_ids') ?? failed.field('document_ids.0');
      if (docError) form.setError('documentIds', { message: docError });
      form.setError('reason', {
        message: failed.field('reason') ?? (docError ? '' : failed.message),
      });
      return;
    }
    onClose();
  });

  return (
    <DecisionDialog
      open={open}
      onClose={onClose}
      tone="hold"
      icon={<ArrowCounterClockwiseIcon size={22} weight="bold" />}
      title="Request changes"
      sub={`${app.name} goes back to the owner with your note.`}
    >
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="db">
          <fieldset className="fld">
            <legend className="lab">Documents to redo</legend>
            {docs.map(
              (doc) =>
                doc && (
                  <label key={doc.id} className="check">
                    <input
                      type="checkbox"
                      value={String(doc.id)}
                      {...form.register('documentIds')}
                    />
                    {DOC_NAMES[doc.document_type]}
                  </label>
                ),
            )}
            {errors.documentIds?.message ? (
              <p className="ferr" role="alert">
                <WarningCircleIcon size={16} aria-hidden="true" />
                {errors.documentIds.message}
              </p>
            ) : (
              <p className="help">Pick at least one.</p>
            )}
          </fieldset>
          <div className="fld">
            <label htmlFor="changes-reason">What to fix</label>
            <textarea
              id="changes-reason"
              className="inp ta"
              placeholder="Tell the owner what to retake or replace"
              maxLength={MAX}
              aria-invalid={Boolean(errors.reason?.message) || undefined}
              {...form.register('reason', {
                onChange: (e: { target: { value: string } }) =>
                  setDraft(draftKey, e.target.value),
              })}
            />
            <Counter text={text} error={errors.reason?.message || undefined} />
          </div>
        </div>
        <div className="df">
          <button type="button" className="btn sec" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={cx('btn pri', form.formState.isSubmitting && 'busy')}
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting ? 'Sending' : 'Send back to owner'}
          </button>
        </div>
      </form>
    </DecisionDialog>
  );
}
