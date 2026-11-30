import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { ReportsPage } from '@/features/reports/ReportsPage';

const search = z.object({
  /** Recent reports page. */
  page: z.coerce.number().int().min(1).default(1).catch(1),
});

export const Route = createFileRoute('/_console/reports/')({
  validateSearch: search,
  component: ReportsPage,
});
