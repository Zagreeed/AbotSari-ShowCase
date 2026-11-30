import { useEffect, useState } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getApiClient } from '@/lib/api-client';
import { result, type Store } from '@/features/booking/booking-api';
import { manilaToday } from '@/features/booking/draft';
import { clockTime, isoWeekday } from '@/features/store-owner/owner-home';
import type { StorePreview, Coordinate } from './types';
type Hours = NonNullable<Store['operating_hours']>[number];
// The whole app runs on Philippine time; the suffix only costs a second line.
const span = (hours: Hours) =>
  hours.is_closed || !hours.opens_at || !hours.closes_at
    ? 'Closed'
    : `${clockTime(hours.opens_at)} – ${clockTime(hours.closes_at)}`;

export function storePreview(store: Store): StorePreview {
  // Not `new Date(toLocaleString(...))`: Hermes cannot parse that string back, so on a device the
  // weekday came out NaN and no day ever matched.
  const day = isoWeekday(manilaToday());
  const hours = store.operating_hours?.find((h) => h.weekday === day);
  return {
    id: String(store.id),
    name: store.name,
    shortName: store.name,
    coordinate: [store.longitude, store.latitude],
    availability: store.is_bookable ? 'Available' : 'Unavailable',
    address: [store.address, store.barangay, store.city]
      .filter(Boolean)
      .join(', '),
    description: store.description?.trim() || undefined,
    rating: store.ratings.average,
    reviews: store.ratings.count,
    // Medium is never below small, so the small fee is the store's lowest per-parcel price.
    fee: Number(store.small_parcel_fee ?? 0),
    mediumFee:
      store.medium_parcel_fee == null
        ? undefined
        : Number(store.medium_parcel_fee),
    hours: hours
      ? hours.is_closed
        ? 'Closed today'
        : span(hours)
      : 'Hours not provided',
    operatingHours: store.operating_hours ?? [],
    area: [store.barangay, store.city].filter(Boolean).join(', '),
    bookingTypes: store.booking_types ?? [],
    hasPhoto: store.has_photo,
    deferredCod: Number(store.cod_options?.max_deferred_cod_amount ?? 0),
    paymentMethods: store.payment_methods ?? [],
    cod: store.cod_options,
    reasons: store.unavailable_reasons,
  };
}
export function useLiveStores(
  area: Coordinate,
  search: string,
  enabled = true,
) {
  const [debounced, setDebounced] = useState(search);
  useEffect(() => {
    const timer = setTimeout(
      () => setDebounced(search.trim().slice(0, 100)),
      300,
    );
    return () => clearTimeout(timer);
  }, [search]);
  return useInfiniteQuery({
    enabled,
    queryKey: ['stores', area, debounced],
    // The previous area's pins stay until the new ones land, so markers never unmount mid-pan.
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      result(
        getApiClient().GET('/stores', {
          signal,
          params: {
            query: {
              lat: area[1],
              lng: area[0],
              radius_km: 5,
              search: debounced || undefined,
              per_page: 30,
              page: pageParam,
            },
          },
        }),
      ),
    getNextPageParam: (page) =>
      page.meta.current_page < page.meta.last_page
        ? page.meta.current_page + 1
        : undefined,
  });
}
