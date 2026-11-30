import { i18n } from './index';
export function copy(
  message: string,
  values: Record<string, string | number> = {},
): string {
  return i18n.t(message, {
    ns: 'ui',
    keySeparator: false,
    nsSeparator: false,
    defaultValue: message,
    ...values,
  });
}
