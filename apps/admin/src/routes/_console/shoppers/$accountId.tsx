import { createFileRoute } from '@tanstack/react-router';

import { ShopperPage } from '@/features/shoppers/ShopperPage';

export const Route = createFileRoute('/_console/shoppers/$accountId')({
  component: ShopperPage,
});
