import { queryClient } from './query-client';
import { clearSession } from './token';

/** Why the admin is back on the sign-in page; the login route reads it from `?reason=`. */
export type SessionEndReason = 'expired' | 'revoked' | 'signed-out';

type ToLogin = (reason: SessionEndReason) => void;
let toLogin: ToLogin = () => {};

/** main.tsx wires this to the router once, so lib code never imports the route tree. */
export function onSessionEnd(navigate: ToLogin) {
  toLogin = navigate;
}

let ending = false;

/** Drops the token and every cached answer, then sends the admin to sign in. Runs once per ending. */
export function endSession(reason: SessionEndReason) {
  if (ending) return;
  ending = true;
  clearSession();
  queryClient.clear();
  toLogin(reason);
  queueMicrotask(() => {
    ending = false;
  });
}
