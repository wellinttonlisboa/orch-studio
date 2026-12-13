/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/application/ports.ts";
import { setLang, t } from "../src/ui/i18n/index.ts";
import { resolveApiError, resolveStructuredError } from "../src/ui/i18n/resolve-api-message.ts";

describe("resolveStructuredError", () => {
  it("translates update check codes in en", () => {
    setLang("en");
    expect(resolveStructuredError({ code: "update.check.checkout_gone", params: { path: "/tmp/x" } })).toBe(
      "The Orch Studio folder is missing at /tmp/x",
    );
  });

  it("translates API errors from thrown ApiError", () => {
    setLang("pt");
    const err = new ApiError("project.not_prepared", [], 400, null, "project.not_prepared", {});
    expect(resolveApiError(err)).toBe(t("project.not_prepared"));
  });
});
