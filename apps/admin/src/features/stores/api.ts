import {
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';

import type { components, paths } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import { addDays, manilaToday } from '@/lib/format';
import { send } from '@/lib/send';

export type Store = components['schemas']['AdminStoreResource'];
export type LedgerEntry =
  components['schemas']['AdminCreditLedgerEntryResource'];
export type Booking = components['schemas']['AdminBookingResource'];
type Schemas = components['schemas'];
export type StoreAnalyticsData =
  paths['/admin/stores/{store}/analytics']['get']['responses'][200]['content']['application/json']['data'];

export type StoreFilter =
  'all' | 'listed' | 'not_listed' | 'low_credit' | 'near_full';
export type StoreSort =
  'name' | '-name' | 'newest' | 'oldest' | 'credits' | 'bookings';
export type ListArgs = {
  filter: StoreFilter;
  q?: string;
  city?: string;
  sort: StoreSort;
  page: number;
};

export const PER_PAGE = 15;
/** At or below this many free credits the owner is warned (StoreCreditBalanceService::LOW_AVAILABLE). */
export const LOW_CREDITS = 5;

const listQueryParams = ({ filter, q, city, sort }: ListArgs) => ({
  filter: filter === 'all' ? undefined : filter,
  search: q,
  city,
  sort,
});

export const storesQuery = (args: ListArgs) =>
  queryOptions({
    queryKey: ['stores', 'list', args],
    queryFn: () =>
      call(
        api().GET('/admin/stores', {
          params: {
            query: {
              ...listQueryParams(args),
              page: args.page,
              per_page: PER_PAGE,
            },
          },
        }),
      ).then((body) => ({
        // The generated item type intersects with Record<string, never>; read it as the plain resource.
        items: body.data as Store[],
        page: body.meta.current_page,
        lastPage: body.meta.last_page,
        total: body.meta.total,
      })),
    placeholderData: keepPreviousData,
  });

export const storeCountsQuery = queryOptions({
  queryKey: ['stores', 'counts'],
  queryFn: () =>
    call(api().GET('/admin/stores/counts')).then((body) => body.data),
});

export const storeCitiesQuery = queryOptions({
  queryKey: ['stores', 'cities'],
  queryFn: () =>
    call(api().GET('/admin/stores/cities')).then((body) => body.data),
  staleTime: 5 * 60_000,
});

export const storeQuery = (id: number) =>
  queryOptions({
    queryKey: ['stores', 'detail', id],
    queryFn: () =>
      call(
        api().GET('/admin/stores/{store}', { params: { path: { store: id } } }),
      ).then((body) => body.data as Store),
  });

/** The period switch on the store page, as Manila calendar dates ending today. */
export const PERIODS = { '7': 7, '30': 30, '90': 90, '365': 365 } as const;
export type Period = keyof typeof PERIODS;
export const periodRange = (period: Period, today = manilaToday()) => ({
  from: addDays(today, 1 - PERIODS[period]),
  to: today,
});

export const storeAnalyticsQuery = (
  id: number,
  period: Period | { from: string; to: string },
) => {
  const range = typeof period === 'string' ? periodRange(period) : period;
  return queryOptions({
    queryKey: ['stores', 'analytics', id, range.from, range.to],
    queryFn: () =>
      call(
        api().GET('/admin/stores/{store}/analytics', {
          params: { path: { store: id }, query: range },
        }),
      ).then((body) => body.data),
    placeholderData: keepPreviousData,
  });
};

export const storeRatingsQuery = (
  id: number,
  range: { from: string; to: string },
) =>
  queryOptions({
    queryKey: ['stores', 'ratings', id, range.from, range.to],
    queryFn: () =>
      call(
        api().GET('/admin/ratings', {
          params: { query: { store_id: id, ...range, per_page: 100 } },
        }),
      ).then((body) => body.data as Schemas['AdminRatingResource'][]),
  });

export const ledgerQuery = (id: number, page: number) =>
  queryOptions({
    queryKey: ['stores', 'ledger', id, page],
    queryFn: () =>
      call(
        api().GET('/admin/stores/{store}/credit-ledger', {
          params: { path: { store: id }, query: { page, per_page: 8 } },
        }),
      ).then((body) => ({
        items: body.data as LedgerEntry[],
        page: body.meta.current_page,
        lastPage: body.meta.last_page,
      })),
    placeholderData: keepPreviousData,
  });

export const storeBookingsQuery = (id: number) =>
  queryOptions({
    queryKey: ['stores', 'bookings', id],
    queryFn: () =>
      call(
        api().GET('/admin/bookings', {
          params: { query: { store_id: id, per_page: 5 } },
        }),
      ).then((body) => body.data as Booking[]),
  });

/** The list's rows (or only the picked `ids`) as an Excel file the browser saves. */
export const exportStores = (args: ListArgs, ids?: number[]) =>
  call<Blob>(
    api().GET('/admin/stores/export', {
      params: {
        query: { ...listQueryParams(args), ids: ids?.join(',') },
      },
      parseAs: 'blob',
    }),
  );

export const exportStoreAnalytics = (
  id: number,
  range: { from: string; to: string },
  sections: string[],
) =>
  call<Blob>(
    api().GET('/admin/stores/{store}/analytics/export', {
      params: {
        path: { store: id },
        query: { ...range, sections: sections.join(',') },
      },
      parseAs: 'blob',
    }),
  );

/** The contract lists the Idempotency-Key header in the body schemas too; the header is what counts. */
const body = <T>(fields: Omit<T, 'Idempotency-Key'>) => fields as T;

function settle(queryClient: QueryClient, fresh: Store) {
  queryClient.setQueryData(storeQuery(fresh.id).queryKey, (old) =>
    // Mutations answer without the history; keep the one already on screen until the refetch lands.
    ({ ...fresh, status_history: fresh.status_history ?? old?.status_history }),
  );
  void queryClient.invalidateQueries({ queryKey: ['stores'] });
  void queryClient.invalidateQueries({ queryKey: ['overview'] });
}

const fetchFresh = (queryClient: QueryClient, id: number) =>
  queryClient.fetchQuery({ ...storeQuery(id), staleTime: 0 });

/** Take off the map, or list again. A timeout is checked against the store's real listing first. */
export async function setListing(
  queryClient: QueryClient,
  store: Pick<Store, 'id'>,
  listed: boolean,
  reason: string,
) {
  const result = await send(
    `store:${store.id}:${listed ? 'list' : 'unlist'}`,
    (key) =>
      call(
        api().POST(
          listed
            ? '/admin/stores/{store}/reactivate'
            : '/admin/stores/{store}/deactivate',
          {
            params: {
              path: { store: store.id },
              header: { 'Idempotency-Key': key },
            },
            body: body<Schemas['AdminReasonRequest']>({ reason }),
          },
        ),
      ).then((res) => res.data as Store),
    async () => {
      const fresh = await fetchFresh(queryClient, store.id);
      return (fresh.listing_status === 'active') === listed ? fresh : undefined;
    },
  );
  if (result.ok) settle(queryClient, result.data);
  return result;
}

/**
 * Adds parcel credits. A lost answer can't be checked by the balance alone (other credits move
 * it too), so it stays unknown and "Send again" re-sends with the same key, which the server replays.
 */
export async function addCredits(
  queryClient: QueryClient,
  store: Pick<Store, 'id'>,
  fields: {
    credits: number;
    why: 'goodwill' | 'fix_mistake' | 'promotion';
    reason: string;
  },
) {
  const result = await send(`store:${store.id}:credits`, (key) =>
    call(
      api().POST('/admin/stores/{store}/credit-adjustments', {
        params: {
          path: { store: store.id },
          header: { 'Idempotency-Key': key },
        },
        body: body<Schemas['AdjustStoreCreditsRequest']>(fields),
      }),
    ).then((res) => res.data as Store),
  );
  if (result.ok) settle(queryClient, result.data);
  return result;
}

export async function editStore(
  queryClient: QueryClient,
  store: Pick<Store, 'id'>,
  fields: {
    name: string;
    address: string;
    barangay: string;
    city: string;
    reason: string;
  },
) {
  const result = await send(
    `store:${store.id}:edit`,
    (key) =>
      call(
        api().PATCH('/admin/stores/{store}', {
          params: {
            path: { store: store.id },
            header: { 'Idempotency-Key': key },
          },
          body: body<Schemas['EditStoreProfileRequest']>(fields),
        }),
      ).then((res) => res.data as Store),
    async () => {
      const fresh = await fetchFresh(queryClient, store.id);
      const same =
        fresh.name === fields.name &&
        fresh.address === fields.address &&
        fresh.barangay === fields.barangay &&
        fresh.city === fields.city;
      return same ? fresh : undefined;
    },
  );
  if (result.ok) settle(queryClient, result.data);
  return result;
}
