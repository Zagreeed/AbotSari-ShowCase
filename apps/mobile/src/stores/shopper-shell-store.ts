import { createRef } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

type ShopperShellState = {
  /** The floating nav's measured height; 0 until it has laid out once. */
  navHeight: number;
  /** Home hides the nav while a store sheet or the search panel owns the bottom of the screen. */
  homeNavHidden: boolean;
  /** Bumped when Home is pressed while Home is already showing: the map returns to its default. */
  homeReselects: number;
  /** Edit details just saved: the Profile shows its success line until it is left. */
  profileSaved: boolean;
  setProfileSaved: (saved: boolean) => void;
  setNavHeight: (height: number) => void;
  setHomeNavHidden: (hidden: boolean) => void;
  reselectHome: () => void;
};

/**
 * What the shopper's pages and the one nav bar drawn above them need to agree on. The bar lives in
 * the private layout rather than on each page, so it never moves while the pages cross-fade under
 * it — which means the pages can no longer measure it themselves. Not persisted: it is layout.
 */
export const useShopperShell = create<ShopperShellState>((set) => ({
  navHeight: 0,
  homeNavHidden: false,
  homeReselects: 0,
  profileSaved: false,
  setProfileSaved: (profileSaved) => set({ profileSaved }),
  setNavHeight: (navHeight) => set({ navHeight }),
  setHomeNavHidden: (homeNavHidden) => set({ homeNavHidden }),
  reselectHome: () =>
    set((state) => ({ homeReselects: state.homeReselects + 1 })),
}));

/** The Home destination, so the map can hand accessibility focus back to it after a sheet closes. */
export const homeTabRef = createRef<View>();
