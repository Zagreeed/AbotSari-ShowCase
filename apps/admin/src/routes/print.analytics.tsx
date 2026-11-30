import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { AnalyticsReport } from '@/features/analytics/AnalyticsReport';
import { searchSchema } from '@/features/analytics/scope';
import { requireSession } from '@/lib/guard';

/** "Export this view" as a PDF: the current tab on resibo paper, printed by the browser (TECH-STACK "PDF reports", phase 1). */
export const Route = createFileRoute('/print/analytics')({
  validateSearch: searchSchema.extend({
    title: z.string().max(120).optional().catch(undefined),
  }),
  beforeLoad: requireSession,
  component: AnalyticsReport,
});
