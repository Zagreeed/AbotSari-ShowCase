import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { resolveSupportedLanguage, resources } from './resources';

const i18n = createInstance();
const deviceLanguage = resolveSupportedLanguage(getLocales()[0]?.languageCode);

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    compatibilityJSON: 'v4',
    fallbackLng: 'en',
    lng: deviceLanguage,
    resources,
    interpolation: { escapeValue: false },
  });
}

export { i18n };
