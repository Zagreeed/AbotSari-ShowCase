import type { Draft } from './draft';
const drafts = new Map<string, Draft>();
export const readDraft = (account: number, store: number) =>
  drafts.get(`${account}:${store}`);
export const saveDraft = (account: number, store: number, draft: Draft) =>
  drafts.set(`${account}:${store}`, draft);
export const removeDraft = (account: number, store: number) =>
  drafts.delete(`${account}:${store}`);
export type PaymentDraft = {
  amount: string;
  reference: string;
  allocations: Record<number, string>;
  proof?: { uri: string; name: string; type: string };
};
const paymentDrafts = new Map<string, PaymentDraft>();
export const readPaymentDraft = (
  account: number,
  booking: number,
  provider: string,
) => paymentDrafts.get(`${account}:${booking}:${provider}`);
export const savePaymentDraft = (
  account: number,
  booking: number,
  provider: string,
  draft: PaymentDraft,
) => paymentDrafts.set(`${account}:${booking}:${provider}`, draft);
export const removePaymentDraft = (
  account: number,
  booking: number,
  provider: string,
) => paymentDrafts.delete(`${account}:${booking}:${provider}`);
export const clearDrafts = () => {
  drafts.clear();
  paymentDrafts.clear();
};
