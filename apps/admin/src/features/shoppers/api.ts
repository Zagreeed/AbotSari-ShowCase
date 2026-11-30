import {
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';

import type { components } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { send } from '@/lib/send';

export type Account = components['schemas']['AdminAccountResource'];
type Schemas = components['schemas'];

export type ShopperFilter =
  'all' | 'active' | 'not_verified' | 'deactivated' | 'cod_overdue';
export type ShopperSort = 'newest' | 'oldest' | 'name' | '-name';
export type ListArgs = {
  filter: ShopperFilter;
  q?: string;
  sort: ShopperSort;
  page: number;
};

export const PER_PAGE = 20;

const listParams = ({ filter, q, sort }: ListArgs) => ({
  role: 'shopper' as const,
  filter: filter === 'all' ? undefined : filter,
  search: q,
  sort,
});

export const shoppersQuery = (args: ListArgs) =>
  queryOptions({
    queryKey: ['shoppers', 'list', args],
    queryFn: () =>
      call(
        api().GET('/admin/accounts', {
          params: {
            query: { ...listParams(args), page: args.page, per_page: PER_PAGE },
          },
        }),
      ).then((body) => ({
        // The generated item type intersects with Record<string, never>; read it as the plain resource.
        items: body.data as Account[],
        page: body.meta.current_page,
        lastPage: body.meta.last_page,
        total: body.meta.total,
      })),
    placeholderData: keepPreviousData,
  });

export const shopperCountsQuery = queryOptions({
  queryKey: ['shoppers', 'counts'],
  queryFn: () =>
    call(
      api().GET('/admin/accounts/counts', {
        params: { query: { role: 'shopper' } },
      }),
    ).then((body) => body.data),
});

export const accountQuery = (id: number) =>
  queryOptions({
    queryKey: ['shoppers', 'detail', id],
    queryFn: () =>
      call(
        api().GET('/admin/accounts/{account}', {
          params: { path: { account: id } },
        }),
      ).then((body) => body.data as Account),
  });

export const shopperBookingsQuery = (userId: number) =>
  queryOptions({
    queryKey: ['shoppers', 'bookings', userId],
    queryFn: () =>
      call(
        api().GET('/admin/bookings', {
          params: { query: { user_id: userId, per_page: 5 } },
        }),
      ).then((body) => body.data as Schemas['AdminBookingResource'][]),
  });

export const exportShoppers = (args: ListArgs, ids?: number[]) =>
  call<Blob>(
    api().GET('/admin/accounts/export', {
      params: { query: { ...listParams(args), ids: ids?.join(',') } },
      parseAs: 'blob',
    }),
  );

/** The contract lists the Idempotency-Key header in the body schemas too; the header is what counts. */
const body = <T>(fields: Omit<T, 'Idempotency-Key'>) => fields as T;

function settle(queryClient: QueryClient, fresh: Account) {
  queryClient.setQueryData(accountQuery(fresh.id).queryKey, fresh);
  void queryClient.invalidateQueries({ queryKey: ['shoppers'] });
  void queryClient.invalidateQueries({ queryKey: ['overview'] });
}

const fetchFresh = (queryClient: QueryClient, id: number) =>
  queryClient.fetchQuery({ ...accountQuery(id), staleTime: 0 });

/** What a 409 from deactivate says still needs the account, one fixed string per blocker. */
export const blockReasons = (error: ApiError): string[] => {
  const reasons: unknown = error.fieldErrors.reasons;
  return Array.isArray(reasons)
    ? reasons.filter((r): r is string => typeof r === 'string')
    : [];
};

export async function setActive(
  queryClient: QueryClient,
  account: Pick<Account, 'id'>,
  active: boolean,
  reason: string,
) {
  const result = await send(
    `account:${account.id}:${active ? 'reactivate' : 'deactivate'}`,
    (key) =>
      call(
        api().POST(
          active
            ? '/admin/accounts/{account}/reactivate'
            : '/admin/accounts/{account}/deactivate',
          {
            params: {
              path: { account: account.id },
              header: { 'Idempotency-Key': key },
            },
            body: body<Schemas['AdminReasonRequest']>({ reason }),
          },
        ),
      ).then((res) => res.data as Account),
    async () => {
      const fresh = await fetchFresh(queryClient, account.id);
      return fresh.is_active === active ? fresh : undefined;
    },
  );
  if (result.ok) settle(queryClient, result.data);
  return result;
}

export async function editAccount(
  queryClient: QueryClient,
  account: Pick<Account, 'id'>,
  fields: {
    first_name: string;
    last_name: string;
    mobile_number: string;
    reason: string;
  },
) {
  const result = await send(`account:${account.id}:edit`, (key) =>
    call(
      api().PATCH('/admin/accounts/{account}', {
        params: {
          path: { account: account.id },
          header: { 'Idempotency-Key': key },
        },
        body: body<Schemas['EditAccountProfileRequest']>(fields),
      }),
    ).then((res) => res.data as Account),
  );
  if (result.ok) settle(queryClient, result.data);
  return result;
}
