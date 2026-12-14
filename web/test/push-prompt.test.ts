/** @vitest-environment jsdom */
import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  dismissPushPrompt,
  readPushPromptDismissedAt,
  shouldOfferAttentionPushPrompt,
} from "../src/pwa/push-prompt.ts";

describe("push prompt cooldown", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("offers on device session when not dismissed", () => {
    expect(shouldOfferAttentionPushPrompt({ deviceSession: true })).toBe(true);
    expect(shouldOfferAttentionPushPrompt({ deviceSession: false })).toBe(false);
  });

  it("suppresses for seven days after Not now", () => {
    const base = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(base);
    dismissPushPrompt();
    const dismissed = readPushPromptDismissedAt();
    expect(dismissed).toBe(base);
    expect(shouldOfferAttentionPushPrompt({ deviceSession: true, now: base + 1000 })).toBe(false);
    expect(shouldOfferAttentionPushPrompt({ deviceSession: true, now: base + 7 * 24 * 60 * 60 * 1000 })).toBe(true);
    vi.restoreAllMocks();
  });
});
