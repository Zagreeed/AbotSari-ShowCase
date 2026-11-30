import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Density = 'compact' | 'comfortable';

/** Table row density, kept in localStorage (TECH-STACK: one of the few prefs allowed to persist). */
export const useDensity = create<{
  density: Density;
  setDensity: (density: Density) => void;
}>()(
  persist(
    (set) => ({
      density: 'compact',
      setDensity: (density) => set({ density }),
    }),
    {
      name: 'abotsari.admin.density',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
