import { createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';

import { LoginPage } from '@/features/auth/LoginPage';
import { safeRedirect } from '@/lib/redirect';
import { getSession } from '@/lib/token';

const search = z.object({
  redirect: z.string().optional().catch(undefined),
  reason: z
    .enum(['expired', 'revoked', 'signed-out'])
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute('/login')({
  validateSearch: search,
  beforeLoad: ({ search }) => {
    if (getSession())
      throw redirect({ href: safeRedirect(search.redirect), replace: true });
  },
  component: function Login() {
    const { reason, redirect } = Route.useSearch();
    return (
      <LoginPage key={reason ?? 'none'} reason={reason} redirect={redirect} />
    );
  },
});
