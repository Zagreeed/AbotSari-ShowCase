import { create } from 'zustand';
import type { Coordinate } from '@/features/discovery/types';

export type PinRequest = {
  /** Where the full-screen map opens: the current pin, or the owner's area before one is set. */
  start: Coordinate;
  placed: boolean;
  /** "Use my current location" asked for this: find the phone's location as the map opens. */
  locate?: boolean;
  /** The confirmed pin and its nearest place name, back to the screen that asked. */
  onConfirm: (coordinate: Coordinate, place: string | null) => void;
};

type PinPickerState = {
  request: PinRequest | null;
  open: (request: PinRequest) => void;
  close: () => void;
};

/**
 * One pin request at a time, like the decision store. Not persisted: the callback belongs to the
 * screen that opened the picker, which stays mounted underneath it.
 */
export const usePinPickerStore = create<PinPickerState>((set) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null }),
}));
