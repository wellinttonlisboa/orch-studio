/** Signals from the web boot layer to the macOS WKWebView shell (native startup splash). */
declare global {
  interface Window {
    __ORCH_DESKTOP__?: boolean;
    /** True only while the native startup overlay is up for this navigation (initial launch or server restart). */
    __ORCH_DESKTOP_BOOT__?: boolean;
    webkit?: {
      messageHandlers?: {
        orchDesktop?: { postMessage: (body: Record<string, unknown>) => void };
      };
    };
  }
}

const DESKTOP_BOOT_QUERY = "orch_desktop_boot";

export function isOrchDesktopShell(): boolean {
  return typeof window !== "undefined" && window.__ORCH_DESKTOP__ === true;
}

function isDesktopBootSplash(): boolean {
  return isOrchDesktopShell() && window.__ORCH_DESKTOP_BOOT__ === true;
}

/** Read `orch_desktop_boot=1` on the studio URL (set by the macOS shell) before React boots. */
export function installDesktopBootFromUrl(): void {
  if (!isOrchDesktopShell() || typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  if (params.get(DESKTOP_BOOT_QUERY) !== "1") return;
  window.__ORCH_DESKTOP_BOOT__ = true;
  params.delete(DESKTOP_BOOT_QUERY);
  const query = params.toString();
  const next = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", next);
}

/** `web-ui-shown`: any non–boot-splash screen (pairing, shell, etc.) — hide the native overlay immediately. */
export function notifyDesktopHandoff(type: "splash-visible" | "app-ready" | "web-ui-shown"): void {
  if (!isOrchDesktopShell()) return;
  window.webkit?.messageHandlers?.orchDesktop?.postMessage({ type });
}

let mirroredSplashStep = -1;

export function resetDesktopSplashMirror(): void {
  mirroredSplashStep = -1;
}

/** Clears the boot handoff flag (same as the macOS shell after the native overlay hides). */
export function clearDesktopBootFlag(): void {
  if (typeof window !== "undefined") window.__ORCH_DESKTOP_BOOT__ = false;
}

/** While the native overlay is still visible, mirror web bootstrap steps onto it (never move backwards). */
export function notifyDesktopSplashStep(stepIndex: number): void {
  if (!isDesktopBootSplash()) return;
  if (stepIndex < mirroredSplashStep) return;
  mirroredSplashStep = stepIndex;
  window.webkit?.messageHandlers?.orchDesktop?.postMessage({ type: "splash-progress", stepIndex });
}
