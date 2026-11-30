import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { NewReport } from '@/features/reports/NewReport';

const search = z.object({
  template: z
    .enum(['exec', 'net', 'money', 'blank'])
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute('/_console/reports/new')({
  validateSearch: search,
  component: NewReport,
});
