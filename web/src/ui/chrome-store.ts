import { create } from "zustand";
import type { SettingsSection } from "./pages/settings/index.ts";

type ChromeState = {
  palette: boolean;
  settings: SettingsSection | null;
  about: boolean;
  notificationsOpen: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
  openSettings: (section?: SettingsSection) => void;
  closeSettings: () => void;
  openAbout: () => void;
  closeAbout: () => void;
  setNotificationsOpen: (open: boolean) => void;
};

export const useChromeStore = create<ChromeState>((set) => ({
  palette: false,
  settings: null,
  about: false,
  notificationsOpen: false,
  openPalette: () => set({ palette: true }),
  closePalette: () => set({ palette: false }),
  togglePalette: () => set((s) => ({ palette: !s.palette })),
  openSettings: (section) => set({ settings: section ?? "profile" }),
  closeSettings: () => set({ settings: null }),
  openAbout: () => set({ about: true }),
  closeAbout: () => set({ about: false }),
  setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
}));
