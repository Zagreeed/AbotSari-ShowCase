import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import type { components } from '@/generated/api';
import { api, call } from '@/lib/api-client';
import { addDays, manilaToday } from '@/lib/format';

type Application = components['schemas']['AdminStoreApplicationResource'];

export type Period = 'today' | '7d' | '30d' | 'quarter';
export type Range = { from: string; to: string };

const LENGTH: Record<Period, number> = {
  today: 1,
  '7d': 7,
  '30d': 30,
  quarter: 90,
};
export const PERIOD_LABEL: Record<Period, string> = {
  today: 'Today',
  '7d': '7 days',
  '30d': '30 days',
  quarter: 'Quarter',
};

/** The period as Manila calendar dates ending today, and the same length just before it (for deltas). */
export function rangesFor(
  period: Period,
  today = manilaToday(),
): { current: Range; previous: Range } {
  const days = LENGTH[period];
  const from = addDays(today, -(days - 1));
  return {
    current: { from, to: today },
    previous: { from: addDays(from, -days), to: addDays(from, -1) },
  };
}

/** Every Overview read sits under ['overview'] so "Data as of" can refresh and date them together. */
const periodic = { placeholderData: keepPreviousData } as const;

export const overviewQuery = (range: Range) =>
  queryOptions({
    ...periodic,
    queryKey: ['overview', 'counts', range.from, range.to],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/overview', { params: { query: range } }),
      ).then((b) => b.data),
  });

export const bookingsQuery = (range: Range) =>
  queryOptions({
    ...periodic,
    queryKey: ['overview', 'bookings', range.from, range.to],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/bookings', { params: { query: range } }),
      ).then((b) => b.data),
  });

export const storesQuery = (range: Range) =>
  queryOptions({
    ...periodic,
    queryKey: ['overview', 'stores', range.from, range.to],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/stores', { params: { query: range } }),
      ).then((b) => b.data),
  });

export const moneyQuery = (range: Range) =>
  queryOptions({
    ...periodic,
    queryKey: ['overview', 'money', range.from, range.to],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/money', { params: { query: range } }),
      ).then((b) => b.data),
  });

export const regionsQuery = (range: Range) =>
  queryOptions({
    ...periodic,
    queryKey: ['overview', 'regions', range.from, range.to],
    queryFn: () =>
      call(
        api().GET('/admin/analytics/regions', { params: { query: range } }),
      ).then((b) => b.data),
  });

const fetchAttention = () =>
  call(api().GET('/admin/attention')).then((b) => b.data);
export type AttentionData = Awaited<ReturnType<typeof fetchAttention>>;

/** Live "now" checks; polled so a new alert or application shows up without a reload. */
export const attentionQuery = queryOptions({
  queryKey: ['overview', 'attention'],
  queryFn: fetchAttention,
  refetchInterval: 60_000,
});

/** The four oldest applications still waiting, for the Applications tarp. */
export const waitingApplicationsQuery = queryOptions({
  queryKey: ['overview', 'applications'],
  queryFn: () =>
    call(
      api().GET('/admin/store-applications', {
        params: {
          query: { status: 'pending_review', sort: 'oldest', per_page: 4 },
        },
      }),
    ).then((b) => ({
      total: b.meta.total,
      // The generated item type intersects with Record<string, never>; read it as the plain resource.
      items: (b.data as Application[]).map(({ id, name, submitted_at }) => ({
        id,
        name,
        submittedAt: submitted_at,
      })),
    })),
  refetchInterval: 60_000,
});
