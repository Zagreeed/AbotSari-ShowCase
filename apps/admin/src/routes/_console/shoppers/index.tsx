import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { ShoppersPage } from '@/features/shoppers/ShoppersPage';

const search = z.object({
  filter: z
    .enum(['all', 'active', 'not_verified', 'deactivated', 'cod_overdue'])
    .default('all')
    .catch('all'),
  q: z.string().min(1).max(100).optional().catch(undefined),
  sort: z
    .enum(['newest', 'oldest', 'name', '-name'])
    .default('newest')
    .catch('newest'),
  page: z.coerce.number().int().min(1).default(1).catch(1),
});

export type ShoppersSearch = z.infer<typeof search>;

export const Route = createFileRoute('/_console/shoppers/')({
  validateSearch: search,
  component: ShoppersPage,
});
