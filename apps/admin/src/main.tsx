import './theme/tokens.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { queryClient } from './lib/query-client';
import { endSession, onSessionEnd } from './lib/session';
import { startTheme } from './lib/theme';
import { onSessionExpire } from './lib/token';
import { router } from './router';

// Paint the saved theme (or the system's) before the first render, so there is no flash.
startTheme();

onSessionEnd((reason) => {
  const here = router.state.location;
  const redirect =
    reason === 'signed-out' || here.pathname === '/login'
      ? undefined
      : here.href;
  void router.navigate({
    to: '/login',
    search: { reason, redirect },
    replace: true,
  });
});
onSessionExpire(() => endSession('expired'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
