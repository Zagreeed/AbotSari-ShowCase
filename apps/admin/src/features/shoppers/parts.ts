/** Two letters for the avatar: first and last name initials. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase())
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .join('');

/** Whole days since a repayment fell due. */
export const daysLate = (since: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(since)) / 86_400_000));

/** Whole days until a repayment falls due, rounded up; 0 on the day itself. */
export const daysUntil = (due: string, now = Date.now()) =>
  Math.max(0, Math.ceil((Date.parse(due) - now) / 86_400_000));
