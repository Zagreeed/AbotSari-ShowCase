import { createFileRoute } from '@tanstack/react-router';

import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { searchSchema } from '@/features/analytics/scope';

export const Route = createFileRoute('/_console/analytics')({
  validateSearch: searchSchema,
  component: AnalyticsPage,
});
