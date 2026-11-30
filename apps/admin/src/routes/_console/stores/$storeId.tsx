import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { StorePage } from '@/features/stores/StorePage';

const search = z.object({
  period: z.enum(['7', '30', '90', '365']).default('30').catch('30'),
});

export const Route = createFileRoute('/_console/stores/$storeId')({
  validateSearch: search,
  component: StorePage,
});
