import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { z } from 'zod';

import type { components, operations } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import { addDays, manilaToday } from '@/lib/format';

/**
 * The Analytics page's state lives in the URL (TECH-STACK State ownership): the tab, the filter bar,
 * the map's place and measure, the open finding and the record table's own filters. Every read sits
 * under ['analytics'] so "Data as of" can date and refresh them together.
 */

export const TABS = [
  'explore',
  'revenue',
  'bookings',
  'shoppers',
  'stores',
] as const;
export type Tab = (typeof TABS)[number];
export const LEVELS = ['region', 'province', 'city', 'barangay'] as const;
export type Level = (typeof LEVELS)[number];
export const STORE_STATUSES = [
  'listed',
  'not_listed',
  'low_credit',
  'near_full',
] as const;
export type StoreStatus = (typeof STORE_STATUSES)[number];
export const BOOKING_TYPES = ['walk_in', 'pre_scheduled', 'on_demand'] as const;
export type BookingType = (typeof BOOKING_TYPES)[number];
export const PERIODS = ['today', '7d', '30d', '90d', 'year', 'custom'] as const;
export type Period = (typeof PERIODS)[number];
export const FINDING_KEYS = [
  'near_full',
  'unanswered_on_demand',
  'shoppers_outgrowing_stores',
  'fastest_growing_type',
  'low_credit',
] as const;
export type FindingKey = (typeof FINDING_KEYS)[number];
export const TABLES = [
  'transactions',
  'failed',
  'bookings',
  'ratings',
] as const;
export type Table = (typeof TABLES)[number];

export const PERIOD_LABEL: Record<Exclude<Period, 'custom'>, string> = {
  today: 'Today',
  '7d': '7 days',
  '30d': '30 days',
  '90d': '90 days',
  year: 'Year',
};
const PERIOD_DAYS: Record<Exclude<Period, 'custom'>, number> = {
  today: 1,
  '7d': 7,
  '30d': 30,
  '90d': 90,
  year: 365,
};
/** The longest range the API takes, both ends counted. */
export const MAX_DAYS = 366;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** A comma list of known words; anything else in the URL is dropped. */
const commaList = <T extends string>(allowed: readonly T[]) =>
  z
    .string()
    .transform((value) =>
      value
        .split(',')
        .filter((v): v is T => (allowed as readonly string[]).includes(v))
        .join(','),
    )
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined);

export const searchSchema = z.object({
  tab: z.enum(TABS).default('explore').catch('explore'),
  view: z.enum(['space', 'ratings']).default('space').catch('space'),
  table: z.enum(TABLES).optional().catch(undefined),
  level: z.enum(LEVELS).optional().catch(undefined),
  // The router reads digit-only values as numbers, so codes are coerced back to strings.
  area: z.coerce
    .string()
    .regex(/^\d{9,10}$/)
    .optional()
    .catch(undefined),
  period: z.enum(PERIODS).default('30d').catch('30d'),
  from: date.optional().catch(undefined),
  to: date.optional().catch(undefined),
  compare: z.boolean().optional().catch(undefined),
  stores: commaList(STORE_STATUSES),
  shoppers: z.enum(['all', 'active']).default('all').catch('all'),
  types: commaList(BOOKING_TYPES),
  // The barangay map's camera stop: the whole barangay (unset) or its stores at street level.
  zoom: z.enum(['street']).optional().catch(undefined),
  metric: z
    .enum(['stores', 'bookings', 'shoppers', 'ratio'])
    .default('stores')
    .catch('stores'),
  rank: z.enum(['areas', 'stores']).default('areas').catch('areas'),
  finding: z.enum(FINDING_KEYS).optional().catch(undefined),
  // The open record table's own controls; cleared whenever the tab changes.
  q: z.string().min(1).max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).default(1).catch(1),
  sort: z.string().max(12).optional().catch(undefined),
  status: z.string().max(160).optional().catch(undefined),
  purpose: z.string().max(160).optional().catch(undefined),
  score: z.string().max(9).optional().catch(undefined),
  shown: z.enum(['shown', 'hidden']).optional().catch(undefined),
});

export type AnalyticsSearch = z.infer<typeof searchSchema>;
export type Range = { from: string; to: string };

/** The table controls, cleared when the tab or the table changes. */
export const TABLE_RESET = {
  q: undefined,
  page: 1,
  sort: undefined,
  status: undefined,
  purpose: undefined,
  score: undefined,
  shown: undefined,
} as const;

/** Whole days in a range, both ends counted. */
export const daysIn = (range: Range) =>
  Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1;

/** The period as Manila calendar dates; a custom range only when both of its ends are set and valid. */
export function rangeOf(
  search: Pick<AnalyticsSearch, 'period' | 'from' | 'to'>,
  today = manilaToday(),
): Range {
  if (
    search.period === 'custom' &&
    search.from &&
    search.to &&
    search.from <= search.to &&
    search.to <= today
  ) {
    const range = { from: search.from, to: search.to };
    if (daysIn(range) <= MAX_DAYS) return range;
  }
  const days = PERIOD_DAYS[search.period === 'custom' ? '30d' : search.period];
  return { from: addDays(today, -(days - 1)), to: today };
}

export const previousOf = (range: Range): Range => {
  const days = daysIn(range);
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
};

/** The filter bar as API query parameters. */
export type ScopeParams = Range & {
  level?: Level;
  area?: string;
  store_status?: string;
  shopper_status?: 'all' | 'active';
  types?: string;
};

export function scopeParams(
  search: AnalyticsSearch,
  today?: string,
): ScopeParams {
  const placed = search.level && search.area;
  return {
    ...rangeOf(search, today),
    ...(placed ? { level: search.level, area: search.area } : {}),
    ...(search.stores ? { store_status: search.stores } : {}),
    ...(search.shoppers === 'active'
      ? { shopper_status: 'active' as const }
      : {}),
    ...(search.types ? { types: search.types } : {}),
  };
}

/** The page's search, its API scope, and a setter that edits the URL in place. */
export function useScope() {
  const search = useSearch({ from: '/_console/analytics' });
  const navigate = useNavigate({ from: '/analytics' });
  const set = (patch: Partial<AnalyticsSearch>) =>
    void navigate({
      // A new place opens at its overview: the street stop belongs to the barangay it was set on.
      search: (prev) => ({
        ...prev,
        ...('area' in patch ? { zoom: undefined } : {}),
        ...patch,
      }),
      replace: true,
      resetScroll: false,
    });
  const params = scopeParams(search);
  return {
    search,
    set,
    params,
    range: { from: params.from, to: params.to },
    previous: previousOf(params),
  };
}

/** Whether any filter narrows the view (the Reset button shows). */
export const isFiltered = (s: AnalyticsSearch) =>
  Boolean(
    s.area ||
    s.stores ||
    s.types ||
    s.shoppers === 'active' ||
    s.compare ||
    s.period !== '30d',
  );

const periodic = { placeholderData: keepPreviousData } as const;

type Ok<O extends keyof operations> = operations[O] extends {
  responses: { 200: { content: { 'application/json': { data: infer D } } } };
}
  ? D
  : never;
export type AreasData = Ok<'analytics.areas'>;
export type BookingsData = Ok<'analytics.bookings'>;
export type MoneyData = Ok<'analytics.money'>;
export type SpaceData = Ok<'analytics.space'>;
export type RatingsData = Ok<'analytics.ratings'>;
export type FindingsData = Ok<'analytics.findings'>;
export type Finding = FindingsData['findings'][number];
export type Place = Ok<'analytics.places'>[number];

export const areasQuery = (params: ScopeParams) =>
  queryOptions({
    ...periodic,
    queryKey: ['analytics', 'areas', params],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/areas', { params: { query: params } }),
      ).then((b) => b.data),
  });
export const bookingsQuery = (params: ScopeParams) =>
  queryOptions({
    ...periodic,
    queryKey: ['analytics', 'bookings', params],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/bookings', { params: { query: params } }),
      ).then((b) => b.data),
  });
export const moneyQuery = (params: ScopeParams) =>
  queryOptions({
    ...periodic,
    queryKey: ['analytics', 'money', params],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/money', { params: { query: params } }),
      ).then((b) => b.data),
  });
export const spaceQuery = (params: ScopeParams) =>
  queryOptions({
    ...periodic,
    queryKey: ['analytics', 'space', params],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/space', { params: { query: params } }),
      ).then((b) => b.data),
  });
export const ratingsQuery = (params: ScopeParams) =>
  queryOptions({
    ...periodic,
    queryKey: ['analytics', 'ratings', params],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/ratings', { params: { query: params } }),
      ).then((b) => b.data),
  });
export const findingsQuery = (params: ScopeParams) =>
  queryOptions({
    ...periodic,
    queryKey: ['analytics', 'findings', params],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/findings', { params: { query: params } }),
      ).then((b) => b.data),
  });

/** The Location picker: a place's children with their stores, or a name search. */
export const placesQuery = (query: {
  search?: string;
  level?: Level;
  area?: string;
}) =>
  queryOptions({
    queryKey: ['analytics', 'places', query],
    queryFn: () =>
      call(api().GET('/admin/analytics/places', { params: { query } })).then(
        (b) => b.data,
      ),
    staleTime: 60_000,
  });

/** Registered and new Online Shoppers (network-wide: shoppers have no place). */
export const shoppersOverviewQuery = (range: Range) =>
  queryOptions({
    ...periodic,
    queryKey: ['analytics', 'shoppers', range],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/overview', { params: { query: range } }),
      ).then((b) => b.data),
  });

export const accountCountsQuery = queryOptions({
  queryKey: ['analytics', 'accounts'],
  queryFn: () =>
    call(
      api().GET('/admin/accounts/counts', {
        params: { query: { role: 'shopper' } },
      }),
    ).then((b) => b.data),
});

export type Plan = components['schemas']['CreditPlanResource'];
export const plansQuery = queryOptions({
  queryKey: ['analytics', 'plans'],
  queryFn: () =>
    call(
      api().GET('/admin/plans', { params: { query: { per_page: 100 } } }),
    ).then((b) => b.data as Plan[]),
  staleTime: 5 * 60_000,
});

/** Downloads the view's tables as one Excel workbook. */
export const exportView = (params: ScopeParams) =>
  call<Blob>(
    api().GET('/admin/analytics/export', {
      params: { query: params },
      parseAs: 'blob',
    }),
  );
