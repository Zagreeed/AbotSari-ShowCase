import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getApiClient } from '@/lib/api-client';
import { result } from '@/features/booking/booking-api';
import { manilaToday } from '@/features/booking/draft';
import { weekRange } from './owner-home';

// Home is a glance, not a queue: every figure re-reads every 30s, and only while the screen is
// focused, the app is in front and the device is online (`live`).
const POLL = 30_000;
const client = () => getApiClient();

function useOwnerQuery<T>(key: unknown[], fn: () => Promise<T>, live: boolean) {
  return useQuery({
    queryKey: ['store-owner', ...key],
    queryFn: fn,
    refetchInterval: live ? POLL : false,
  });
}

/** Payments with a proof waiting for the owner. Only the total is read, so one row is enough. */
export function usePaymentsToVerify(live: boolean) {
  return useOwnerQuery(
    ['payment-references', { status: 'submitted', per_page: 1 }],
    () =>
      result(
        client().GET('/store-owner/payment-references', {
          params: { query: { status: 'submitted', per_page: 1 } },
        }),
      ).then((r) => r.meta.total),
    live,
  );
}

export function useOwnerHome(live: boolean) {
  const week = weekRange(manilaToday());
  return {
    summary: useOwnerQuery(
      ['dashboard'],
      () =>
        result(client().GET('/store-owner/dashboard/summary')).then(
          (r) => r.data,
        ),
      live,
    ),
    availability: useOwnerQuery(
      ['availability'],
      () =>
        result(client().GET('/store-owner/store/availability')).then(
          (r) => r.data,
        ),
      live,
    ),
    settings: useOwnerQuery(
      ['settings'],
      () =>
        result(client().GET('/store-owner/store/settings')).then((r) => r.data),
      live,
    ),
    paymentsToVerify: usePaymentsToVerify(live),
    // Oldest first, so the earliest response deadline is the first live one.
    onDemand: useOwnerQuery(
      ['bookings', { status: 'pending', booking_type: 'on_demand' }],
      () =>
        result(
          client().GET('/store-owner/bookings', {
            params: {
              query: {
                status: 'pending',
                booking_type: 'on_demand',
                sort: 'oldest',
                per_page: 100,
              },
            },
          }),
        ).then((r) => r.data),
      live,
    ),
    // ponytail: first 100 active bookings; past that the rows read "View all", which needs the Parcels screen.
    active: useOwnerQuery(
      ['bookings', { status: 'active' }],
      () =>
        result(
          client().GET('/store-owner/bookings', {
            params: { query: { status: 'active', per_page: 100 } },
          }),
        ).then((r) => r.data),
      live,
    ),
    earnings: useOwnerQuery(
      ['earnings', week],
      () =>
        result(
          client().GET('/store-owner/earnings', { params: { query: week } }),
        ).then((r) => r.data),
      live,
    ),
  };
}

/**
 * One tab of the Bookings page: the owner's bookings in one status, the deadline that runs out
 * first leading. Pages of 15; `meta.total` is the tab's count, so the badge always agrees with the
 * rows the server would page through. A pending Walk-In is not a request: only scanning the
 * shopper's QR at the counter decides it, so Requests leaves it out.
 */
export function useOwnerBookingList(
  status: 'pending' | 'payment_required',
  live: boolean,
) {
  return useInfiniteQuery({
    queryKey: ['store-owner', 'bookings', { status, sort: 'deadline' }],
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/store-owner/bookings', {
          params: {
            query: {
              status,
              sort: 'deadline',
              page: pageParam,
              ...(status === 'pending' && {
                exclude_booking_type: 'walk_in' as const,
              }),
            },
          },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.current_page < last.meta.last_page
        ? last.meta.current_page + 1
        : undefined,
    refetchInterval: live ? POLL : false,
  });
}
