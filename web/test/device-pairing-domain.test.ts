import { describe, expect, it } from "vitest";
import {
  formatPairingCode,
  pairingPageUrl,
  pairingSecondsLeft,
  readPairingSearchParams,
} from "../src/domain/device-pairing.ts";

describe("device pairing domain", () => {
  it("formats six digit code in two groups", () => {
    expect(formatPairingCode("482917")).toBe("482 917");
  });

  it("builds pairing page url with code", () => {
    const url = pairingPageUrl({ v: 1, pairingId: "abc", host: "mac.local", port: 3847 }, "482917", { secure: false });
    expect(url).toBe("http://mac.local:3847/pair?pairingId=abc&code=482917");
  });

  it("reads search params", () => {
    expect(readPairingSearchParams("?pairingId=x&code=482%20917")).toEqual({ pairingId: "x", code: "482917" });
  });

  it("counts seconds until expiry", () => {
    const expires = new Date("2030-01-01T00:05:00Z").toISOString();
    const now = Date.parse("2030-01-01T00:04:10Z");
    expect(pairingSecondsLeft(expires, now)).toBe(50);
  });
});
