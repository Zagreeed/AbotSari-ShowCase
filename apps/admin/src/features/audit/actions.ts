import type { components } from '@/generated/api';
import {
  formatCount,
  formatDayTime,
  formatTime,
  manilaToday,
} from '@/lib/format';

export type AuditRow = components['schemas']['AdminAuditLogResource'];
/** The contract types metadata loosely; it is the sanitized JSON object (or null) the row was written with. */
export const metaOf = (row: AuditRow) =>
  row.metadata as unknown as Record<string, unknown> | null;

/** Action groups for the filter, as the API's comma list of action prefixes. Groups may overlap. */
export const ACTION_GROUPS = {
  applications: ['Store applications', ['store_application.']],
  stores: [
    'Stores and listings',
    ['store.', 'store_listing.', 'store_credits.'],
  ],
  accounts: ['Accounts', ['account.']],
  plans: ['Credit plans and pricing', ['credit_plan.', 'pricing_policy.']],
  purchases: ['Credit purchases', ['credit_purchase.', 'credit.purchase.']],
  bookings: [
    'Bookings and parcels',
    ['booking.', 'booking_qr.', 'parcel.', 'claim'],
  ],
  payments: [
    'Payments and COD',
    ['payment.', 'courier_settlement.', 'deferred_cod.'],
  ],
  signins: [
    'Sign-ins and devices',
    ['administrator.', 'device.', 'account.verif', 'account.password'],
  ],
} as const satisfies Record<string, readonly [string, readonly string[]]>;
export type ActionGroup = keyof typeof ACTION_GROUPS;
export const ACTION_GROUP_KEYS = Object.keys(ACTION_GROUPS) as ActionGroup[];
export const typeParam = (group: ActionGroup) =>
  ACTION_GROUPS[group][1].join(',');

/**
 * Plain words for the actions people look for. A refused row carries the same action as the
 * change it blocked, so "Deactivated an account" + Refused reads as the attempt.
 */
const LABEL: Record<string, string> = {
  'store_application.approved': 'Approved a store application',
  'store_application.rejected': 'Rejected a store application',
  'store_application.changes_requested': 'Asked for changes to an application',
  'store_application.created': 'Started a store application',
  'store_application.updated': 'Updated a store application',
  'store_application.submitted': 'Submitted a store application',
  'store_application.withdrawn': 'Withdrew a store application',
  'store_application.document_uploaded': 'Uploaded an application document',
  'store_application.document_deleted': 'Removed an application document',
  'store.profile_updated': 'Edited a store profile',
  'store.profile.updated': 'Updated the store profile',
  'store.photo.updated': 'Changed the store photo',
  'store.settings.updated': 'Changed store settings',
  'store.settings.clamped': 'Store prices moved into the new rules',
  'store.setup.completed': 'Finished store setup',
  'store_listing.active': 'Listed a store',
  'store_listing.inactive': 'Took a store off the map',
  'store_credits.adjusted': 'Added parcel credits',
  'credit_plan.created': 'Created a credit plan',
  'credit_plan.updated': 'Edited a credit plan',
  'credit_plan.activated': 'Offered a credit plan',
  'credit_plan.deactivated': 'Stopped offering a credit plan',
  'pricing_policy.saved': 'Saved new pricing rules',
  'credit_purchase.confirmed': 'Confirmed a credit purchase',
  'credit_purchase.rejected': 'Rejected a credit purchase',
  'credit.purchase.submitted': 'Started a credit purchase',
  'credit.purchase.confirmed': 'Credit purchase paid',
  'account.profile_updated': 'Edited an account',
  'account.deactivated': 'Deactivated an account',
  'account.reactivated': 'Reactivated an account',
  'account.deactivation.blocked': 'Tried to close their account',
  'account.registered': 'Signed up',
  'account.verified': 'Verified their email',
  'account.verification.sent': 'Was sent a verification code',
  'account.verification.failed': 'Entered a wrong verification code',
  'account.password_reset_requested': 'Asked to reset the password',
  'account.password_reset': 'Reset the password',
  'administrator.login_challenge_issued': 'Asked for a sign-in code',
  'administrator.login_completed': 'Signed in to the console',
  'administrator.provisioned': 'Administrator added',
  'administrator.restored': 'Administrator restored',
  'administrator.revoked': 'Administrator removed',
  'payment.dispute.resolved': 'Resolved a payment dispute',
  'booking_qr.scanned': 'Scanned a booking QR',
  'claim.verify': 'Checked a claim QR',
  'admin.refused': 'Tried an admin action',
};

/** "booking.created" → "Booking created" for anything without its own words. */
export const actionLabel = (code: string) =>
  LABEL[code] ??
  code.replace(/[._]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export const refused = (row: AuditRow) => row.outcome !== 'success';

const quote = (text: string, max = 80) =>
  `“${text.length > max ? `${text.slice(0, max - 1)}…` : text}”`;

/** A short "what about it" from the row's metadata, when there is something worth a glance. */
export function detail(row: AuditRow): string | null {
  const meta = metaOf(row);
  if (!meta) return null;
  if (
    row.action === 'store_credits.adjusted' &&
    typeof meta.credits === 'number'
  )
    return `${formatCount(meta.credits)} credits${typeof meta.why === 'string' ? `, ${meta.why.replace(/_/g, ' ')}` : ''}`;
  if (
    row.action === 'pricing_policy.saved' &&
    typeof meta.stores_adjusted === 'number'
  )
    return `${formatCount(meta.stores_adjusted)} ${meta.stores_adjusted === 1 ? 'store' : 'stores'} adjusted`;
  if (meta.after && typeof meta.after === 'object')
    return `Changed ${Object.keys(meta.after).join(', ').replace(/_/g, ' ')}`;
  if (typeof meta.reason === 'string' && meta.reason) return quote(meta.reason);
  return null;
}

/** Whose events: the API's role filter (system means no actor). */
export const WHO = {
  all: 'Everyone',
  administrator: 'Administrators',
  store_owner: 'Store owners',
  shopper: 'Online Shoppers',
  system: 'System',
} as const;
export type Who = keyof typeof WHO;

export const ROLE_WORD: Record<string, string> = {
  administrator: 'Administrator',
  store_owner: 'Store owner',
  shopper: 'Online Shopper',
};

/** A metadata value as one line of plain text (React escapes it; nothing here is HTML). */
export const metaText = (value: unknown): string =>
  value === null || value === undefined
    ? '—'
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);

/** "9:52 AM" today, "29 Oct, 7:40 AM" before. */
export const when = (at: string | null) =>
  !at
    ? '—'
    : manilaToday(new Date(at)) === manilaToday()
      ? formatTime(at)
      : formatDayTime(at);

/** Subjects whose id means nothing to a reader (a login challenge's id is a UUID) get a word instead. */
const SUBJECT_WORD: Record<string, string> = {
  AdministratorLoginChallenge: 'Console sign-in',
  PrivateFileMigrationRun: 'File clean-up',
};

/** What the event touched: its name when the API resolved one, else its kind and number. */
export const subjectText = (row: AuditRow) =>
  row.subject_label ??
  (row.subject_type
    ? (SUBJECT_WORD[row.subject_type] ??
      `${row.subject_type}${row.subject_id ? ` #${row.subject_id}` : ''}`)
    : null);
