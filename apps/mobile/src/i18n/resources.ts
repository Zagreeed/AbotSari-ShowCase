import ui from './ui.en.json';
export const resources = {
  en: {
    ui,
    translation: {
      welcome: {
        title: 'Pickup made neighborly.',
        description:
          'Choose a nearby sari-sari store for parcel pickup, or help your neighborhood as a Store Owner.',
        continueShopper: 'Continue as Online Shopper',
        registerOwner: 'Register as Store Owner',
        login: 'Log in',
      },
      auth: {
        email: 'Email address',
        password: 'Password',
        firstName: 'First name',
        lastName: 'Last name',
        mobileNumber: 'Mobile number',
        passwordConfirmation: 'Confirm password',
        consent: 'I agree to the Terms and Privacy Policy.',
      },
    },
  },
} as const;

export type SupportedLanguage = keyof typeof resources;

export function resolveSupportedLanguage(
  languageCode: string | null | undefined,
): SupportedLanguage {
  return languageCode === 'en' ? 'en' : 'en';
}
