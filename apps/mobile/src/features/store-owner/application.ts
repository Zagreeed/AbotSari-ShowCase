import type { components } from '@/lib/api-client';
import { copy } from '@/i18n/copy';
import { peso } from '@/features/booking/draft';
import { methodName, PAYMENT_METHODS } from '@/features/booking/wallets';
import type { Coordinate } from '@/features/discovery/types';
import { theme } from '@/theme/tokens';
import { clockTime } from './owner-home';

export type Application = components['schemas']['StoreApplicationResource'];
export type AppDocument = NonNullable<Application['documents']>[number];
export type Settings = components['schemas']['StoreSettingsResource'];
export type ApplicationAction =
  'update' | 'upload_document' | 'delete_document' | 'submit' | 'withdraw';

/**
 * Which pre-approval Home a response draws. `null` is GET's 404: the owner has no application.
 * `inactive` and anything newer than this app have no design, so they get a neutral panel rather
 * than a guessed one.
 */
export type HomeState =
  | 'unregistered'
  | 'draft'
  | 'under-review'
  | 'correction'
  | 'not-approved'
  | 'approved'
  | 'unknown';
const STATES: Record<string, HomeState> = {
  draft: 'draft',
  pending_review: 'under-review',
  changes_requested: 'correction',
  rejected: 'not-approved',
  approved: 'approved',
};
export function homeStateFor(app: Application | null): HomeState {
  if (!app) return 'unregistered';
  const state = STATES[app.status];
  if (state) return state;
  // A status the app has no screen for yet: shown neutrally, and reported so it gets one.
  if (__DEV__)
    console.warn(`[owner-application] unmapped status "${app.status}"`);
  return 'unknown';
}

/** Where the application's pin is, in the map's [longitude, latitude] order. */
export const storePoint = (app: Application): Coordinate => [
  app.longitude,
  app.latitude,
];

export const can = (
  app: Application | null | undefined,
  action: ApplicationAction,
) => !!app && (app.allowed_actions as string[]).includes(action);

/** The four required photos, named and explained the way the owner will recognise them. */
const DOCUMENTS: Record<string, { label: string; reason: string }> = {
  government_id: {
    label: 'Government-issued ID',
    reason: 'A valid ID showing your photo and full name.',
  },
  store_photo: {
    label: 'Storefront photo',
    reason: 'Show your store front so shoppers can find it.',
  },
  barangay_clearance: {
    label: 'Barangay clearance',
    reason: 'Show your store name and address.',
  },
  business_permit: {
    label: 'Business permit',
    reason: 'A clear photo of your current permit.',
  },
};
export const documentLabel = (type: string) =>
  copy(DOCUMENTS[type]?.label ?? 'Document');
export const documentReason = (type: string) =>
  copy(DOCUMENTS[type]?.reason ?? 'A clear photo of the whole document.');

const ORDER = Object.keys(DOCUMENTS);
const rank = (type: string) =>
  ORDER.includes(type) ? ORDER.indexOf(type) : ORDER.length;
/** The server's required set, in the order the owner gathers it; a type this app doesn't know goes last. */
export const requiredTypes = (app: Application) =>
  [...(app.required_document_types as string[])].sort(
    (a, b) => rank(a) - rank(b),
  );

/** "Government-", the widest word in any document label, at metadata semibold (measured). */
export const WIDEST_LABEL_WORD = 80;

/**
 * Review tiles a row: two while the widest label word still fits beside the photo (half the
 * column, less the gutters and gap-3, then the border, p-2, the 48pt photo and gap-2), else one.
 */
export function docsPerRow(width: number, fontScale: number) {
  const { space, border, layout } = theme;
  const caption =
    (width - 2 * space[4] - space[3]) / 2 -
    2 * border.hairline -
    3 * space[2] -
    space[12];
  return fontScale < layout.largeFontScale &&
    WIDEST_LABEL_WORD * fontScale <= caption
    ? 2
    : 1;
}
export const missingTypes = (app: Application) =>
  app.missing_document_types as string[];

/** The live document for a type. A rejected one is still returned: the owner must see why. */
export const documentFor = (app: Application, type: string) =>
  app.documents?.find((d) => d.document_type === type);

export const rejectedDocuments = (app: Application) =>
  (app.documents ?? []).filter((d) => d.review_status === 'rejected');

export function progress(app: Application) {
  const total = requiredTypes(app).length;
  return { added: total - missingTypes(app).length, total };
}

/**
 * Each required paper on the sampayan: pegged once the server has it, red when the review rejected
 * it, absent otherwise. `uploading` marks the papers still arriving.
 */
export function paperStates(
  app: Application,
  uploading: Record<string, boolean> = {},
) {
  return requiredTypes(app).map((type) => {
    if (uploading[type]) return 'up' as const;
    const document = documentFor(app, type);
    if (!document) return 'gone' as const;
    return document.review_status === 'rejected'
      ? ('bad' as const)
      : ('ok' as const);
  });
}

/** Where "Continue application" goes: details always exist once there is an application. */
export const nextStep = (app: Application) =>
  missingTypes(app).length > 0 ? 'documents' : 'review';

/** "free parcel credits", singular for one. Zero credits draws no ticket at all. */
export const creditNoun = (count: number, granted = false) =>
  copy(
    granted
      ? count === 1
        ? 'welcome parcel credit'
        : 'welcome parcel credits'
      : count === 1
        ? 'free parcel credit'
        : 'free parcel credits',
  );

/** "28 Sep, 10:30 AM", on the Philippine clock. */
export function stampTime(iso: string) {
  // Assembled from parts: en-GB writes "Sept" and "am", en-US puts the month first.
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${p.day} ${p.month}, ${p.hour}:${p.minute} ${p.dayPeriod}`;
}

/** What each setup row reads, from the saved settings only. Nothing unsaved is shown as set. */
export function setupValues(settings: Settings) {
  const open = settings.operating_hours.filter((d) => !d.is_closed);
  const first = open[0];
  const sameEveryDay =
    first &&
    open.every(
      (d) => d.opens_at === first.opens_at && d.closes_at === first.closes_at,
    );
  const methods = settings.payment_methods
    .filter((m) => m.is_enabled)
    .map((m) => methodName(m.method));
  return {
    hours:
      settings.operating_hours.length === 0
        ? copy('Not set')
        : !first
          ? copy('Closed every day')
          : sameEveryDay && first.opens_at && first.closes_at
            ? copy('{{opens}} to {{closes}}', {
                opens: clockTime(first.opens_at),
                closes: clockTime(first.closes_at),
              })
            : copy('Varies by day'),
    capacity:
      settings.max_parcel_capacity === 1
        ? copy('1 total space')
        : copy('{{count}} total spaces', {
            count: settings.max_parcel_capacity,
          }),
    payments: methods.length ? methods.join(', ') : copy('Not set'),
    fees: copy('Small {{small}}, Medium {{medium}}', {
      small: peso(settings.small_parcel_fee),
      medium: peso(settings.medium_parcel_fee),
    }),
    cod:
      [
        settings.deferred_cod_enabled && copy('Deferred COD'),
        settings.digital_cod_prefunding_enabled && copy('Prepay online'),
      ]
        .filter(Boolean)
        .join(', ') || copy('Off'),
  };
}

/** Setup is unfinished until the owner opens the store; until then shoppers cannot find it. */
export const needsSetup = (settings: Settings | undefined) =>
  !!settings && !settings.setup_completed_at;

/** The server opens a store only with at least one open pickup day saved. */
export const hasOpenDay = (settings: Settings) =>
  settings.operating_hours.some((d) => !d.is_closed);

export type SettingsBody = components['schemas']['UpdateStoreSettingsRequest'];
export type Day = SettingsBody['operating_hours'][number];
export type MethodSetting = SettingsBody['payment_methods'][number];
export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
export { methodName };

/** The seven ISO weekdays, Monday first; a day never saved is closed. Times trimmed to HH:MM. */
export const hoursFor = (settings: Settings): Day[] =>
  WEEKDAYS.map((_, i) => {
    const saved = settings.operating_hours.find((d) => d.weekday === i + 1);
    return saved && !saved.is_closed
      ? {
          weekday: i + 1,
          is_closed: false,
          opens_at: saved.opens_at?.slice(0, 5) ?? null,
          closes_at: saved.closes_at?.slice(0, 5) ?? null,
        }
      : { weekday: i + 1, is_closed: true, opens_at: null, closes_at: null };
  });

/** Cash always, then the e-wallets the owner has added, in the catalogue's order. */
export const methodsFor = (settings: Settings): MethodSetting[] =>
  PAYMENT_METHODS.flatMap((method) => {
    const saved = settings.payment_methods.find((m) => m.method === method);
    if (!saved && method !== 'cash') return [];
    return [
      {
        method,
        is_enabled: saved?.is_enabled ?? false,
        account_identifier: saved?.account_identifier ?? null,
        instructions: saved?.instructions ?? null,
      },
    ];
  });

/**
 * The settings PATCH is a full replace: every field, seven days, every method kept. Build it from the
 * saved settings so only `patch` changes and everything else (COD terms included) goes back as is.
 */
export function settingsBody(
  settings: Settings,
  patch: Partial<SettingsBody> = {},
): SettingsBody {
  return {
    small_parcel_fee: Number(settings.small_parcel_fee),
    medium_parcel_fee: Number(settings.medium_parcel_fee),
    max_parcel_capacity: settings.max_parcel_capacity,
    deferred_cod_enabled: settings.deferred_cod_enabled,
    max_deferred_cod_amount: Number(settings.max_deferred_cod_amount),
    deferred_cod_premium_rate: Number(settings.deferred_cod_premium_rate),
    digital_cod_prefunding_enabled: settings.digital_cod_prefunding_enabled,
    cod_conversion_enabled: settings.cod_conversion_enabled,
    cod_conversion_rate: Number(settings.cod_conversion_rate),
    max_digital_cod_amount: Number(settings.max_digital_cod_amount),
    mixed_cod_funding_enabled: settings.mixed_cod_funding_enabled,
    operating_hours: hoursFor(settings),
    payment_methods: methodsFor(settings),
    ...patch,
  };
}

/** A one-line summary in the store's voice: plain words, the key words, the rest, and a line under it. */
export type Summary = {
  lead: string;
  em?: string;
  after?: string;
  sub: string;
};

/** "Open 6 days a week / Closed Sunday", from which days are switched open (Monday first). */
export function weekLine(opens: boolean[]): Summary {
  const n = opens.filter(Boolean).length;
  const shut = WEEKDAYS.filter((_, i) => !opens[i]);
  if (n === 0)
    return {
      lead: copy('Closed every day'),
      sub: copy('Flip a day’s sign to Bukas to start'),
    };
  if (n === 7)
    return { lead: copy('Open every day'), sub: copy('No days off') };
  return {
    lead: copy('Open '),
    em: n === 1 ? copy('1 day') : copy('{{count}} days', { count: n }),
    after: copy(' a week'),
    sub:
      shut.length > 2
        ? copy('Closed {{count}} days', { count: shut.length })
        : copy('Closed {{days}}', {
            days: shut.map((d) => copy(d)).join(copy(' and ')),
          }),
  };
}

/** "Shoppers can pay you 2 ways / Cash and GCash", from the methods switched on. */
export function paySummary(names: string[]): Summary {
  if (names.length === 0)
    return {
      lead: copy('No way to pay yet'),
      sub: copy('Turn on at least one'),
    };
  return {
    lead: copy('Shoppers can pay you '),
    em:
      names.length === 1
        ? copy('1 way')
        : copy('{{count}} ways', { count: names.length }),
    sub: names.join(copy(' and ')),
  };
}

/** "You offer both COD services", from the two COD switches. */
export function codSummary(deferred: boolean, prepay: boolean): Summary {
  if (!deferred && !prepay)
    return {
      lead: copy('COD is '),
      em: copy('off'),
      sub: copy('Shoppers pay COD to the courier themselves'),
    };
  if (deferred && prepay)
    return {
      lead: copy('You offer '),
      em: copy('both'),
      after: copy(' COD services'),
      sub: copy('Deferred COD and Prepay online'),
    };
  return {
    lead: copy('You offer '),
    em: '1',
    after: copy(' COD service'),
    sub: deferred ? copy('Deferred COD') : copy('Prepay online'),
  };
}
