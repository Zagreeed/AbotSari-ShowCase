import {
  CheckCircleIcon,
  EyeSlashIcon,
  StarIcon,
  WarningIcon,
} from '@phosphor-icons/react';

import { PriceTag } from '@/components/kit';
import type { StoreState } from '@/components/Storefront';
import { formatCount } from '@/lib/format';

import { LOW_CREDITS, type Store } from './api';

export const isListed = (
  store: Pick<Store, 'listing_status' | 'application_status'>,
) =>
  store.listing_status === 'active' && store.application_status === 'approved';

const isNearFull = ({ capacity }: Pick<Store, 'capacity'>) =>
  Boolean(
    capacity &&
    capacity.maximum > 0 &&
    (capacity.held + capacity.reserved) * 10 >= capacity.maximum * 9,
  );

export const isLowOnCredits = (store: Store) =>
  isListed(store) && store.credits.available <= LOW_CREDITS;

/** What the storefront thumbnail paints: shutter when unlisted, crates when near full, a flat battery when low. */
export function storeState(store: Store): StoreState | undefined {
  if (!isListed(store)) return 'off';
  if (isNearFull(store)) return 'full';
  if (isLowOnCredits(store)) return 'low';
  return undefined;
}

export { isNearFull };

export function ListingTag({ store }: { store: Store }) {
  return isListed(store) ? (
    <PriceTag kind="ok" icon={CheckCircleIcon}>
      Listed
    </PriceTag>
  ) : (
    <PriceTag kind="neu" icon={EyeSlashIcon}>
      Not listed
    </PriceTag>
  );
}

/** Parcel space as held, reserved and free segments, with the counts in words beside it. */
export function CapBar({ capacity }: { capacity: Store['capacity'] }) {
  if (!capacity || capacity.maximum <= 0)
    return <span className="sub">Not set up yet</span>;
  const { maximum, held, reserved } = capacity;
  const pct = (n: number) => `${Math.min(100, (n / maximum) * 100)}%`;
  return (
    <span className="meter">
      <span className="capbar" aria-hidden="true">
        <i className="held" style={{ width: pct(held) }} />
        <i className="resv" style={{ width: pct(reserved) }} />
      </span>
      <small>
        {held} held, {reserved} reserved, of {maximum}
      </small>
    </span>
  );
}

export function CreditsCell({ store }: { store: Store }) {
  return isLowOnCredits(store) ? (
    <PriceTag kind="wait" icon={WarningIcon}>
      {store.credits.available} left
    </PriceTag>
  ) : (
    <b>{formatCount(store.credits.available)}</b>
  );
}

export function Rating({ store }: { store: Pick<Store, 'ratings_avg'> }) {
  return store.ratings_avg === null ? (
    <span className="sub">No ratings</span>
  ) : (
    <span className="rate">
      <StarIcon size={14} weight="fill" aria-hidden="true" />
      <span className="vh">Rating </span>
      {store.ratings_avg.toFixed(1)}
    </span>
  );
}
