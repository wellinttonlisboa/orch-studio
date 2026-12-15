/** Signals from the web boot layer to the macOS WKWebView shell (native startup splash). */
declare global {
  interface Window {
    __ORCH_DESKTOP__?: boolean;
    webkit?: {
      messageHandlers?: {
        orchDesktop?: { postMessage: (body: { type: string }) => void };
      };
    };
  }
}

export function isOrchDesktopShell(): boolean {
  return typeof window !== "undefined" && window.__ORCH_DESKTOP__ === true;
}

export function notifyDesktopHandoff(type: "splash-visible" | "app-ready"): void {
  if (!isOrchDesktopShell()) return;
  window.webkit?.messageHandlers?.orchDesktop?.postMessage({ type });
}
