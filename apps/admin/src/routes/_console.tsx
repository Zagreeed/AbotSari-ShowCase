import { createFileRoute } from '@tanstack/react-router';

import { ConsoleShell } from '@/components/ConsoleShell';
import { meQuery } from '@/features/auth/api';
import { requireSession } from '@/lib/guard';

/** The guarded layout: signed-in administrators only. */
export const Route = createFileRoute('/_console')({
  beforeLoad: requireSession,
  loader: ({ context }) => context.queryClient.ensureQueryData(meQuery),
  component: ConsoleShell,
});
