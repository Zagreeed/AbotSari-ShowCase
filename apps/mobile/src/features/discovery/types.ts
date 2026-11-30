import type { Store } from '@/features/booking/booking-api';
import type { HoursDay } from '@/components/ui/storefront';

/** Map presentation models adapted from the public discovery API. */
export type Coordinate = [longitude: number, latitude: number];
/** Availability is binary at the source: `is_bookable` true or false. */
export type Availability = 'Available' | 'Unavailable';
export type StorePreview = {
  id: string;
  name: string;
  shortName: string;
  coordinate: Coordinate;
  availability: Availability;
  address: string;
  /** The owner's own words about the store; absent when they left it blank. */
  description?: string;
  rating: number | null;
  reviews: number;
  fee: number;
  /** Absent only when the listing omitted store settings. */
  mediumFee?: number;
  /** Today's hours, ready to show. */
  hours: string;
  /** The owner's saved week (ISO weekday 1–7); `HoursList` draws it, today on its own row. */
  operatingHours: HoursDay[];
  /** "Brgy. Lahug, Cebu City": the store's area, under its name on the sign. */
  area: string;
  /** The booking types this store's payment setup serves (`booking_types`). */
  bookingTypes: string[];
  /** An approved storefront photo is available from `GET /stores/{store}/photo`. */
  hasPhoto: boolean;
  deferredCod: number;
  paymentMethods?: string[];
  /** The server's derived COD facilities; rates are percentage strings such as "2.00". */
  cod?: NonNullable<Store['cod_options']>;
  reasons?: string[];
};
export type NearbyStore = StorePreview & { distanceKm: number };
export type DiscoveryState =
  | { mode: 'nearby'; selectedId: null }
  | { mode: 'selected' | 'expanded'; selectedId: string };
export type AddressResult = {
  id: string;
  label: string;
  coordinate: Coordinate;
};
