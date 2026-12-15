import { isOrchDesktopShell } from "./desktop-handoff.ts";

export type SplashStepKey = "token" | "server" | "projects" | "profile" | "doctor";

export type SplashStep = {
  key: SplashStepKey;
  title: string;
  detail: string;
};

export const SPLASH_STEPS: SplashStep[] = [
  {
    key: "token",
    title: "ui.splash.step.read.session.key",
    detail: "ui.splash.step.read.session.key.detail",
  },
  {
    key: "server",
    title: "ui.splash.step.connect.orch.serve",
    detail: "ui.splash.step.connect.detail",
  },
  {
    key: "projects",
    title: "ui.loading.your.projects",
    detail: "ui.splash.step.load.projects.detail",
  },
  {
    key: "profile",
    title: "ui.splash.step.read.profile",
    detail: "ui.splash.step.read.profile.detail",
  },
  {
    key: "doctor",
    title: "ui.splash.step.check.doctor",
    detail: "ui.splash.step.check.doctor.detail",
  },
];

/** The splash stays invisible this long while booting, so a fast boot goes straight to the app without a flash. */
export const SPLASH_REVEAL_DELAY_MS = 300;

/** In the macOS shell the native overlay covers boot until the web splash paints; skip the reveal delay there. */
export const SPLASH_REVEAL_DELAY_DESKTOP_MS = 0;

/** Anti-flash delay for browser tabs; on desktop, skip only during the native-overlay boot handoff. */
export function splashRevealDelayMs(): number {
  if (!isOrchDesktopShell()) return SPLASH_REVEAL_DELAY_MS;
  return typeof window !== "undefined" && window.__ORCH_DESKTOP_BOOT__ === true
    ? SPLASH_REVEAL_DELAY_DESKTOP_MS
    : SPLASH_REVEAL_DELAY_MS;
}

/** One step taking this long switches the status line to the "taking longer than usual" message. */
export const SPLASH_SLOW_AFTER_MS = 8000;
