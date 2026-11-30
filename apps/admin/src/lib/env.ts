/** VITE_API_BASE_URL must be absolute and end in /api/v1: the browser calls the API directly (KNOWN-PROBLEMS P4). */
export function apiBaseUrl(): string {
  const url = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (!url || !/^https?:\/\/[^/]+.*\/api\/v1\/?$/.test(url)) {
    throw new Error(
      'VITE_API_BASE_URL must be an absolute URL ending in /api/v1 (see apps/admin/.env.example).',
    );
  }
  return url.replace(/\/$/, '');
}
