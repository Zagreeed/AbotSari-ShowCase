import {
  CheckCircleIcon,
  TimerIcon,
  WarningIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { type CSSProperties, useEffect, useState } from 'react';

import { sendDecision } from './api';
import { useReview } from './review-store';

/** Approve waits this long before it is sent, so Undo never needs the server (the board's "10 s to undo"). */
export const HOLD_MS = 10_000;

/** Whole seconds left until `endsAt`, redrawn while it runs. */
export function useCountdown(endsAt: number | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === undefined) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [endsAt]);
  if (endsAt === undefined) return 0;
  // `now` can predate the hold until the first tick, so never show more than the hold itself.
  return Math.min(
    HOLD_MS / 1000,
    Math.max(0, Math.ceil((endsAt - now) / 1000)),
  );
}

/** Starts the Undo drain bar where the hold already is, so coming back mid-hold stays in step. */
export function holdStyle(endsAt: number) {
  const ran = Math.max(0, HOLD_MS - (endsAt - Date.now()));
  return {
    '--hold': `${HOLD_MS}ms`,
    '--hold-at': `-${ran}ms`,
  } as CSSProperties;
}

/**
 * Sends the held approval once its countdown runs out; Undo, or leaving the page, drops it with
 * nothing sent. The countdown, and then how the send went, shows on the decision bar, and as a
 * toast only while another application is open, so the two never cover each other.
 */
export function ApproveHold({
  openId,
  onOpen,
}: {
  openId: number | undefined;
  onOpen: (id: number) => void;
}) {
  const queryClient = useQueryClient();
  const hold = useReview((s) => s.hold);
  const endHold = useReview((s) => s.endHold);
  const left = useCountdown(hold?.endsAt);
  const sent = useReview((s) => s.sent);
  const setSent = useReview((s) => s.setSent);
  const result = useReview((s) =>
    sent ? s.outcomes[sent.appId]?.type : undefined,
  );

  useEffect(() => {
    if (!hold || left > 0) return;
    endHold();
    setSent({ appId: hold.appId, name: hold.name });
    void sendDecision(
      queryClient,
      { id: hold.appId, status: 'pending_review' },
      { kind: 'approve', documentIds: hold.documentIds },
    );
  }, [hold, left, endHold, setSent, queryClient]);

  // A success clears itself; anything else waits for the admin to look.
  useEffect(() => {
    if (result !== 'done') return;
    const timer = setTimeout(() => setSent(null), 6000);
    return () => clearTimeout(timer);
  }, [result, setSent]);

  // Closing the tab mid-countdown asks first; the approval would otherwise silently not happen.
  useEffect(() => {
    if (!hold) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hold]);

  // Leaving the page cancels the approval, and says so when the admin comes back.
  useEffect(
    () => () => {
      const {
        hold: pending,
        endHold: drop,
        setCancelled,
      } = useReview.getState();
      if (pending) {
        setCancelled(pending.name);
        drop();
      }
    },
    [],
  );

  if (hold && hold.appId !== openId) {
    return (
      <div className="toast" role="status">
        <TimerIcon size={18} aria-hidden="true" />
        <span>
          Approving {hold.name} in <span aria-hidden="true">{left} s</span>
          <span className="vh">10 seconds</span>
        </span>
        <button
          type="button"
          className="btn ghost sm undo"
          aria-label="Undo approval"
          style={holdStyle(hold.endsAt)}
          onClick={endHold}
        >
          Undo
        </button>
      </div>
    );
  }
  if (hold || !sent || sent.appId === openId) return null;

  const open = (
    <button
      type="button"
      className="btn ghost sm"
      onClick={() => {
        setSent(null);
        onOpen(sent.appId);
      }}
    >
      Open
    </button>
  );
  if (result === 'sending') {
    return (
      <div className="toast" role="status">
        <span className="spin" aria-hidden="true" />
        <span>Approving {sent.name}…</span>
      </div>
    );
  }
  if (result === 'done') {
    return (
      <div className="toast" role="status">
        <CheckCircleIcon size={18} weight="fill" aria-hidden="true" />
        <span>{sent.name} approved. Welcome credits added.</span>
        {open}
      </div>
    );
  }
  return (
    <div className="toast warn" role="alert">
      <WarningIcon size={18} aria-hidden="true" />
      <span>{sent.name} wasn&apos;t approved yet. Open it to see why.</span>
      {open}
      <button
        type="button"
        className="btn ghost sm"
        aria-label="Dismiss"
        onClick={() => setSent(null)}
      >
        <XIcon size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
