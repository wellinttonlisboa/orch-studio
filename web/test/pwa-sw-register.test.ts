import { afterEach, describe, expect, it, vi } from "vitest";
import { applyWaitingServiceWorker, registerAppServiceWorker, serviceWorkerSupported } from "../src/pwa/sw-register.ts";

describe("service worker registration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reports support from navigator", () => {
    vi.stubGlobal("navigator", { serviceWorker: {} });
    expect(serviceWorkerSupported()).toBe(true);
    vi.stubGlobal("navigator", {});
    expect(serviceWorkerSupported()).toBe(false);
  });

  it("skips registration in dev", async () => {
    vi.stubGlobal("navigator", {
      serviceWorker: { register: vi.fn() },
    });
    const reg = await registerAppServiceWorker({ onWaiting: vi.fn() });
    expect(reg).toBeNull();
    expect(navigator.serviceWorker.register).not.toHaveBeenCalled();
  });

  it("posts SKIP_WAITING to waiting worker", () => {
    const postMessage = vi.fn();
    applyWaitingServiceWorker({ waiting: { postMessage } } as unknown as ServiceWorkerRegistration);
    expect(postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    applyWaitingServiceWorker(null);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });
});
