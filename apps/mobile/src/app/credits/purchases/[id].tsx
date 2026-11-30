import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * PayMongo's return page opens `abotsari://credits/purchases/{id}`: on a cold start, from a link
 * tapped outside the app, or (on Android) as the checkout tab hands the owner back. It opens that
 * top-up as a return, and the top-up's page reads what actually happened.
 */
export default function CreditReturnRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Redirect
      href={{
        pathname: '/store-owner/credits/purchases/[id]',
        params: { id: String(id), via: 'return' },
      }}
    />
  );
}
