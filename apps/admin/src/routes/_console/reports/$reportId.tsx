import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { ReportBuilder } from '@/features/reports/ReportBuilder';

const search = z.object({
  /** The builder step; a draft opens where it was left. */
  step: z.enum(['scope', 'content', 'review']).optional().catch(undefined),
});

export const Route = createFileRoute('/_console/reports/$reportId')({
  validateSearch: search,
  component: ReportBuilder,
});
