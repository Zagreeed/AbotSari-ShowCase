import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { PlansPage } from '@/features/plans/PlansPage';

const search = z.object({
  tab: z.enum(['plans', 'pricing', 'versions']).default('plans').catch('plans'),
  /** Rule versions page. */
  page: z.coerce.number().int().min(1).default(1).catch(1),
});

export type PlansSearch = z.infer<typeof search>;

export const Route = createFileRoute('/_console/plans')({
  validateSearch: search,
  component: PlansPage,
});
