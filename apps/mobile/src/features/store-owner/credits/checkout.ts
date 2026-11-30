import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/** The link PayMongo's return page opens (backend `credit-purchases.return`): `…/{id}`. */
export const RETURN_LINK = 'abotsari://credits/purchases';

/** `returned`: the page sent the owner back. `closed`: they closed the tab. Neither proves a payment. */
export type CheckoutExit = 'returned' | 'closed';

/**
 * Whether the screen that opened checkout should move on itself. On Android the return link also
 * reaches the router, which opens the top-up through `app/credits/purchases/[id]`, so the opener
 * navigates only when the tab was closed; elsewhere the browser keeps the link to itself.
 */
export const openerNavigates = (exit: CheckoutExit) =>
  exit === 'closed' || Platform.OS !== 'android';

/**
 * PayMongo's hosted checkout in an in-app browser tab. The caller always reads the top-up next:
 * how the tab closed says nothing about whether it was paid.
 */
export async function openCheckout(url: string): Promise<CheckoutExit> {
  if (!requireOptionalNativeModule('ExpoWebBrowser'))
    throw new Error(
      'This version of AbotSari can’t open the payment page. Install the latest app, then try again. Nothing was paid.',
    );
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Native feature loads on user action.
  const browser: typeof import('expo-web-browser') = require('expo-web-browser');
  const exit = await browser.openAuthSessionAsync(url, RETURN_LINK);
  return exit.type === 'success' ? 'returned' : 'closed';
}
