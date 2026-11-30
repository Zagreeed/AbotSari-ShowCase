import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { AuditPage } from '@/features/audit/AuditPage';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const search = z.object({
  outcome: z.enum(['all', 'success', 'refused']).default('all').catch('all'),
  period: z
    .enum(['today', '7d', '30d', '90d', 'custom'])
    .default('7d')
    .catch('7d'),
  from: date.optional().catch(undefined),
  to: date.optional().catch(undefined),
  who: z
    .enum(['all', 'administrator', 'store_owner', 'shopper', 'system'])
    .default('all')
    .catch('all'),
  /** One person's events, from a click on their name. */
  user: z.coerce.number().int().min(1).optional().catch(undefined),
  group: z
    .enum([
      'applications',
      'stores',
      'accounts',
      'plans',
      'purchases',
      'bookings',
      'payments',
      'signins',
    ])
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).default(1).catch(1),
});

export type AuditSearch = z.infer<typeof search>;

export const Route = createFileRoute('/_console/audit')({
  validateSearch: search,
  component: AuditPage,
});
