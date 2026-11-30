import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { SystemPage } from '@/features/system/SystemPage';

const search = z.object({
  /** The activity log's type chip. */
  type: z
    .enum(['all', 'admin', 'payments', 'signins', 'bookings'])
    .default('all')
    .catch('all'),
  period: z.enum(['today', '7d', '30d']).default('today').catch('today'),
  /** Activity log page. */
  page: z.coerce.number().int().min(1).default(1).catch(1),
  /** Alerts page. */
  apage: z.coerce.number().int().min(1).default(1).catch(1),
});

export type SystemSearch = z.infer<typeof search>;

export const Route = createFileRoute('/_console/system')({
  validateSearch: search,
  component: SystemPage,
});
