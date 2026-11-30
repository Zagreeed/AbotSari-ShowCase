import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { OverviewPage } from '@/features/overview/OverviewPage';

const search = z.object({
  period: z.enum(['today', '7d', '30d', 'quarter']).default('30d').catch('30d'),
  metric: z
    .enum(['revenue', 'bookings', 'shoppers', 'stores'])
    .optional()
    .catch(undefined),
  attention: z.literal('all').optional().catch(undefined),
  view: z.literal('table').optional().catch(undefined),
});

export type OverviewSearch = z.infer<typeof search>;

export const Route = createFileRoute('/_console/')({
  validateSearch: search,
  component: OverviewPage,
});
