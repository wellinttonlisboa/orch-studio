export const PWA_DISMISS_KEY = "orch:pwa-install-dismissed";

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // @ts-expect-error legacy iOS
    window.navigator.standalone === true
  );
}

export function isIosSafari(
  nav: Pick<Navigator, "userAgent"> = typeof navigator !== "undefined" ? navigator : { userAgent: "" },
): boolean {
  const ua = nav.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua);
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return ios && safari;
}

export function readInstallDismissed(
  storage: Storage | null = typeof localStorage === "undefined" ? null : localStorage,
): boolean {
  try {
    return storage?.getItem(PWA_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissInstallHint(
  storage: Storage | null = typeof localStorage === "undefined" ? null : localStorage,
): void {
  try {
    storage?.setItem(PWA_DISMISS_KEY, "1");
  } catch {
    /* per-tab private mode */
  }
}

export type InstallHintMode = "android" | "ios" | null;

export function resolveInstallHintMode(opts: {
  dismissed: boolean;
  standalone: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
  ios: boolean;
}): InstallHintMode {
  if (opts.dismissed || opts.standalone) return null;
  if (opts.deferredPrompt) return "android";
  if (opts.ios) return "ios";
  return null;
}
