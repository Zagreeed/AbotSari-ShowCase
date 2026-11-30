import { resolveSupportedLanguage, resources } from '@/i18n/resources';

describe('localization', () => {
  it('uses English and falls back to English for unsupported locales', () => {
    expect(resolveSupportedLanguage('en')).toBe('en');
    expect(resolveSupportedLanguage('fil')).toBe('en');
    expect(resources.en.translation.welcome.continueShopper).toBe(
      'Continue as Online Shopper',
    );
  });
});
