import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { authError } from './auth-api';
import type { AuthStatus } from './auth-types';

/**
 * One auth mutation (sign in, register, verify, resend, forgot, reset). It never retries on its
 * own: a second press is the person's decision. The failure stays until the next submit, so the
 * form keeps its input and its message together.
 */
export function useAuthForm<T, R = unknown>(action: (values: T) => Promise<R>) {
  const busy = useRef(false);
  // An earlier try that never reached an answer may still have gone through on the server, so a
  // later "already done" refusal (email taken, reset link used) can be that try's success.
  const [uncertain, setUncertain] = useState(false);
  const mutation = useMutation({
    mutationFn: action,
    retry: false,
    onSuccess: () => setUncertain(false),
    onError: (error) => {
      if (authError(error).status === 0) setUncertain(true);
    },
  });
  const failure = mutation.error ? authError(mutation.error) : undefined;
  const status: AuthStatus | undefined = failure && {
    tone: 'danger',
    message: failure.message,
  };
  const onSubmit = async (values: T) => {
    if (busy.current) return;
    busy.current = true;
    try {
      return await mutation.mutateAsync(values);
    } catch {
      return undefined;
    } finally {
      busy.current = false;
    }
  };
  return {
    submitting: mutation.isPending,
    status,
    fieldErrors: failure?.fields,
    failure,
    uncertain,
    onSubmit,
    reset: mutation.reset,
  };
}
