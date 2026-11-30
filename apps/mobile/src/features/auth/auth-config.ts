import type { AuthActor } from './auth-types';
export const authActorConfig = {
  shopper: {
    actor: 'shopper',
    shortLabel: 'Online Shopper',
    signInTitle: 'Welcome back, shopper',
    signInDescription: 'Sign in to your shopper account.',
    signUpTitle: 'Create your shopper account',
    signUpDescription: 'Create an account for neighborhood parcel pickup.',
    signInCta: 'Sign in',
    signUpCta: 'Create shopper account',
    registrationLink: 'Create shopper account',
    trustNote: 'Email verification confirms your email address.',
    divider: 'New to AbotSari?',
    terms:
      'I agree to the Terms and Privacy Policy. Email verification is required.',
    verifyDescription:
      'Enter the six-digit code we sent to finish creating your pickup account.',
    roleMismatch:
      'This is a Store Owner account. Go back and choose Store Owner to sign in.',
  },
  'store-owner': {
    actor: 'store-owner',
    shortLabel: 'Store Owner',
    signInTitle: 'Welcome, store owner',
    signInDescription: 'Sign in to your owner account.',
    signUpTitle: 'Create your store owner account',
    signUpDescription:
      'Create your owner account. You’ll set up your store next.',
    signInCta: 'Sign in',
    signUpCta: 'Create owner account',
    registrationLink: 'Create owner account',
    trustNote: 'Email verification confirms your email, not store approval.',
    divider: 'Want to partner with AbotSari?',
    terms:
      'I agree to the Store Partner Terms and Privacy Policy. Email verification is required.',
    verifyDescription:
      'Enter the six-digit code we sent to finish creating your owner account.',
    roleMismatch:
      'This is an Online Shopper account. Go back and choose Online Shopper to sign in.',
  },
} as const;
/** `Password::defaults()` on the backend: min 8, letters, numbers (and not a known leak). */
export const PASSWORD_RULE = 'At least 8 characters, with letters and numbers.';
export function isAuthActor(
  value: string | string[] | undefined,
): value is AuthActor {
  return value === 'shopper' || value === 'store-owner';
}
export function actorFromRole(role: string): AuthActor {
  if (role === 'shopper') return 'shopper';
  if (role === 'store_owner') return 'store-owner';
  throw new Error('This account cannot use the mobile app.');
}
