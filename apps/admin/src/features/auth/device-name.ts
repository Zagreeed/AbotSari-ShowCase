/** The token's name in personal_access_tokens: "AbotSari Admin (Chrome)". Max 100 characters (VerifyAdminOtpRequest). */
export function deviceName(userAgent = navigator.userAgent): string {
  const browser =
    [
      ['Edg/', 'Edge'],
      ['OPR/', 'Opera'],
      ['Firefox/', 'Firefox'],
      ['Chrome/', 'Chrome'],
      ['Safari/', 'Safari'],
    ].find(([token]) => userAgent.includes(token!))?.[1] ?? 'browser';
  return `AbotSari Admin (${browser})`.slice(0, 100);
}
