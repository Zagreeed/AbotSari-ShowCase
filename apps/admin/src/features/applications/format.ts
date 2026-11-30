import { manilaToday } from '@/lib/format';

import type { Application, Doc, Hour } from './api';

/** The four documents every application carries, in the order the board shows them. */
export const DOC_TYPES = [
  'business_permit',
  'government_id',
  'barangay_clearance',
  'store_photo',
] as const;

export const DOC_NAMES: Record<string, string> = {
  business_permit: 'Business permit',
  government_id: 'Government ID',
  barangay_clearance: 'Barangay clearance',
  store_photo: 'Store photo',
};

/** The name inside a sentence: "the government ID expired". */
export const docNoun = (type: string) =>
  type === 'government_id'
    ? 'government ID'
    : (DOC_NAMES[type] ?? type).toLowerCase();

export { formatDate, formatDayTime } from '@/lib/format';

/** Over two days turns the age sticker red. */
export const isOverdue = (since: string, now = Date.now()) =>
  now - Date.parse(since) > 48 * 3_600_000;

/** Display only: the server decides at approval time, and it counts a document expiring today as expired. */
export const isExpired = (
  doc: Pick<Doc, 'expires_on'>,
  today = manilaToday(),
) => doc.expires_on !== null && doc.expires_on <= today;

/** The current document of each type, in board order; a type the owner hasn't sent stays undefined. */
export const docsByType = (app: Pick<Application, 'documents'>) =>
  DOC_TYPES.map((type) =>
    (app.documents ?? []).findLast((doc) => doc.document_type === type),
  );

const clock = (hhmmss: string) => {
  const [h = 0, m = 0] = hhmmss.split(':').map(Number);
  const hour = h % 12 || 12;
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

/** "7 AM to 9 PM" when every open day matches, "Varies by day" when not. */
export function hoursSummary(hours: Hour[] | undefined): string {
  const open = (hours ?? []).filter(
    (h) => !h.is_closed && h.opens_at && h.closes_at,
  );
  if (!open.length) return 'Not set yet';
  const spans = new Set(open.map((h) => `${h.opens_at}-${h.closes_at}`));
  if (spans.size > 1) return 'Varies by day';
  return `${clock(open[0]!.opens_at!)} to ${clock(open[0]!.closes_at!)}`;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "Mon 7 AM to 9 PM" per day, for the details list. */
export const hourLine = (h: Hour) =>
  `${WEEKDAYS[h.weekday - 1] ?? h.weekday} ${
    h.is_closed || !h.opens_at || !h.closes_at
      ? 'closed'
      : `${clock(h.opens_at)} to ${clock(h.closes_at)}`
  }`;

/** What a history entry's move means, for "Jun Abella requested changes at 9:41 AM". */
export const DECISION_VERB: Record<string, string> = {
  approved: 'approved it',
  rejected: 'rejected it',
  changes_requested: 'requested changes',
  pending_review: 'resubmitted it',
};
