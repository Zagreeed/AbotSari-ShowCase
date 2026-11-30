import { MoonIcon, SunIcon } from '@phosphor-icons/react';
import { Switch } from 'react-aria-components';

import { useTheme, useThemeChoice } from '@/lib/theme';

/** Light or dark, beside the logo. On means dark; the thumb carries the theme that is showing. */
export function ThemeSwitch() {
  const theme = useTheme();
  const setChoice = useThemeChoice((state) => state.setChoice);
  const dark = theme === 'dark';

  return (
    <Switch
      className="theme-switch"
      isSelected={dark}
      onChange={(on) => setChoice(on ? 'dark' : 'light')}
      aria-label="Dark mode"
    >
      <span className="track" aria-hidden="true">
        <SunIcon size={14} weight="bold" />
        <MoonIcon size={14} weight="bold" />
        <span className="thumb">
          {dark ? (
            <MoonIcon size={14} weight="fill" />
          ) : (
            <SunIcon size={14} weight="fill" />
          )}
        </span>
      </span>
    </Switch>
  );
}
