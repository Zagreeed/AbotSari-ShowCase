import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { ApplicationsPage } from '@/features/applications/ApplicationsPage';

const search = z.object({
  tab: z
    .enum(['waiting', 'changes', 'decided'])
    .default('waiting')
    .catch('waiting'),
  city: z.string().min(1).max(120).optional().catch(undefined),
  page: z.coerce.number().int().min(1).default(1).catch(1),
  /** The application on the right; the first in the queue when left out. */
  id: z.coerce.number().int().min(1).optional().catch(undefined),
  /** The document on the stage; the first of the application's when left out. */
  doc: z.coerce.number().int().min(1).optional().catch(undefined),
});

export type ApplicationsSearch = z.infer<typeof search>;

export const Route = createFileRoute('/_console/applications')({
  validateSearch: search,
  component: ApplicationsPage,
});
