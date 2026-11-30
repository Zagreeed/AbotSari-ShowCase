import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { getApiClient, type components } from '@/lib/api-client';
import {
  asApiError,
  BookingApiError,
  result,
} from '@/features/booking/booking-api';
import { filePart } from '@/features/booking/booking-native';
import { newKey, type UploadFile } from './application-api';

/**
 * My store's reads and writes. Every key sits under ['store-owner'], so a write here, or anywhere
 * else in the owner app, invalidates them together. Writes are never retried: an unknown result is
 * settled by re-reading the record before the owner may try again.
 */
const client = () => getApiClient();

export type OwnerStore = components['schemas']['StoreOwnerStoreResource'];
export type OwnerRating = components['schemas']['RatingResource'];
export type CreditPurchase = components['schemas']['CreditPurchaseResource'];
export type CreditLedgerEntry =
  components['schemas']['CreditLedgerEntryResource'];
export type CreditPlan = components['schemas']['CreditPlanResource'];

export const STORE_KEY = ['store-owner', 'store'];
const fetchStore = () =>
  result(client().GET('/store-owner/store')).then((r) => r.data);

export const useOwnerStore = () =>
  useQuery({ queryKey: STORE_KEY, queryFn: fetchStore });

/** The same key Home reads, so the two pages share one answer. */
export const useOwnerAvailability = () =>
  useQuery({
    queryKey: ['store-owner', 'availability'],
    queryFn: () =>
      result(client().GET('/store-owner/store/availability')).then(
        (r) => r.data,
      ),
  });

/** The newest review and the visible-ratings aggregate. */
export const useLatestRating = () =>
  useQuery({
    queryKey: ['store-owner', 'ratings', { per_page: 1 }],
    queryFn: () =>
      result(
        client().GET('/store-owner/ratings', {
          params: { query: { per_page: 1, sort: 'newest' } },
        }),
      ).then((r) => ({ latest: r.data[0], aggregate: r.meta.aggregate })),
  });

const nextPage = (last: {
  meta: { current_page: number; last_page: number };
}) =>
  last.meta.current_page < last.meta.last_page
    ? last.meta.current_page + 1
    : undefined;

export const useOwnerRatings = () =>
  useInfiniteQuery({
    queryKey: ['store-owner', 'ratings', 'all'],
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/store-owner/ratings', {
          params: { query: { per_page: 15, sort: 'newest', page: pageParam } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });

/** A top-up whose checkout is open: PayMongo has not reported a payment for it yet. */
export const WAITING = 'pending';

export const useCreditPurchases = () =>
  useInfiniteQuery({
    queryKey: ['store-owner', 'credit-purchases'],
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/store-owner/credit-purchases', {
          params: { query: { per_page: 15, page: pageParam } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });

export const useCreditLedger = () =>
  useInfiniteQuery({
    queryKey: ['store-owner', 'credit-ledger'],
    queryFn: ({ pageParam }) =>
      result(
        client().GET('/store-owner/credit-ledger', {
          params: { query: { per_page: 15, page: pageParam } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });

export const useCreditPlans = () =>
  useQuery({
    queryKey: ['store-owner', 'credit-plans'],
    queryFn: () => result(client().GET('/credit-plans')).then((r) => r.data),
  });

export const useEarnings = (range: { from: string; to: string }) =>
  useQuery({
    queryKey: ['store-owner', 'earnings', range],
    queryFn: () =>
      result(
        client().GET('/store-owner/earnings', { params: { query: range } }),
      ).then((r) => r.data),
  });

/** Name and description. Address and map pin stay as approved: the server refuses them here. */
export function useUpdateStore() {
  const queries = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async (body: { name: string; description: string | null }) => {
      try {
        return (await result(client().PATCH('/store-owner/store', { body })))
          .data;
      } catch (caught) {
        const error = asApiError(caught);
        if (!error.uncertain) throw error;
        // Unknown result: the saved store says whether it landed.
        const fresh = await fetchStore().catch(() => undefined);
        if (
          fresh &&
          fresh.name === body.name &&
          (fresh.description ?? null) === body.description
        )
          return fresh;
        throw error;
      }
    },
    onSuccess: (store) => {
      queries.setQueryData(STORE_KEY, store);
      void queries.invalidateQueries({ queryKey: ['store-owner'] });
    },
  });
}

/**
 * The storefront photo. The Idempotency-Key belongs to the photo the owner picked, so a resend of
 * that same photo after an unknown result can only ever land once.
 */
export function useUploadStorePhoto() {
  const queries = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ file, key }: { file: UploadFile; key: string }) =>
      result(
        client().POST('/store-owner/store/photo', {
          params: { header: { 'Idempotency-Key': key } },
          body: {} as components['schemas']['UpdateStorePhotoRequest'],
          bodySerializer: () => {
            const form = new FormData();
            form.append('photo', filePart(file), file.name);
            return form;
          },
        }),
      ).then((r) => r.data),
    onSuccess: (store) => {
      queries.setQueryData(STORE_KEY, store);
      void queries.invalidateQueries({ queryKey: ['store-owner'] });
    },
    // An unknown result re-reads the store, whose has_photo is the only answer the page trusts.
    onError: () => void queries.invalidateQueries({ queryKey: STORE_KEY }),
  });
}

export const ACCESS_KEY = ['store-owner', 'access-status'];

/** Ready, set-aside and balance counts, the low line, and whether checkout is open (and a test). */
export const useAccessStatus = () =>
  useQuery({
    queryKey: ACCESS_KEY,
    queryFn: () =>
      result(client().GET('/store-owner/access-status')).then((r) => r.data),
  });

const purchaseKey = (id: number) => ['store-owner', 'credit-purchases', id];
const fetchPurchase = (id: number) =>
  result(
    client().GET('/store-owner/credit-purchases/{purchase}', {
      params: { path: { purchase: id } },
    }),
  ).then((r) => r.data);

/**
 * One top-up, checked with PayMongo by the server on every read. Coming back from the browser
 * proves nothing; only this read says a top-up was paid.
 */
export const useCreditPurchase = (id: number) =>
  useQuery({
    queryKey: purchaseKey(id),
    queryFn: () => fetchPurchase(id),
    enabled: id > 0,
    // Read once each time the page opens and on reconnect; otherwise only when the owner asks.
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

/**
 * Not settled either way: no answer reached the app, or the server is still processing the first
 * send under this key (409 IDEMPOTENCY_IN_PROGRESS). A 503 that names a code was a refusal.
 */
export const unknownResult = (error: BookingApiError) =>
  (error.uncertain && !error.code) || error.code === 'IDEMPOTENCY_IN_PROGRESS';

/**
 * The key for a top-up whose start has not been answered, per owner and plan. It is set before the
 * request leaves and cleared only by a definitive answer, so a remount or a press after an unknown
 * result replays the same key and the server returns the same top-up instead of opening another.
 *
 * ponytail: in memory, so an app restart forgets it; the server's one-open-top-up rule (409
 * CREDIT_PURCHASE_OPEN) still stops a second checkout.
 */
const startKeys = new Map<string, string>();
export const pendingStart = (owner: string, plan: number) =>
  startKeys.has(`${owner}:${plan}`);

/** Settles every credit read after a top-up changes: the counts, the lists and the ledger. */
function refreshCredits(queries: ReturnType<typeof useQueryClient>) {
  void queries.invalidateQueries({ queryKey: ACCESS_KEY });
  // The list only: the top-up's own entry was just written from the answer, and re-reading it
  // would ask PayMongo again for nothing.
  void queries.invalidateQueries({
    queryKey: ['store-owner', 'credit-purchases'],
    exact: true,
  });
  void queries.invalidateQueries({
    queryKey: ['store-owner', 'credit-ledger'],
  });
  void queries.invalidateQueries({ queryKey: ['store-owner', 'availability'] });
}

/**
 * Starts a top-up: one waiting purchase and the PayMongo checkout to pay it on. Never retried; an
 * unknown result is settled by reading the top-ups before the owner may press again.
 */
export function useStartTopUp(owner: string) {
  const queries = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async (plan: number) => {
      const slot = `${owner}:${plan}`;
      const key = startKeys.get(slot) ?? newKey('credit-purchase');
      startKeys.set(slot, key);
      try {
        const purchase = (
          await result(
            client().POST('/store-owner/credit-purchases', {
              params: { header: { 'Idempotency-Key': key } },
              // The key travels as the header; the generated body lists it only because the
              // Form Request validates it there.
              body: {
                credit_plan_id: plan,
              } as components['schemas']['StoreCreditPurchaseRequest'],
            }),
          )
        ).data;
        startKeys.delete(slot);
        return purchase;
      } catch (caught) {
        const error = asApiError(caught);
        if (!unknownResult(error)) startKeys.delete(slot);
        throw error;
      }
    },
    onSuccess: (purchase) =>
      queries.setQueryData(purchaseKey(purchase.id), purchase),
    onSettled: () => refreshCredits(queries),
  });
}

/**
 * Closes a waiting top-up's checkout. The server checks the payment first, so a paid top-up comes
 * back confirmed. Never resent: an unknown result re-reads the top-up instead.
 */
export function useCancelTopUp(id: number) {
  const queries = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async () => {
      try {
        return (
          await result(
            client().POST('/store-owner/credit-purchases/{purchase}/cancel', {
              params: { path: { purchase: id } },
            }),
          )
        ).data;
      } catch (caught) {
        const error = asApiError(caught);
        if (unknownResult(error))
          void queries.invalidateQueries({ queryKey: purchaseKey(id) });
        throw error;
      }
    },
    onSuccess: (purchase) => queries.setQueryData(purchaseKey(id), purchase),
    onSettled: () => refreshCredits(queries),
  });
}
