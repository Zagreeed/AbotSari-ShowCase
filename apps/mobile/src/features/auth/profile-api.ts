import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getApiClient } from '@/lib/api-client';
import { authApi, AuthApiError } from './auth-api';
import { useSession } from './session-provider';

/** The receipt reads one page: the newest completed pickups, and the server's total. */
export const PICKUP_PAGE = 12;

export const profileKeys = {
  account: ['auth', 'account'] as const,
  pickups: ['profile', 'pickups'] as const,
};

export type Pickups = {
  total: number;
  /** The fetched page only: busiest store first, ties to the most recent. */
  stores: { name: string; count: number }[];
  /** How many bookings the per-store counts cover. */
  counted: number;
};

export async function completedPickups(signal?: AbortSignal): Promise<Pickups> {
  let result;
  try {
    result = await getApiClient().GET('/transactions', {
      params: { query: { status: 'completed', per_page: PICKUP_PAGE } },
      signal,
    });
  } catch {
    throw new AuthApiError('We couldn’t reach AbotSari.');
  }
  if (!result.data)
    throw new AuthApiError(
      'Couldn’t load your pickups.',
      result.response.status,
    );
  return tally(
    result.data.meta.total,
    result.data.data.map((booking) => booking.store?.name),
  );
}

/** Counts store names over the page as sent (newest first), so a tie goes to the more recent. */
export function tally(total: number, names: (string | undefined)[]): Pickups {
  const counts = new Map<string, number>();
  for (const name of names)
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  const stores = [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  return { total, stores, counted: names.length };
}

/**
 * The live account read. It shares the session's cache entry, so a save or a refetch here updates
 * every screen that reads `session.user`. A 401 or 403 means the session is gone: sign out.
 */
export function useAccount() {
  const session = useSession();
  const query = useQuery({
    queryKey: profileKeys.account,
    queryFn: ({ signal }) => authApi.account(signal),
  });
  const ended =
    query.error instanceof AuthApiError &&
    (query.error.status === 401 || query.error.status === 403);
  const { logout } = session;
  useEffect(() => {
    if (ended) void logout();
  }, [ended, logout]);
  return { account: query.data ?? session.user, query };
}

/** "9:41 AM", Manila time, for an offline read's freshness. */
export const asOfTime = (at: number) =>
  new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(at));
