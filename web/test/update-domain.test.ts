import { describe, expect, it } from "vitest";
import type { UpdateCheck } from "../src/domain/project.ts";
import { shortPath, updateTarget, updateView } from "../src/domain/update.ts";

const base: UpdateCheck = {
  current: "2.15.10",
  latest: "2.16.0",
  available: true,
  reason: "version",
  behind: 1,
  changes: 1,
  notes: [],
  skills: [],
  ts: 1,
  source: { kind: "checkout", path: "/a", index: "" },
  error: null,
};

describe("updateView", () => {
  it("tells the five states of the update panel", () => {
    expect(updateView(base, true)).toBe("checking");
    expect(updateView(null, false)).toBe("error");
    expect(updateView({ ...base, error: { code: "update.check.failed", params: {} } }, false)).toBe("error");
    expect(updateView({ ...base, available: false }, false)).toBe("upToDate");
    expect(updateView(base, false)).toBe("available");
    expect(updateView({ ...base, latest: "2.15.10" }, false)).toBe("changes");
  });

  it("names a target only when the version number changes", () => {
    expect(updateTarget(base)).toBe("2.16.0");
    expect(updateTarget({ ...base, latest: "2.15.10" })).toBeNull();
    expect(updateTarget({ ...base, latest: null })).toBeNull();
    expect(updateTarget(null)).toBeNull();
  });
});

describe("shortPath", () => {
  it("keeps short paths and elides the middle of long ones", () => {
    expect(shortPath("/opt/orch")).toBe("/opt/orch");
    expect(shortPath("/Users/me/code/orch-studio")).toBe("/Users/me/…/orch-studio");
    expect(shortPath("/Users/me/MoonSpace/projects/code/orch-studio")).toBe("/Users/me/…/orch-studio");
  });
});
