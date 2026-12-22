/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { doctorCheckName } from "../src/domain/doctor-check-i18n.ts";
import type { HealthCheck } from "../src/domain/health.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const check = (key: string, name: string): HealthCheck => ({
  key,
  name,
  ok: false,
  required: false,
  detail: "",
  fix: "",
  how: "manual",
  fixed: "",
  scope: "repo",
});

describe("doctorCheckName", () => {
  it("localizes standard repo check names", () => {
    setLang("pt");
    expect(doctorCheckName(check("context", "project context"))).toBe("contexto do projeto");
    setLang("en");
    expect(doctorCheckName(check("context", "project context"))).toBe("project context");
  });
});
