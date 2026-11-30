import {
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';

import type { components } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import { manilaToday } from '@/lib/format';
import { send } from '@/lib/send';

type Schemas = components['schemas'];
export type Plan = Schemas['CreditPlanResource'];
export type Policy = Schemas['AdminPricingPolicyResource'];
export type Preview = Schemas['PricingPolicyPreviewResource'];

/** The policy fields the admin edits, as the API takes them (numbers; the API answers with strings). */
export type Candidate = Schemas['PreviewPricingPolicyRequest'];

export const PER_PAGE = 15;

export const plansQuery = queryOptions({
  queryKey: ['plans', 'list'],
  queryFn: () =>
    call(
      api().GET('/admin/plans', { params: { query: { per_page: 100 } } }),
    ).then((b) => b.data as Plan[]),
});

/** 1 January of this Manila year to today: the rack's "sold since 1 Jan" (always under 366 days). */
export const salesRange = () => {
  const to = manilaToday();
  return { from: `${to.slice(0, 4)}-01-01`, to };
};

/** Credit sales per plan code, confirmed purchases only, from the money analytics. */
export const planSalesQuery = (range: { from: string; to: string }) =>
  queryOptions({
    queryKey: ['plans', 'sales', range],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/money', { params: { query: range } }),
      ).then((b) => b.data.credit_sales.by_plan),
  });

export const policyQuery = queryOptions({
  queryKey: ['plans', 'policy'],
  queryFn: () =>
    call(api().GET('/admin/pricing-policy')).then((b) => b.data as Policy),
});

export const versionsQuery = (page: number) =>
  queryOptions({
    queryKey: ['plans', 'versions', page],
    queryFn: () =>
      call(
        api().GET('/admin/pricing-policy/versions', {
          params: { query: { page, per_page: PER_PAGE } },
        }),
      ).then((b) => ({
        items: b.data as Policy[],
        page: b.meta.current_page,
        lastPage: b.meta.last_page,
        total: b.meta.total,
      })),
    placeholderData: keepPreviousData,
  });

/** Plans also colour Analytics, which keeps its own copy. */
const settle = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({ queryKey: ['plans'] });
  void queryClient.invalidateQueries({ queryKey: ['analytics', 'plans'] });
};

const freshPlans = (queryClient: QueryClient) =>
  queryClient.fetchQuery({ ...plansQuery, staleTime: 0 });

export type PlanFields = {
  name: string;
  parcel_credits: number;
  price: number;
};

/** A new plan. A lost answer is checked by its code, which is unique. */
export async function createPlan(
  queryClient: QueryClient,
  fields: PlanFields & { code: string; is_active: boolean },
) {
  const result = await send(
    'plan:new',
    (key) =>
      call(
        api().POST('/admin/plans', {
          params: { header: { 'Idempotency-Key': key } },
          body: fields,
        }),
      ).then((b) => b.data as Plan),
    async () =>
      (await freshPlans(queryClient)).find((p) => p.code === fields.code),
  );
  if (result.ok) settle(queryClient);
  return result;
}

/** Name, credits and price. The API takes no key here; sending the same values twice changes nothing. */
export async function updatePlan(
  queryClient: QueryClient,
  plan: Pick<Plan, 'id'>,
  fields: PlanFields,
) {
  const result = await send(`plan:${plan.id}:edit`, () =>
    call(
      api().PATCH('/admin/plans/{plan}', {
        params: { path: { plan: plan.id } },
        body: fields,
      }),
    ).then((b) => b.data as Plan),
  );
  if (result.ok) settle(queryClient);
  return result;
}

/** Offer to stores again, or stop offering. A lost answer is checked against the plan's real state. */
export async function setPlanOffered(
  queryClient: QueryClient,
  plan: Pick<Plan, 'id'>,
  offered: boolean,
) {
  const result = await send(
    `plan:${plan.id}:${offered ? 'offer' : 'stop'}`,
    (key) =>
      call(
        api().POST(
          offered
            ? '/admin/plans/{plan}/activate'
            : '/admin/plans/{plan}/deactivate',
          {
            params: {
              path: { plan: plan.id },
              header: { 'Idempotency-Key': key },
            },
            // The contract lists the header in the body schema too; the header is what counts.
            body: {} as Schemas['AdminMutationRequest'],
          },
        ),
      ).then((b) => b.data as Plan),
    async () => {
      const fresh = (await freshPlans(queryClient)).find(
        (p) => p.id === plan.id,
      );
      return fresh?.is_active === offered ? fresh : undefined;
    },
  );
  if (result.ok) settle(queryClient);
  return result;
}

/** How many stores a candidate policy would move. Saves nothing, so it needs no key. */
export const previewPolicy = (candidate: Candidate) =>
  call(api().POST('/admin/pricing-policy/preview', { body: candidate })).then(
    (b) => b.data as Preview,
  );

/** Saves the next version. A lost answer counts as landed once a newer version than the base exists. */
export async function savePolicy(
  queryClient: QueryClient,
  candidate: Candidate,
  reason: string,
  baseVersion: number,
) {
  const result = await send(
    'pricing:save',
    (key) =>
      call(
        api().POST('/admin/pricing-policy', {
          params: { header: { 'Idempotency-Key': key } },
          body: { ...candidate, reason },
        }),
      ).then((b) => b.data as Policy),
    async () => {
      const fresh = await queryClient.fetchQuery({
        ...policyQuery,
        staleTime: 0,
      });
      return fresh.version > baseVersion ? fresh : undefined;
    },
  );
  if (result.ok) {
    queryClient.setQueryData(policyQuery.queryKey, result.data);
    void queryClient.invalidateQueries({ queryKey: ['plans', 'versions'] });
  }
  return result;
}
