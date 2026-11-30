import {
  Text as NativeText,
  type TextLayoutEventData,
  type TextProps,
} from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Reports a word this text had to break in half.
 *
 * React Native does not shrink a word that is wider than its column — it breaks it, so
 * "Received" renders as "Receive" over "d". Static measurement catches that for strings we
 * wrote down; this catches the rest, on the device, at the size and language it actually
 * rendered at. Development only, and silent where the platform does not report line text.
 */
const reported = new Set<string>();
function reportMidWordBreak(lines: TextLayoutEventData['lines']) {
  for (let i = 0; i < lines.length - 1; i += 1) {
    const current = lines[i]?.text;
    const next = lines[i + 1]?.text;
    if (typeof current !== 'string' || typeof next !== 'string') return;
    // A break React Native was allowed to make leaves whitespace or a hyphen behind it, or puts
    // the hyphen first on the next line ("Mang Orange" over "-Mango").
    if (/[\s–-]$/.test(current) || /^[\s–-]/.test(next)) continue;
    if (!current.trim() || !next.trim()) continue;
    const whole = lines.map((line) => line.text).join('');
    if (reported.has(whole)) return;
    reported.add(whole);
    console.error(
      `[app-text] "${current.trim()}" and "${next.trim()}" are one word broken across two lines. ` +
        `Its column is narrower than the word. Full text: ${JSON.stringify(whole)}`,
    );
    return;
  }
}

export function Text({
  children,
  translate = true,
  onTextLayout,
  ...props
}: TextProps & { translate?: boolean }) {
  const { t } = useTranslation('ui');
  return (
    <NativeText
      {...props}
      onTextLayout={
        __DEV__ || onTextLayout
          ? (event) => {
              if (__DEV__) reportMidWordBreak(event.nativeEvent.lines);
              onTextLayout?.(event);
            }
          : undefined
      }
    >
      {translate && typeof children === 'string'
        ? t(children, {
            keySeparator: false,
            nsSeparator: false,
            defaultValue: children,
          })
        : children}
    </NativeText>
  );
}
