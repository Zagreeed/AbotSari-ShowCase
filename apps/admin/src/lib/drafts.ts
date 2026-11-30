import { useEffect } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { create } from 'zustand';

/**
 * Unsent reasons and edits by a name such as "store:12:credits", so they survive a trip to sign in
 * (KNOWN-PROBLEMS P2). Memory only: never persisted.
 */
export const useDrafts = create<{
  drafts: Record<string, Record<string, unknown>>;
  save: (name: string, values: Record<string, unknown>) => void;
  clear: (name: string) => void;
}>()((set) => ({
  drafts: {},
  save: (name, values) =>
    set(({ drafts }) => ({ drafts: { ...drafts, [name]: values } })),
  clear: (name) =>
    set(({ drafts }) => {
      const next = { ...drafts };
      delete next[name];
      return { drafts: next };
    }),
}));

/** The form's starting values: the kept draft when there is one. */
export const draftOr = <T extends FieldValues>(
  name: string,
  defaults: T,
): T => ({
  ...defaults,
  ...(useDrafts.getState().drafts[name] as Partial<T> | undefined),
});

/** Keeps every change to the form as its draft until the form is sent. */
export function useKeepDraft<T extends FieldValues>(
  name: string,
  form: UseFormReturn<T>,
) {
  useEffect(() => {
    const sub = form.watch((values) => useDrafts.getState().save(name, values));
    return () => sub.unsubscribe();
  }, [name, form]);
}
