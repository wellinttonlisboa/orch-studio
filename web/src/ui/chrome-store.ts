import { create } from "zustand";
import type { SettingsSection } from "./pages/settings/index.ts";

type ChromeState = {
  palette: boolean;
  settings: SettingsSection | null;
  about: boolean;
  updateOpen: boolean;
  pairingOpen: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
  openSettings: (section?: SettingsSection) => void;
  closeSettings: () => void;
  openAbout: () => void;
  closeAbout: () => void;
  openUpdate: () => void;
  closeUpdate: () => void;
  openPairing: () => void;
  closePairing: () => void;
};

export const useChromeStore = create<ChromeState>((set) => ({
  palette: false,
  settings: null,
  about: false,
  updateOpen: false,
  pairingOpen: false,
  openPalette: () => set({ palette: true }),
  closePalette: () => set({ palette: false }),
  togglePalette: () => set((s) => ({ palette: !s.palette })),
  openSettings: (section) => set({ settings: section ?? "profile" }),
  closeSettings: () => set({ settings: null }),
  openAbout: () => set({ about: true }),
  closeAbout: () => set({ about: false }),
  openUpdate: () => set({ updateOpen: true }),
  closeUpdate: () => set({ updateOpen: false }),
  openPairing: () => set({ pairingOpen: true }),
  closePairing: () => set({ pairingOpen: false }),
}));
