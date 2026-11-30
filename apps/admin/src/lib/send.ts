import { ApiError } from './api-error';

/**
 * One Idempotency-Key per pending action (KNOWN-PROBLEMS P8), by a name such as "store:12:credits".
 * Module memory only: a key never outlives the tab, and it is dropped once the server gives a definite answer.
 */
const keys = new Map<string, string>();

export type Sent<T> =
  | { ok: true; data: T }
  /** `unknown`: no definite answer and the check found nothing; "Send again" reuses the same key. */
  | { ok: false; error: ApiError; unknown: boolean };

/**
 * Sends an admin mutation with its kept key. Never retries by itself: after a timeout or a server
 * error it first asks `applied` whether the change already landed, then leaves the next step to the admin.
 */
export async function send<T>(
  name: string,
  run: (key: string) => Promise<T>,
  applied?: () => Promise<T | undefined>,
): Promise<Sent<T>> {
  let key = keys.get(name);
  if (!key) {
    key = crypto.randomUUID();
    keys.set(name, key);
  }
  try {
    const data = await run(key);
    keys.delete(name);
    return { ok: true, data };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const code = error.field('domain');
    const definite =
      error.status >= 400 &&
      error.status < 500 &&
      error.status !== 408 &&
      error.status !== 429 &&
      code !== 'IDEMPOTENCY_IN_PROGRESS';
    if (definite) {
      keys.delete(name);
      return { ok: false, error, unknown: false };
    }
    const data = await applied?.().catch(() => undefined);
    if (data !== undefined) {
      keys.delete(name);
      return { ok: true, data };
    }
    return { ok: false, error, unknown: true };
  }
}

/** Forgets a kept key, e.g. when the admin closes the dialog and starts over. */
export const dropKey = (name: string) => keys.delete(name);
