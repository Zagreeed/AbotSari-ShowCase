import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render } from '@testing-library/react';

import { queryClient } from '@/lib/query-client';
import { onSessionEnd } from '@/lib/session';
import { setSession } from '@/lib/token';
import { routeTree } from '@/routeTree.gen';

/** Mounts the real route tree at `path`, wired like main.tsx. */
export function renderApp(path: string) {
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  onSessionEnd((reason) => {
    const here = router.state.location;
    const redirect = reason === 'signed-out' ? undefined : here.href;
    void router.navigate({
      to: '/login',
      search: { reason, redirect },
      replace: true,
    });
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router };
}

/** A signed-in admin whose token lasts the usual 8 hours. */
export function signIn(hours = 8) {
  setSession({
    token: '1|test-token',
    expiresAt: new Date(Date.now() + hours * 3_600_000).toISOString(),
  });
}
