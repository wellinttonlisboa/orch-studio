import { describe, expect, it } from "vitest";
import {
  dismissInstallHint,
  isIosSafari,
  PWA_DISMISS_KEY,
  readInstallDismissed,
  resolveInstallHintMode,
} from "../src/pwa/install-hint.ts";

describe("PWA install hint", () => {
  it("shows Android hint when beforeinstallprompt is available", () => {
    expect(
      resolveInstallHintMode({
        dismissed: false,
        standalone: false,
        deferredPrompt: {} as Event & { prompt: () => Promise<void> },
        ios: false,
      }),
    ).toBe("android");
  });

  it("shows iOS guidance on Safari", () => {
    expect(
      resolveInstallHintMode({
        dismissed: false,
        standalone: false,
        deferredPrompt: null,
        ios: true,
      }),
    ).toBe("ios");
  });

  it("hides after dismiss or standalone", () => {
    expect(
      resolveInstallHintMode({
        dismissed: true,
        standalone: false,
        deferredPrompt: {} as Event & { prompt: () => Promise<void> },
        ios: true,
      }),
    ).toBeNull();
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    } as Storage;
    dismissInstallHint(storage);
    expect(store.get(PWA_DISMISS_KEY)).toBe("1");
    expect(readInstallDismissed(storage)).toBe(true);
  });

  it("detects iOS Safari user agent", () => {
    const ua =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    expect(isIosSafari({ userAgent: ua } as Navigator)).toBe(true);
  });
});
