import type { components } from '@/lib/api-client';

/**
 * The payment methods the backend knows: cash, GCash and Maya (PRODUCT.md). The list is the
 * server's `PaymentMethod` enum; a change there fails this file's types until it is named here too,
 * so no screen ever shows a raw method code.
 */
export type PaymentMethod = components['schemas']['PaymentMethod'];
export type EWallet = Exclude<PaymentMethod, 'cash'>;

const NAMES: Record<PaymentMethod, string> = {
  cash: 'Cash',
  gcash: 'GCash',
  maya: 'Maya',
};

export const PAYMENT_METHODS = [
  'cash',
  'gcash',
  'maya',
] as const satisfies readonly PaymentMethod[];
// Fails to compile when the contract gains a method the list above lacks.
const exhaustive: PaymentMethod extends (typeof PAYMENT_METHODS)[number]
  ? true
  : never = true;
void exhaustive;

export const WALLETS = PAYMENT_METHODS.filter(
  (m): m is EWallet => m !== 'cash',
);

export const isMethod = (m: unknown): m is PaymentMethod =>
  typeof m === 'string' && m in NAMES;
export const isWallet = (m: unknown): m is EWallet =>
  isMethod(m) && m !== 'cash';

/** The method's own name; "Not provided" for none, and "Other method" for a code the app has no name for. */
export const methodName = (m: string | null | undefined) =>
  !m ? 'Not provided' : isMethod(m) ? NAMES[m] : 'Other method';
