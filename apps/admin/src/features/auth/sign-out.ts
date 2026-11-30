import { endSession } from '@/lib/session';

import { signOutRequest } from './api';

/** Deletes the token server-side once (no retry), then always clears it here, whatever the answer. */
export async function signOut() {
  try {
    await signOutRequest();
  } catch {
    // Already expired, revoked or offline: the token is cleared locally either way.
  } finally {
    endSession('signed-out');
  }
}
