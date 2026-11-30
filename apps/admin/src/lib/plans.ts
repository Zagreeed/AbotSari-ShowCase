/**
 * Plans are coloured by price rank everywhere (Analytics series, the Credit plans rack): the
 * cheapest amber, then teal, then orange, so teal sits between the warm two. Any more stay plain.
 */
type Priced = { code: string; price: string };

export const PLAN_COLORS = [
  'var(--color-pl-s)',
  'var(--color-pl-u)',
  'var(--color-pl-b)',
] as const;

/** The plan's place by price, cheapest first; -1 when it isn't in the list. */
export const planRank = (plans: readonly Priced[], code: string) =>
  [...plans]
    .sort((a, b) => Number(a.price) - Number(b.price))
    .findIndex((p) => p.code === code);

export const planColor = (plans: readonly Priced[], code: string) =>
  PLAN_COLORS[planRank(plans, code)] ?? 'var(--color-sub)';
