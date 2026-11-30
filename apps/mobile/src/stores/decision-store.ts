import type { ComponentType } from 'react';
import type { IconProps } from 'phosphor-react-native';
import { create } from 'zustand';

export type Decision = {
  title: string;
  /** What happens if they go ahead — the consequence, not a restatement of the title. */
  message: string;
  /** The record the decision acts on, named so the person can check it is the right one. */
  record?: string;
  icon?: ComponentType<IconProps>;
  /**
   * Defaults to `danger`, which fills the confirm button red: most of these choices end a booking
   * or throw work away. `neutral` is for a choice that is easy to undo.
   */
  tone?: 'danger' | 'neutral';
  confirmLabel: string;
  /** Always a "keep" choice, so backing out is spelled out rather than implied. */
  cancelLabel: string;
  onConfirm: () => void;
};

type DecisionState = {
  decision: Decision | null;
  decide: (decision: Decision) => void;
  close: () => void;
};

/**
 * One decision at a time, app-wide, like the alert store. Not persisted: a decision belongs to the
 * screen that raised it, and its callback to the render that raised it.
 */
export const useDecisionStore = create<DecisionState>((set) => ({
  decision: null,
  decide: (decision) => set({ decision }),
  close: () => set({ decision: null }),
}));

/** Ask from anywhere, including outside a component. */
export const decide = (decision: Decision) =>
  useDecisionStore.getState().decide(decision);
