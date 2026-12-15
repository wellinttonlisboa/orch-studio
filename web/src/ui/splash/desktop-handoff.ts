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

export function isOrchDesktopShell(): boolean {
  return typeof window !== "undefined" && window.__ORCH_DESKTOP__ === true;
}

function isDesktopBootSplash(): boolean {
  return isOrchDesktopShell() && window.__ORCH_DESKTOP_BOOT__ === true;
}

/** `web-ui-shown`: any non–boot-splash screen (pairing, shell, etc.) — hide the native overlay immediately. */
export function notifyDesktopHandoff(type: "splash-visible" | "app-ready" | "web-ui-shown"): void {
  if (!isOrchDesktopShell()) return;
  window.webkit?.messageHandlers?.orchDesktop?.postMessage({ type });
}

/** While the native overlay is still visible, mirror web bootstrap steps onto it. */
export function notifyDesktopSplashStep(stepIndex: number): void {
  if (!isDesktopBootSplash()) return;
  window.webkit?.messageHandlers?.orchDesktop?.postMessage({ type: "splash-progress", stepIndex });
}