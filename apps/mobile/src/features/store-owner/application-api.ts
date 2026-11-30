import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowCounterClockwise } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { copy } from '@/i18n/copy';
import { warn } from '@/stores/alert-store';
import { decide } from '@/stores/decision-store';
import { getApiClient, type components } from '@/lib/api-client';
import {
  asApiError,
  BookingApiError,
  result,
} from '@/features/booking/booking-api';
import { filePart } from '@/features/booking/booking-native';
import {
  settingsBody,
  type Application,
  type Settings,
  type SettingsBody,
} from './application';

export const APPLICATION_KEY = ['store-owner', 'application'];
const client = () => getApiClient();

/** The owner's application, or null when there is none yet (GET answers 404). */
export async function fetchApplication(): Promise<Application | null> {
  try {
    return (await result(client().GET('/store-owner/store-application'))).data;
  } catch (error) {
    if (error instanceof BookingApiError && error.status === 404) return null;
    throw error;
  }
}

export const useApplication = () =>
  useQuery({ queryKey: APPLICATION_KEY, queryFn: fetchApplication });

/** What approval would grant now. Read from /me because it must show before any application exists. */
export const useWelcomeCredits = () =>
  useQuery({
    queryKey: ['store-owner', 'me'],
    queryFn: () =>
      result(client().GET('/me')).then(
        (r) => r.data.store_owner_profile?.welcome_credits ?? null,
      ),
  });

const SETTINGS_KEY = ['store-owner', 'settings'];
const fetchSettings = () =>
  result(client().GET('/store-owner/store/settings')).then((r) => r.data);

export const useOwnerSettings = () =>
  useQuery({ queryKey: SETTINGS_KEY, queryFn: fetchSettings });

/** Fee ranges the pricing policy allows right now; the server re-checks them on save. */
export const usePricingPolicy = () =>
  useQuery({
    queryKey: ['pricing-policy'],
    queryFn: () => result(client().GET('/pricing-policy')).then((r) => r.data),
  });

export type SettingsOutcome =
  { ok: true; settings: Settings } | { ok: false; error: BookingApiError };

/**
 * Saves the full settings. Never retried here: an uncertain result re-reads the saved settings,
 * and only a re-read that matches what was sent counts as saved.
 */
export function useSaveSettings() {
  const queries = useQueryClient();
  return async function save(body: SettingsBody): Promise<SettingsOutcome> {
    const landed = (settings: Settings) => {
      queries.setQueryData(SETTINGS_KEY, settings);
      // Home's setup prompt and availability read these; let them refetch.
      void queries.invalidateQueries({ queryKey: ['store-owner'] });
      return { ok: true as const, settings };
    };
    try {
      return landed(
        (await result(client().PATCH('/store-owner/store/settings', { body })))
          .data,
      );
    } catch (caught) {
      const error = asApiError(caught);
      if (!error.uncertain) return { ok: false, error };
      const fresh = await fetchSettings().catch(() => undefined);
      if (fresh && JSON.stringify(settingsBody(fresh)) === JSON.stringify(body))
        return landed(fresh);
      return { ok: false, error };
    }
  };
}

/**
 * "Open my store": the server stamps setup as done, which is what puts the store on the shopper
 * map. Never retried here; an uncertain result re-reads the settings, which say whether it landed.
 */
export function useOpenStore() {
  const queries = useQueryClient();
  return async function open(): Promise<SettingsOutcome> {
    const landed = (settings: Settings) => {
      queries.setQueryData(SETTINGS_KEY, settings);
      void queries.invalidateQueries({ queryKey: ['store-owner'] });
      return { ok: true as const, settings };
    };
    try {
      return landed(
        (await result(client().POST('/store-owner/store/open'))).data,
      );
    } catch (caught) {
      const error = asApiError(caught);
      if (!error.uncertain) return { ok: false, error };
      const fresh = await fetchSettings().catch(() => undefined);
      if (fresh?.setup_completed_at) return landed(fresh);
      return { ok: false, error };
    }
  };
}

/** A fresh Idempotency-Key. Hold it for one intended write and reuse it when that write is retried. */
export const newKey = (scope: string) =>
  `owner-${scope}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

type Fields = components['schemas']['CreateStoreApplicationRequest'];
export type UploadFile = { uri: string; name: string; type: string };

export const applicationApi = {
  create: (body: Fields, key: string) =>
    result(
      client().POST('/store-owner/store-application', {
        params: { header: { 'Idempotency-Key': key } },
        body,
      }),
    ).then((r) => r.data),
  update: (body: Partial<Fields>) =>
    result(client().PATCH('/store-owner/store-application', { body })).then(
      (r) => r.data,
    ),
  upload: (documentType: string, file: UploadFile, key: string) =>
    result(
      client().POST('/store-owner/store-application/documents', {
        params: { header: { 'Idempotency-Key': key } },
        body: {
          document_type: documentType,
        } as components['schemas']['StoreDocumentRequest'],
        bodySerializer: () => {
          const form = new FormData();
          form.append('document_type', documentType);
          form.append('document', filePart(file), file.name);
          return form;
        },
      }),
    ).then((r) => r.data),
  remove: (document: number) =>
    result(
      client()
        .DELETE('/store-owner/store-application/documents/{document}', {
          params: { path: { document } },
        })
        // 204 carries no body; `result` reads an undefined body as a failure.
        .then((r) => (r.response.ok ? { ...r, data: null } : r)),
    ),
  submit: (key: string) =>
    result(
      client().POST('/store-owner/store-application/submit', {
        params: { header: { 'Idempotency-Key': key } },
      }),
    ).then((r) => r.data),
  withdraw: (key: string) =>
    result(
      client().POST('/store-owner/store-application/withdraw', {
        params: { header: { 'Idempotency-Key': key } },
      }),
    ).then((r) => r.data),
};

export type WriteOutcome =
  | { ok: true; application: Application | null }
  /**
   * `fresh` is the application re-read after a result the app could not confirm: the screen
   * decides from it whether the write landed. It is undefined when that re-read failed too.
   */
  | { ok: false; error: BookingApiError; fresh?: Application | null };

/**
 * Runs one application write. Never retried here: an uncertain result re-reads the application
 * before the screen lets the owner try again, so a write that did land is not sent twice.
 */
export function useApplicationWrite() {
  const queries = useQueryClient();
  return async function write(
    perform: () => Promise<Application | unknown>,
  ): Promise<WriteOutcome> {
    try {
      const value = await perform();
      if (value && typeof value === 'object' && 'allowed_actions' in value) {
        queries.setQueryData(APPLICATION_KEY, value);
        return { ok: true, application: value as Application };
      }
      const application = await queries.fetchQuery({
        queryKey: APPLICATION_KEY,
        queryFn: fetchApplication,
        staleTime: 0,
      });
      return { ok: true, application };
    } catch (caught) {
      const error = asApiError(caught);
      if (!error.uncertain) {
        // Refused because the application changed elsewhere (it already exists, or was submitted
        // from another device): re-read it so the screen follows the server, not its stale copy.
        if (error.status === 403 || error.status === 409)
          void queries.invalidateQueries({ queryKey: APPLICATION_KEY });
        return { ok: false, error };
      }
      const fresh = await queries
        .fetchQuery({
          queryKey: APPLICATION_KEY,
          queryFn: fetchApplication,
          staleTime: 0,
        })
        .catch(() => undefined);
      return { ok: false, error, fresh };
    }
  };
}

/** Owner copy for the application's business-rule codes; anything else keeps the server's message. */
const CODES: Record<string, string> = {
  STORE_APPLICATION_DOCUMENTS_INCOMPLETE:
    'Add every required document photo before you submit.',
  STORE_APPLICATION_EXISTS: 'You already have a store application.',
};
export const errorText = (error: BookingApiError) =>
  (error.code && CODES[error.code]) || error.message;

/**
 * Withdraw a submitted application back to draft, after the owner confirms. Home follows the
 * re-read application on its own, so success needs no navigation here.
 */
export function useWithdraw(app: Application) {
  const write = useApplicationWrite();
  const [busy, setBusy] = useState(false);
  // One key per intended withdraw, kept across a retry so it is not applied twice.
  const key = useRef(newKey('withdraw'));

  async function run() {
    setBusy(true);
    const outcome = await write(() => applicationApi.withdraw(key.current));
    setBusy(false);
    // An unconfirmed withdraw that the re-read shows back in draft did land.
    if (outcome.ok || outcome.fresh?.status === 'draft') {
      key.current = newKey('withdraw');
      return;
    }
    if (!outcome.error.uncertain) key.current = newKey('withdraw');
    warn(
      outcome.error.uncertain
        ? copy(
            'Your application may not have been withdrawn. Check your connection, then try again.',
          )
        : errorText(outcome.error),
      { sticky: true },
    );
  }

  return {
    busy,
    start: () =>
      decide({
        title: copy('Withdraw your application?'),
        message: copy(
          'It goes back to draft so you can edit it. You will need to submit it again for review.',
        ),
        record: app.name,
        icon: ArrowCounterClockwise,
        tone: 'neutral',
        confirmLabel: copy('Withdraw'),
        cancelLabel: copy('Keep in review'),
        onConfirm: () => void run(),
      }),
  };
}
