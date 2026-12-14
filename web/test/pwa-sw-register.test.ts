import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyWaitingServiceWorker,
  createControllerChangeHandler,
  registerAppServiceWorker,
  serviceWorkerSupported,
} from "../src/pwa/sw-register.ts";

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

  it("does not reload on the first controller claim", () => {
    const reload = vi.fn();
    const onActivated = vi.fn();
    const handler = createControllerChangeHandler({ hadController: false, reload, onActivated });
    handler();
    handler();
    expect(reload).not.toHaveBeenCalled();
    expect(onActivated).not.toHaveBeenCalled();
  });

  it("reloads once when a prior controller existed", () => {
    const reload = vi.fn();
    const onActivated = vi.fn();
    const handler = createControllerChangeHandler({ hadController: true, reload, onActivated });
    handler();
    handler();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(onActivated).toHaveBeenCalledTimes(1);
  });

  it("posts SKIP_WAITING to waiting worker", () => {
    const postMessage = vi.fn();
    applyWaitingServiceWorker({ waiting: { postMessage } } as unknown as ServiceWorkerRegistration);
    expect(postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    applyWaitingServiceWorker(null);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });
});
