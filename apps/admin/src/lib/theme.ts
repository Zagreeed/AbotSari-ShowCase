import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * The console theme. Until the admin flips the switch it follows the system; after that the
 * choice is kept in localStorage (TECH-STACK: theme is one of the few prefs allowed to persist).
 */
export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const useThemeChoice = create<{
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}>()(
  persist(
    (set) => ({ choice: 'system', setChoice: (choice) => set({ choice }) }),
    {
      name: 'abotsari.admin.theme',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

const media =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

const systemTheme = (): Theme => (media?.matches ? 'dark' : 'light');

export const resolveTheme = (choice: ThemeChoice): Theme =>
  choice === 'system' ? systemTheme() : choice;

const apply = () =>
  document.documentElement.setAttribute(
    'data-theme',
    resolveTheme(useThemeChoice.getState().choice),
  );

/** Called once at boot, before the first render: paints the right theme and keeps it in sync. */
export function startTheme() {
  apply();
  useThemeChoice.subscribe(apply);
  media?.addEventListener('change', apply);
}

/** The theme on screen right now: the saved choice, or the system's when there is none. */
export function useTheme(): Theme {
  const choice = useThemeChoice((state) => state.choice);
  const system = useSyncExternalStore((notify) => {
    media?.addEventListener('change', notify);
    return () => media?.removeEventListener('change', notify);
  }, systemTheme);
  return choice === 'system' ? system : choice;
}
