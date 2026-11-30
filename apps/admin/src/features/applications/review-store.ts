import { create } from 'zustand';

/** A decision as the admin made it, kept so "Send again" re-sends exactly the same thing. */
export type Decision =
  | { kind: 'approve'; documentIds: number[] }
  | { kind: 'reject'; reason: string }
  | { kind: 'changes'; reason: string; documentIds: number[] };

export type DecisionKind = Decision['kind'];

/** What the decision bar says about the last decision sent from this tab. */
export type Outcome =
  | { type: 'sending'; kind: DecisionKind }
  | { type: 'done'; kind: DecisionKind }
  | { type: 'conflict' }
  | { type: 'notApprovable' }
  | { type: 'stale' }
  | { type: 'error'; message: string }
  | { type: 'unknown'; decision: Decision; checked: boolean };

type Hold = {
  appId: number;
  name: string;
  documentIds: number[];
  endsAt: number;
};

type ReviewState = {
  /** Document ids the admin ticked "Looks right". A re-uploaded document has a new id, so it comes back unticked. */
  ticks: Record<number, true>;
  /** Unsent reasons, by `${appId}:reject` or `${appId}:changes`; they survive a trip to sign in (P2). */
  drafts: Record<string, string>;
  /** One Idempotency-Key per decision, kept until it succeeds (P8). */
  keys: Record<string, string>;
  outcomes: Record<number, Outcome>;
  /** The approval waiting out its 10 seconds before it is sent. */
  hold: Hold | null;
  /** The approval the hold last sent, so the admin hears how it went from any application. */
  sent: { appId: number; name: string } | null;
  /** A store whose held approval was cancelled by leaving the page. */
  cancelled: string | null;
  tick: (docId: number, on: boolean) => void;
  setDraft: (key: string, text: string) => void;
  keyFor: (appId: number, kind: DecisionKind | 'list') => string;
  dropKey: (appId: number, kind: DecisionKind | 'list') => void;
  setOutcome: (appId: number, outcome: Outcome | undefined) => void;
  decided: (appId: number, kind: DecisionKind) => void;
  startHold: (hold: Omit<Hold, 'endsAt'>, ms: number) => void;
  endHold: () => void;
  setSent: (sent: ReviewState['sent']) => void;
  setCancelled: (name: string | null) => void;
};

/** Local review state only: nothing here is persisted, and nothing here came from the API. */
export const useReview = create<ReviewState>()((set, get) => ({
  ticks: {},
  drafts: {},
  keys: {},
  outcomes: {},
  hold: null,
  sent: null,
  cancelled: null,
  tick: (docId, on) =>
    set(({ ticks }) => {
      const next = { ...ticks };
      if (on) next[docId] = true;
      else delete next[docId];
      return { ticks: next };
    }),
  setDraft: (key, text) =>
    set(({ drafts }) => ({ drafts: { ...drafts, [key]: text } })),
  keyFor: (appId, kind) => {
    const name = `${appId}:${kind}`;
    const existing = get().keys[name];
    if (existing) return existing;
    const key = crypto.randomUUID();
    set(({ keys }) => ({ keys: { ...keys, [name]: key } }));
    return key;
  },
  dropKey: (appId, kind) =>
    set(({ keys }) => {
      const next = { ...keys };
      delete next[`${appId}:${kind}`];
      return { keys: next };
    }),
  setOutcome: (appId, outcome) =>
    set(({ outcomes }) => {
      const next = { ...outcomes };
      if (outcome) next[appId] = outcome;
      else delete next[appId];
      return { outcomes: next };
    }),
  decided: (appId, kind) =>
    set(({ outcomes, drafts, keys }) => {
      const nextDrafts = { ...drafts };
      delete nextDrafts[`${appId}:reject`];
      delete nextDrafts[`${appId}:changes`];
      const nextKeys = { ...keys };
      delete nextKeys[`${appId}:${kind}`];
      return {
        outcomes: { ...outcomes, [appId]: { type: 'done', kind } },
        drafts: nextDrafts,
        keys: nextKeys,
      };
    }),
  startHold: (hold, ms) => set({ hold: { ...hold, endsAt: Date.now() + ms } }),
  endHold: () => set({ hold: null }),
  setSent: (sent) => set({ sent }),
  setCancelled: (name) => set({ cancelled: name }),
}));
