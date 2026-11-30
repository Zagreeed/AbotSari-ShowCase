import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './api-error';

/**
 * Reads retry twice, never on a 4xx (the answer won't change). Mutations never retry: an admin
 * decision is re-confirmed by the admin, not replayed (KNOWN-PROBLEMS P8). Nothing is persisted.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) =>
        !(
          error instanceof ApiError &&
          error.status >= 400 &&
          error.status < 500
        ) && failures < 2,
      staleTime: 30_000,
      refetchOnWindowFocus: true,
    },
    mutations: { retry: 0, gcTime: 0 },
  },
});
