import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { BookingApiError } from '@/features/booking/booking-api';
import { newKey } from '../application-api';
import { useRefreshOwner } from '../scan/scan-api';

/**
 * How a decision on this screen stands. `checking` is an unknown result: the connection dropped
 * before the server answered, so the screen re-reads the record and blocks another submission
 * until it knows. `refused` carries the server's own message, verbatim.
 */
export type Look =
  | { kind: 'ready' }
  | { kind: 'checking'; failed: boolean }
  | { kind: 'refused'; message: string; code?: string }
  | { kind: 'unchanged' };

/** What the re-read found: the decision landed, it did not, or the re-read itself failed. */
export type Recheck = 'changed' | 'same' | 'failed';

/** Takes the record's stamp as a decision is sent, and later re-reads it to compare. */
export type Rechecker = {
  snapshot: () => string | null;
  check: (before: string | null) => Promise<Recheck>;
};

export function useFlowMutation<T>({
  scope,
  run,
  recheck,
  onLanded,
  onFields,
}: {
  scope: string;
  run: (key: string) => Promise<T>;
  /** Re-reads the authoritative record and says whether it moved since the submission. */
  recheck: Rechecker;
  onLanded: () => void;
  /** A 422 on a field: the request did nothing, and the message belongs at that control. */
  onFields?: (fields: Record<string, string[]>) => boolean;
}) {
  const refreshOwner = useRefreshOwner();
  // One key per intended decision, kept through an unknown result: a second press after the
  // re-read replays the same request, which the server answers once.
  const key = useRef(newKey(scope));
  const [look, setLook] = useState<Look>({ kind: 'ready' });
  // The record as it stood when the decision was sent, so a refresh that lands meanwhile cannot
  // make a landed decision look unchanged.
  const sent = useRef<string | null>(null);

  const landed = async () => {
    key.current = newKey(scope);
    setLook({ kind: 'ready' });
    await refreshOwner();
    onLanded();
  };
  const check = async () => {
    setLook({ kind: 'checking', failed: false });
    const found = await recheck.check(sent.current);
    if (found === 'failed') setLook({ kind: 'checking', failed: true });
    else if (found === 'changed') await landed();
    else setLook({ kind: 'unchanged' });
  };
  const mutation = useMutation({
    mutationFn: () => {
      sent.current = recheck.snapshot();
      return run(key.current);
    },
    retry: false,
    onSuccess: landed,
    onError: async (error) => {
      const e = error as BookingApiError;
      // Still running under the same key is not a refusal: the answer is simply not in yet.
      if (e.uncertain || e.code === 'IDEMPOTENCY_IN_PROGRESS') return check();
      if (!e.code && e.status === 422 && onFields?.(e.fields)) {
        setLook({ kind: 'ready' });
        return;
      }
      // The record moved on under us, or the server refused: show its words, and re-read so the
      // screen behind the message is the booking as it is now.
      setLook({ kind: 'refused', message: e.message, code: e.code });
      await refreshOwner();
    },
  });

  return {
    submit: () => {
      if (look.kind === 'checking' || mutation.isPending) return;
      mutation.mutate();
    },
    pending: mutation.isPending,
    /** Submitting is blocked while the result is unknown. */
    blocked: mutation.isPending || look.kind === 'checking',
    look,
    check,
    /** A changed payload is a different request, so it gets a new key. */
    rekey: () => {
      key.current = newKey(scope);
    },
    clear: () => setLook({ kind: 'ready' }),
  };
}
