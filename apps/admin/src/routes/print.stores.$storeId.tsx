import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { StoreReport } from '@/features/stores/StoreReport';
import { requireSession } from '@/lib/guard';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const search = z.object({
  from: date.optional().catch(undefined),
  to: date.optional().catch(undefined),
  sections: z
    .string()
    .max(60)
    .default('bookings,fees,credits')
    .catch('bookings,fees,credits'),
});

/** "Export this view" as a PDF: a resibo-paper page the browser prints (TECH-STACK "PDF reports", phase 1). */
export const Route = createFileRoute('/print/stores/$storeId')({
  validateSearch: search,
  beforeLoad: requireSession,
  component: StoreReport,
});
