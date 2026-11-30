import type { Coordinate, NearbyStore } from './types';
export type DiscoveryMapProps = {
  center: Coordinate;
  cameraRevision: number;
  stores: NearbyStore[];
  selectedId: string | null;
  location: Coordinate | null;
  padding: { top: number; bottom: number; left: number; right: number };
  onSelect: (id: string) => void;
  onSettle: (center: Coordinate) => void;
  /** Fired while a person drags or pinches the map, before it settles. */
  onMoving?: () => void;
  /** `owner` repaints the ground and road casing in the Store Owner's warm palette. */
  tone?: 'owner';
  /**
   * A backdrop, not a tool: no loading or error copy, and any failure leaves the plain ground.
   * The caller also blocks touches, so the page still scrolls over it.
   */
  decorative?: boolean;
};
