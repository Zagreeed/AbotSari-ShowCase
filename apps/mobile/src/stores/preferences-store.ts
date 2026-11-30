import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type PreferredActor = 'shopper' | 'store_owner' | null;

type PreferencesState = {
  preferredActor: PreferredActor;
  setPreferredActor: (actor: PreferredActor) => void;
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      preferredActor: null,
      setPreferredActor: (preferredActor) => set({ preferredActor }),
    }),
    {
      name: 'abotsari.preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ preferredActor }) => ({ preferredActor }),
    },
  ),
);
