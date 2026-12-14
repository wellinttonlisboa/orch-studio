export function serviceWorkerSupported(): boolean {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator;
}

export type SwUpdateCallbacks = {
  onWaiting: () => void;
  onActivated?: () => void;
};

type ControllerChangeHandler = () => void;

/** Reload only when a previous worker already controlled the page (not the first claim). */
export function createControllerChangeHandler(options: {
  hadController: boolean;
  reload: () => void;
  onActivated?: () => void;
}): ControllerChangeHandler {
  let refreshing = false;
  return () => {
    if (refreshing) return;
    if (!options.hadController) return;
    refreshing = true;
    options.onActivated?.();
    options.reload();
  };
}

/** Registers /sw.js in production; invokes callback when a new worker is waiting. */
export async function registerAppServiceWorker(
  callbacks: SwUpdateCallbacks,
): Promise<ServiceWorkerRegistration | null> {
  if (!serviceWorkerSupported()) return null;
  if (import.meta.env.DEV) return null;

  const hadController = !!navigator.serviceWorker.controller;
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

  navigator.serviceWorker.addEventListener(
    "controllerchange",
    createControllerChangeHandler({
      hadController,
      reload: () => window.location.reload(),
      onActivated: callbacks.onActivated,
    }),
  );

  return registration;
}

export function applyWaitingServiceWorker(registration: ServiceWorkerRegistration | null): void {
  const waiting = registration?.waiting;
  if (!waiting) return;
  waiting.postMessage({ type: "SKIP_WAITING" });
}
