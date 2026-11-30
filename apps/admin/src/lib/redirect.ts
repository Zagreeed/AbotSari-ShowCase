/** Only same-app paths: one leading slash, no scheme, no protocol-relative `//`, no backslash tricks. */
export function safeRedirect(path: unknown): string {
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('\\')
  )
    return '/';
  if (path.startsWith('/login')) return '/';
  return path;
}
