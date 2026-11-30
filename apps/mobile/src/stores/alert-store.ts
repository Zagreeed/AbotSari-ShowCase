import { create } from 'zustand';

/** What the person can do about the problem, without first dismissing the notice. */
export type AlertAction = { label: string; onPress: () => void };

export type AlertOptions = {
  /**
   * Waits for the person instead of leaving on a timer. Use it when the notice names something
   * they still have to answer; a notice that only confirms what they already did does not.
   */
  sticky?: boolean;
  action?: AlertAction;
};

type AlertState = {
  /** The problem the person has to fix. Empty means nothing is showing. */
  message: string;
  /** Bumped on every call, so raising the same message twice restarts the notice. */
  raisedAt: number;
  sticky: boolean;
  action?: AlertAction;
  warn: (message: string, options?: AlertOptions) => void;
  dismiss: () => void;
};

/**
 * One notice at a time, app-wide. It is deliberately not persisted: a validation problem is
 * answered on the screen that raised it and must never outlive the form it belongs to. The
 * action is a callback for the same reason — it belongs to the render that raised it.
 */
export const useAlertStore = create<AlertState>((set) => ({
  message: '',
  raisedAt: 0,
  sticky: false,
  action: undefined,
  warn: (message, options) =>
    set({
      message,
      raisedAt: Date.now(),
      sticky: options?.sticky ?? false,
      action: options?.action,
    }),
  dismiss: () => set({ message: '', sticky: false, action: undefined }),
}));

/** Raise the notice from anywhere, including outside a component. */
export const warn = (message: string, options?: AlertOptions) =>
  useAlertStore.getState().warn(message, options);
