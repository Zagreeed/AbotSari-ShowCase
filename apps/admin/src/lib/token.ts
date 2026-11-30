/**
 * The admin bearer token (KNOWN-PROBLEMS P1, P2). It lives in module memory, mirrored to
 * sessionStorage so a refresh survives and closing the tab ends it. Never localStorage, cookies,
 * the URL or a log line. Everything else reads it through this module.
 */
const KEY = 'abotsari.admin.session';

export type Session = { token: string; expiresAt: string };

let current: Session | null = null;
let loaded = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let onExpire: (() => void) | undefined;

function read(): Session | null {
  if (!loaded) {
    loaded = true;
    try {
      const raw = sessionStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as Partial<Session>) : null;
      current =
        parsed?.token && parsed.expiresAt
          ? { token: parsed.token, expiresAt: parsed.expiresAt }
          : null;
    } catch {
      current = null;
    }
    schedule();
  }
  return current;
}

const expired = (session: Session) =>
  !(Date.parse(session.expiresAt) > Date.now());

function schedule() {
  clearTimeout(timer);
  if (!current) return;
  // setTimeout caps at ~24.8 days; an admin token lasts 8 hours.
  timer = setTimeout(
    () => {
      clearSession();
      onExpire?.();
    },
    Math.max(0, Date.parse(current.expiresAt) - Date.now()),
  );
}

/** The live session, or null when there is none or its expires_at has passed. */
export function getSession(): Session | null {
  const session = read();
  return session && !expired(session) ? session : null;
}

export const getToken = () => getSession()?.token ?? null;

export function setSession(session: Session) {
  loaded = true;
  current = session;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // Storage blocked: the session still works until this tab reloads.
  }
  schedule();
}

export function clearSession() {
  loaded = true;
  current = null;
  clearTimeout(timer);
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nothing stored
  }
}

/** Called once, when the token reaches its expires_at while the console is open. */
export function onSessionExpire(listener: () => void) {
  onExpire = listener;
}
