// Viewer preferences kept in the browser: interface language and code theme.
import { useSyncExternalStore } from "react";
import { lang, setLang, type Lang } from "./i18n/index.ts";

export type CodeTheme = "cursor-dark" | "github-dark" | "one-dark" | "monokai";
export const CODE_THEMES: { key: CodeTheme; label: string }[] = [
  { key: "cursor-dark", label: "Cursor Dark" },
  { key: "github-dark", label: "GitHub Dark" },
  { key: "one-dark", label: "One Dark Pro" },
  { key: "monokai", label: "Monokai" },
];
const THEME_KEY = "orch-studio-code-theme";
const APP_THEME_KEY = "orch-studio-app-theme";
export type AppTheme = "dark" | "light" | "system";

function storedAppTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(APP_THEME_KEY);
    if (saved === "dark" || saved === "light" || saved === "system") return saved;
  } catch {
    /* storage unavailable */
  }
  return "dark";
}

function resolveAppTheme(mode: AppTheme): "dark" | "light" {
  if (mode === "system" && typeof matchMedia !== "undefined") {
    return matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return mode === "light" ? "light" : "dark";
}

function applyAppTheme(mode: AppTheme) {
  if (typeof document === "undefined") return;
  const resolved = resolveAppTheme(mode);
  document.documentElement.dataset.theme = resolved;
}

function storedTheme(): CodeTheme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (CODE_THEMES.some((t) => t.key === saved)) return saved as CodeTheme;
  } catch {
    /* storage unavailable */
  }
  return "cursor-dark";
}

const AUTO_KEY = "orch-studio-auto-continue";
function storedAuto(): boolean {
  try {
    return localStorage.getItem(AUTO_KEY) !== "off";
  } catch {
    return true;
  }
}

const START_KEY = "orch-studio-start-on-create";
function storedStart(): boolean {
  try {
    return localStorage.getItem(START_KEY) !== "off";
  } catch {
    return true;
  }
}

type Prefs = {
  lang: Lang;
  codeTheme: CodeTheme;
  appTheme: AppTheme;
  autoContinue: boolean;
  startOnCreate: boolean;
};
let state: Prefs = {
  lang: lang(),
  codeTheme: storedTheme(),
  appTheme: storedAppTheme(),
  autoContinue: storedAuto(),
  startOnCreate: storedStart(),
};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function applyTheme(theme: CodeTheme) {
  if (typeof document !== "undefined") document.documentElement.dataset.codeTheme = theme;
}
applyTheme(state.codeTheme);
applyAppTheme(state.appTheme);
if (typeof matchMedia !== "undefined") {
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    if (state.appTheme === "system") applyAppTheme("system");
  });
}

export const prefs = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  setLang(next: Lang) {
    setLang(next);
    state = { ...state, lang: next };
    emit();
  },
  /** After an approval, the agents carry on by themselves (on) or wait for "Continue with the agents" (off). */
  setAutoContinue(on: boolean) {
    try {
      localStorage.setItem(AUTO_KEY, on ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
    state = { ...state, autoContinue: on };
    emit();
  },
  /** A new card starts its refinement right away (on) or waits for the developer to start it (off). */
  setStartOnCreate(on: boolean) {
    try {
      localStorage.setItem(START_KEY, on ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
    state = { ...state, startOnCreate: on };
    emit();
  },
  setAppTheme(next: AppTheme) {
    try {
      localStorage.setItem(APP_THEME_KEY, next);
    } catch {
      /* storage unavailable */
    }
    applyAppTheme(next);
    state = { ...state, appTheme: next };
    emit();
  },
  setCodeTheme(next: CodeTheme) {
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* storage unavailable */
    }
    applyTheme(next);
    state = { ...state, codeTheme: next };
    emit();
  },
};

export function usePrefs(): Prefs {
  return useSyncExternalStore(prefs.subscribe, prefs.get, prefs.get);
}
