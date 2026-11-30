import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import { api, call } from '@/lib/api-client';

import type { AuditRow } from './actions';

export const PER_PAGE = 20;

export type AuditQuery = {
  outcome?: 'success' | 'refused';
  role?: 'administrator' | 'store_owner' | 'shopper' | 'system';
  type?: string;
  user_id?: number;
  from: string;
  to: string;
  page: number;
  per_page?: number;
};

const page = (b: {
  data: unknown;
  meta: { current_page: number; last_page: number; total: number };
}) => ({
  // The generated item type intersects with Record<string, never>; read it as the plain resource.
  items: b.data as AuditRow[],
  page: b.meta.current_page,
  lastPage: b.meta.last_page,
  total: b.meta.total,
});

export const auditQuery = (query: AuditQuery) =>
  queryOptions({
    queryKey: ['audit', 'list', query],
    queryFn: () =>
      call(
        api().GET('/admin/audit-logs', {
          params: { query: { per_page: PER_PAGE, ...query } },
        }),
      ).then(page),
    placeholderData: keepPreviousData,
  });

/** Successful events only: the System page's activity feed. Polled, like the alerts beside it. */
export const activityQuery = (query: AuditQuery) =>
  queryOptions({
    queryKey: ['system', 'activity', query],
    queryFn: () =>
      call(
        api().GET('/admin/system-activity', {
          params: { query: { per_page: PER_PAGE, ...query } },
        }),
      ).then(page),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
