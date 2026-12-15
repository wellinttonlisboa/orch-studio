/** @vitest-environment jsdom */
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SplashScreen } from "../src/ui/pages/SplashScreen.tsx";
import {
  clearDesktopBootFlag,
  installDesktopBootFromUrl,
  isOrchDesktopShell,
  notifyDesktopHandoff,
  notifyDesktopSplashStep,
  resetDesktopSplashMirror,
} from "../src/ui/splash/desktop-handoff.ts";

describe("desktop handoff", () => {
  afterEach(() => {
    delete window.__ORCH_DESKTOP__;
    delete window.__ORCH_DESKTOP_BOOT__;
    delete window.webkit;
  });

  it("enables boot handoff from orch_desktop_boot on the studio URL", () => {
    window.__ORCH_DESKTOP__ = true;
    window.history.replaceState({}, "", "/?orch_desktop_boot=1#token=abc");
    installDesktopBootFromUrl();
    expect(window.__ORCH_DESKTOP_BOOT__).toBe(true);
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#token=abc");
  });

  it("detects the macOS shell flag", () => {
    expect(isOrchDesktopShell()).toBe(false);
    window.__ORCH_DESKTOP__ = true;
    expect(isOrchDesktopShell()).toBe(true);
  });

  it("defers native fade until the web boot splash reaches the orch serve step", () => {
    const postMessage = vi.fn();
    window.__ORCH_DESKTOP__ = true;
    window.webkit = { messageHandlers: { orchDesktop: { postMessage } } };
    const view = render(
      <SplashScreen mode="booting" stepIndex={0} version="" reducedMotion replayKey={1} revealDelayMs={0} />,
    );
    expect(postMessage).not.toHaveBeenCalled();
    view.rerender(
      <SplashScreen mode="booting" stepIndex={1} version="" reducedMotion replayKey={1} revealDelayMs={0} />,
    );
    expect(postMessage).toHaveBeenCalledWith({ type: "splash-visible" });
  });

  it("does not mirror bootstrap steps backwards onto the native overlay", () => {
    const postMessage = vi.fn();
    window.__ORCH_DESKTOP__ = true;
    window.__ORCH_DESKTOP_BOOT__ = true;
    window.webkit = { messageHandlers: { orchDesktop: { postMessage } } };
    resetDesktopSplashMirror();
    notifyDesktopSplashStep(1);
    notifyDesktopSplashStep(0);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ type: "splash-progress", stepIndex: 1 });
    notifyDesktopSplashStep(2);
    expect(postMessage).toHaveBeenLastCalledWith({ type: "splash-progress", stepIndex: 2 });
  });

  it("mirrors bootstrap steps to the native overlay only during boot handoff", () => {
    const postMessage = vi.fn();
    window.__ORCH_DESKTOP__ = true;
    window.__ORCH_DESKTOP_BOOT__ = true;
    window.webkit = { messageHandlers: { orchDesktop: { postMessage } } };
    notifyDesktopSplashStep(2);
    expect(postMessage).toHaveBeenCalledWith({ type: "splash-progress", stepIndex: 2 });
    postMessage.mockClear();
    window.__ORCH_DESKTOP_BOOT__ = false;
    notifyDesktopSplashStep(2);
    expect(postMessage).not.toHaveBeenCalled();
    clearDesktopBootFlag();
    expect(window.__ORCH_DESKTOP_BOOT__).toBe(false);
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
