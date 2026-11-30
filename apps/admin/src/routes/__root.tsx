import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  Navigate,
  Outlet,
} from '@tanstack/react-router';
import { MotionConfig } from 'motion/react';

/** `?capture` (screenshots) turns every animation off, as on the design board. */
const capture =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('capture');

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    component: () => (
      <MotionConfig reducedMotion={capture ? 'always' : 'user'}>
        <Outlet />
      </MotionConfig>
    ),
    // Pages still locked in the nav have no route yet, so their URLs land on Overview.
    notFoundComponent: () => <Navigate to="/" replace />,
  },
);

if (capture) document.documentElement.setAttribute('data-capture', '');
