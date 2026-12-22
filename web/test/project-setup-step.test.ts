import { describe, expect, it } from "vitest";
import type { InitStatus } from "../src/application/ports.ts";
import type { Health } from "../src/domain/health.ts";
import { projectSetupStep } from "../src/ui/pages/project/project-setup-step.ts";

const baseStatus = (): InitStatus => ({
  prepared: true,
  claude: true,
  empty: ["project"],
  needed: true,
  analyzed: false,
  agent: true,
  running: false,
  log: "",
});

const contextHealth: Health = {
  ok: true,
  reasons: [],
  pending: [],
  warnings: [],
  checks: [
    {
      key: "context",
      name: "context",
      ok: false,
      required: false,
      detail: "",
      fix: "",
      how: "manual",
      fixed: "",
      scope: "repo",
    },
  ],
  checked: "now",
  version: "2.19.1",
  sprint: { id: "1", name: "", start: "", end: "", days: 7 },
};

describe("projectSetupStep", () => {
  it("stays on analyze while analysis is needed and never ran", () => {
    expect(projectSetupStep(baseStatus(), contextHealth)).toBe(1);
  });

  it("stays on analyze while context is still needed even if a run log exists", () => {
    const status = { ...baseStatus(), analyzed: true, needed: true };
    expect(projectSetupStep(status, contextHealth)).toBe(1);
  });

  it("advances to doctor after context is filled", () => {
    const status = { ...baseStatus(), analyzed: true, needed: false };
    expect(projectSetupStep(status, contextHealth)).toBe(2);
  });
});
