import {
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';

import type { components } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';

import { useReview, type Decision } from './review-store';

export type Application =
  components['schemas']['AdminStoreApplicationResource'];
export type Doc = components['schemas']['AdminStoreDocumentResource'];
export type Hour = components['schemas']['AdminStoreHourResource'];
export type Tab = 'waiting' | 'changes' | 'decided';

/**
 * Waiting holds first-round applications. Changes holds every application sent back at least
 * once: resubmitted ones (reviewable, listed first by the server) and ones still with the owner.
 */
const TAB_QUERY = {
  waiting: { status: 'pending_review', round: 'first', sort: 'oldest' },
  changes: {
    status: 'pending_review,changes_requested',
    round: 'sent_back',
    sort: 'oldest',
  },
  decided: { status: 'approved,rejected', sort: 'reviewed' },
} as const;

const PER_PAGE = 25;

/** One page of a queue tab. Polled, so a new submission shows up without a reload. */
export const listQuery = (tab: Tab, city: string | undefined, page: number) =>
  queryOptions({
    queryKey: ['applications', 'list', tab, city ?? null, page],
    queryFn: () =>
      call(
        api().GET('/admin/store-applications', {
          params: {
            query: { ...TAB_QUERY[tab], city, page, per_page: PER_PAGE },
          },
        }),
      ).then((body) => ({
        // The generated item type intersects with Record<string, never>; read it as the plain resource.
        items: body.data as Application[],
        page: body.meta.current_page,
        lastPage: body.meta.last_page,
        total: body.meta.total,
      })),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

/** A tab's total and its first row (the oldest waiting one, for the tarp), from a one-row page. */
export const tabCountQuery = (tab: Tab, city: string | undefined) =>
  queryOptions({
    queryKey: ['applications', 'count', tab, city ?? null],
    queryFn: () =>
      call(
        api().GET('/admin/store-applications', {
          params: { query: { ...TAB_QUERY[tab], city, per_page: 1 } },
        }),
      ).then((body) => ({
        total: body.meta.total,
        first: (body.data as Application[])[0],
      })),
    refetchInterval: 60_000,
  });

export const applicationQuery = (id: number) =>
  queryOptions({
    queryKey: ['applications', 'detail', id],
    queryFn: () =>
      call(
        api().GET('/admin/store-applications/{application}', {
          params: { path: { application: id } },
        }),
      ).then((body) => body.data as Application),
  });

export const citiesQuery = queryOptions({
  queryKey: ['applications', 'cities'],
  queryFn: () =>
    call(api().GET('/admin/store-applications/cities')).then(
      (body) => body.data,
    ),
  staleTime: 5 * 60_000,
});

/**
 * The document image as a blob: the stream needs the bearer token, so no plain <img src>
 * (KNOWN-PROBLEMS P7). Never kept once nothing shows it.
 */
export const documentQuery = (appId: number, docId: number, size?: 'thumb') =>
  queryOptions({
    queryKey: ['applications', 'document', appId, docId, size ?? 'full'],
    queryFn: () =>
      call<Blob>(
        api().GET(
          '/admin/store-applications/{application}/documents/{document}',
          {
            params: {
              path: { application: appId, document: docId },
              query: size ? { size } : undefined,
            },
            parseAs: 'blob',
          },
        ),
      ),
    gcTime: 0,
    staleTime: Infinity,
  });

/** The rows the tab and area show, as an Excel file the browser saves. */
export async function exportSheet(tab: Tab, city: string | undefined) {
  return call<Blob>(
    api().GET('/admin/store-applications/export', {
      params: { query: { ...TAB_QUERY[tab], city } },
      parseAs: 'blob',
    }),
  );
}

/** The contract lists the Idempotency-Key header in the body schemas too; the header is what counts. */
const body = <T>(fields: Omit<T, 'Idempotency-Key'>) => fields as T;

type Schemas = components['schemas'];

function post(id: number, decision: Decision, key: string) {
  const path = { application: id };
  const header = { 'Idempotency-Key': key };
  switch (decision.kind) {
    case 'approve':
      return api().POST('/admin/store-applications/{application}/approve', {
        params: { path, header },
        body: body<Schemas['ApproveStoreApplicationRequest']>({
          document_ids: decision.documentIds,
        }),
      });
    case 'reject':
      return api().POST('/admin/store-applications/{application}/reject', {
        params: { path, header },
        body: body<Schemas['AdminReasonRequest']>({ reason: decision.reason }),
      });
    case 'changes':
      return api().POST(
        '/admin/store-applications/{application}/request-changes',
        {
          params: { path, header },
          body: body<Schemas['RequestStoreApplicationChangesRequest']>({
            reason: decision.reason,
            document_ids: decision.documentIds,
          }),
        },
      );
  }
}

const TARGET = {
  approve: 'approved',
  reject: 'rejected',
  changes: 'changes_requested',
} as const;

function settle(queryClient: QueryClient, fresh: Application) {
  queryClient.setQueryData(applicationQuery(fresh.id).queryKey, fresh);
  void queryClient.invalidateQueries({ queryKey: ['applications', 'list'] });
  void queryClient.invalidateQueries({ queryKey: ['applications', 'count'] });
  void queryClient.invalidateQueries({ queryKey: ['overview'] });
}

/**
 * Sends one decision with the key kept for it (KNOWN-PROBLEMS P8: one key per decision, reused on a
 * re-send, never retried by itself). Returns the error when the dialog should show it (field
 * errors); every other outcome lands on the decision bar through the review store.
 */
export async function sendDecision(
  queryClient: QueryClient,
  app: Pick<Application, 'id' | 'status'>,
  decision: Decision,
): Promise<ApiError | null> {
  const review = useReview.getState();
  const key = review.keyFor(app.id, decision.kind);
  review.setOutcome(app.id, { type: 'sending', kind: decision.kind });
  try {
    const fresh = (await call(post(app.id, decision, key))).data as Application;
    review.decided(app.id, decision.kind);
    settle(queryClient, fresh);
    return null;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const code = error.field('domain');
    const refetch = () =>
      queryClient.fetchQuery({ ...applicationQuery(app.id), staleTime: 0 });

    if (error.status === 401 || error.status === 403) {
      // The session ended; the client already sends the admin to sign in. The decision waits to be re-confirmed.
      review.setOutcome(app.id, undefined);
      return error;
    }
    if (
      code === 'STORE_APPLICATION_INVALID_TRANSITION' ||
      code === 'IDEMPOTENCY_CONFLICT'
    ) {
      review.dropKey(app.id, decision.kind);
      review.setOutcome(app.id, { type: 'conflict' });
      await refetch().catch(() => undefined);
      return null;
    }
    if (code === 'STORE_APPLICATION_NOT_APPROVABLE') {
      review.dropKey(app.id, decision.kind);
      review.setOutcome(app.id, { type: 'notApprovable' });
      await refetch().catch(() => undefined);
      return null;
    }
    if (code === 'STORE_DOCUMENT_OWNERSHIP_MISMATCH') {
      review.dropKey(app.id, decision.kind);
      review.setOutcome(app.id, { type: 'stale' });
      await refetch().catch(() => undefined);
      return null;
    }
    if (error.status === 422) {
      review.setOutcome(app.id, undefined);
      return error;
    }
    if (error.status === 410) {
      // The key's window closed: the next attempt is a new decision with a new key.
      review.dropKey(app.id, decision.kind);
      review.setOutcome(app.id, { type: 'error', message: error.message });
      return null;
    }
    // No answer, a server error, or the first send still running: check what happened before
    // offering to send again (KNOWN-PROBLEMS P8).
    const fresh = await refetch().catch(() => undefined);
    if (fresh && fresh.status === TARGET[decision.kind]) {
      review.decided(app.id, decision.kind);
      settle(queryClient, fresh);
    } else if (fresh && fresh.status !== app.status) {
      review.dropKey(app.id, decision.kind);
      review.setOutcome(app.id, { type: 'conflict' });
    } else {
      review.setOutcome(app.id, {
        type: 'unknown',
        decision,
        checked: Boolean(fresh),
      });
    }
    return null;
  }
}

/** Re-lists an approved store an administrator unlisted (approval itself lists the store). */
export async function listForShoppers(
  queryClient: QueryClient,
  app: Pick<Application, 'id'>,
) {
  const review = useReview.getState();
  const key = review.keyFor(app.id, 'list');
  await call(
    api().POST('/admin/stores/{store}/reactivate', {
      params: { path: { store: app.id }, header: { 'Idempotency-Key': key } },
      body: body<Schemas['AdminReasonRequest']>({
        reason: 'Listed again from the approved application.',
      }),
    }),
  );
  review.dropKey(app.id, 'list');
  await queryClient.fetchQuery({ ...applicationQuery(app.id), staleTime: 0 });
  void queryClient.invalidateQueries({ queryKey: ['overview'] });
}
