import { redirect, type ParsedLocation } from '@tanstack/react-router';

import { getSession } from './token';

/** No live token (or one past expires_at) means sign in first (KNOWN-PROBLEMS P2). */
export function requireSession({ location }: { location: ParsedLocation }) {
  if (!getSession()) {
    throw redirect({
      to: '/login',
      search: { redirect: location.href },
      replace: true,
    });
  }
}
