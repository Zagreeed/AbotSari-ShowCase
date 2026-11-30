/**
 * Verify-otp answers every failure as a 422 on `otp`, told apart only by its wording
 * (AdminAuthenticationService::verify). These strings must match the backend exactly;
 * tests/Feature/Api/AdminOverviewDataTest.php fails if the backend wording changes.
 */
export const CHALLENGE_EXPIRED =
  'This administrator login challenge is invalid or expired.';
export const CHALLENGE_OTHER_ADDRESS =
  'This administrator login challenge cannot be used from this address.';
export const CODE_INVALID = 'The administrator login code is invalid.';

export type VerifyFailure = 'expired' | 'other-address' | 'invalid';

/** Which way forward a verify 422 leaves: start again, or try another code. */
export function classifyVerifyError(
  message: string | undefined,
): VerifyFailure {
  if (message === CHALLENGE_EXPIRED) return 'expired';
  if (message === CHALLENGE_OTHER_ADDRESS) return 'other-address';
  return 'invalid';
}
