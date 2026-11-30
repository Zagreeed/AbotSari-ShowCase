import {
  CheckCircleIcon,
  WarningCircleIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useEffect, type ReactNode } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import {
  useWatch,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from 'react-hook-form';
import { z } from 'zod';

import type { ApiError } from '@/lib/api-error';
import { cx } from '@/lib/cx';
import type { Sent } from '@/lib/send';

/** A centred decision dialog: 560 wide, 140 down, over the scrim. Destructive buttons fill only in here. */
export function DecisionDialog({
  open,
  onClose,
  tone,
  icon,
  title,
  sub,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  tone: 'bad' | 'hold' | 'own' | 'ok';
  icon: ReactNode;
  title: string;
  sub: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <ModalOverlay
      className="scrim"
      isOpen={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      isDismissable
    >
      <Modal className={cx('dlg', wide && 'wide')}>
        <Dialog className="outline-none">
          <div className="dh">
            <span className={cx('disc', tone)} aria-hidden="true">
              {icon}
            </span>
            <div>
              <Heading slot="title" className="h2 dtitle">
                {title}
              </Heading>
              <p className="sub">{sub}</p>
            </div>
          </div>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** A side sheet pinned right: white header and footer bars around a cream body. */
export function SideSheet({
  open,
  onClose,
  icon,
  title,
  sub,
  children,
}: {
  open: boolean;
  onClose: () => void;
  icon: ReactNode;
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <ModalOverlay
      className="scrim sheetwrap"
      isOpen={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      isDismissable
    >
      <Modal className="sheet">
        <Dialog className="sheet-in outline-none">
          <div className="shh">
            <span className="disc own" aria-hidden="true">
              {icon}
            </span>
            <div className="min-w-0">
              <Heading slot="title" className="h2 dtitle">
                {title}
              </Heading>
              <p className="sub">{sub}</p>
            </div>
            <button
              type="button"
              className="btn sec sm ml-auto"
              aria-label="Close"
              onClick={onClose}
            >
              <XIcon size={16} aria-hidden="true" />
            </button>
          </div>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** "74 of 1000 characters. At least 5.", or the field's error in its place. */
export function Counter({
  text,
  error,
  max = 1000,
}: {
  text: string;
  error?: string;
  max?: number;
}) {
  return error ? (
    <p className="ferr" role="alert">
      <WarningCircleIcon size={16} aria-hidden="true" />
      {error}
    </p>
  ) : (
    <p className="help">
      {text.length} of {max} characters. At least 5.
    </p>
  );
}

/** A confirmation that clears itself after 6 seconds (or when the admin closes it). */
export function Toast({
  message,
  onDone,
}: {
  message: string | null;
  onDone: () => void;
}) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, 6000);
    return () => clearTimeout(timer);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className="toast" role="status">
      <CheckCircleIcon size={18} weight="fill" aria-hidden="true" />
      <span>{message}</span>
      <button
        type="button"
        className="btn ghost sm"
        aria-label="Dismiss"
        onClick={onDone}
      >
        <XIcon size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export type Problem = { error: ApiError; unknown: boolean } | null;

export const reason = (max: number) =>
  z
    .string()
    .trim()
    .min(5, 'The reason must be at least 5 characters.')
    .max(max, `Keep the reason under ${max} characters.`);

/**
 * Sends, then sorts the answer: field errors onto their fields, the rest into the dialog's notice.
 * Returns true when the change landed.
 */
export async function settleSend<T, F extends FieldValues>(
  form: UseFormReturn<F>,
  setProblem: (p: Problem) => void,
  sending: Promise<Sent<T>>,
): Promise<T | null> {
  setProblem(null);
  const result = await sending;
  if (result.ok) return result.data;
  const { error } = result;
  if (error.status === 422 && error.fieldErrors) {
    let mapped = false;
    for (const field of Object.keys(error.fieldErrors)) {
      const message = error.field(field);
      if (message && field in form.getValues()) {
        form.setError(field as Path<F>, { message });
        mapped = true;
      }
    }
    if (mapped) return null;
  }
  setProblem(result);
  return null;
}

export function ReasonField<F extends FieldValues>({
  form,
  id,
  label,
  max,
  placeholder = 'Say why, for the audit log',
}: {
  form: UseFormReturn<F>;
  id: string;
  label: string;
  max: number;
  placeholder?: string;
}) {
  const name = 'reason' as Path<F>;
  const text =
    (useWatch({ control: form.control, name }) as string | undefined) ?? '';
  const error = form.formState.errors.reason?.message as string | undefined;
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        className="inp ta"
        placeholder={placeholder}
        maxLength={max}
        aria-invalid={Boolean(error) || undefined}
        {...form.register(name)}
      />
      <Counter text={text} error={error} max={max} />
    </div>
  );
}
