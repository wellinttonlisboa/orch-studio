export function serviceWorkerSupported(): boolean {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator;
}

export type SwUpdateCallbacks = {
  onWaiting: () => void;
  onActivated?: () => void;
};

/** Registers /sw.js in production; invokes callback when a new worker is waiting. */
export async function registerAppServiceWorker(
  callbacks: SwUpdateCallbacks,
): Promise<ServiceWorkerRegistration | null> {
  if (!serviceWorkerSupported()) return null;
  if (import.meta.env.DEV) return null;

  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

  if (registration.waiting) callbacks.onWaiting();

  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    if (!installing) return;
    installing.addEventListener("statechange", () => {
      if (installing.state === "installed" && navigator.serviceWorker.controller) {
        callbacks.onWaiting();
      }
    });
  });

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    callbacks.onActivated?.();
    window.location.reload();
  });

  return registration;
}

export function applyWaitingServiceWorker(registration: ServiceWorkerRegistration | null): void {
  const waiting = registration?.waiting;
  if (!waiting) return;
  waiting.postMessage({ type: "SKIP_WAITING" });
}
