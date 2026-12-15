/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { isOrchDesktopShell, notifyDesktopHandoff } from "../src/ui/splash/desktop-handoff.ts";

describe("desktop handoff", () => {
  afterEach(() => {
    delete window.__ORCH_DESKTOP__;
    delete window.webkit;
  });

  it("detects the macOS shell flag", () => {
    expect(isOrchDesktopShell()).toBe(false);
    window.__ORCH_DESKTOP__ = true;
    expect(isOrchDesktopShell()).toBe(true);
  });

  it("posts handoff messages only in the native shell", () => {
    const postMessage = vi.fn();
    window.__ORCH_DESKTOP__ = true;
    window.webkit = { messageHandlers: { orchDesktop: { postMessage } } };
    notifyDesktopHandoff("app-ready");
    expect(postMessage).toHaveBeenCalledWith({ type: "app-ready" });
    postMessage.mockClear();
    notifyDesktopHandoff("web-ui-shown");
    expect(postMessage).toHaveBeenCalledWith({ type: "web-ui-shown" });
    postMessage.mockClear();
    delete window.__ORCH_DESKTOP__;
    notifyDesktopHandoff("splash-visible");
    expect(postMessage).not.toHaveBeenCalled();
  });
});
