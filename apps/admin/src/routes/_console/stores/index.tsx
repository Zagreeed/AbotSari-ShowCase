import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { StoresPage } from '@/features/stores/StoresPage';

const search = z.object({
  view: z.enum(['table', 'cards']).default('table').catch('table'),
  filter: z
    .enum(['all', 'listed', 'not_listed', 'low_credit', 'near_full'])
    .default('all')
    .catch('all'),
  q: z.string().min(1).max(100).optional().catch(undefined),
  city: z.string().min(1).max(120).optional().catch(undefined),
  sort: z
    .enum(['name', '-name', 'newest', 'oldest', 'credits', 'bookings'])
    .default('name')
    .catch('name'),
  page: z.coerce.number().int().min(1).default(1).catch(1),
});

export type StoresSearch = z.infer<typeof search>;

export const Route = createFileRoute('/_console/stores/')({
  validateSearch: search,
  component: StoresPage,
});
