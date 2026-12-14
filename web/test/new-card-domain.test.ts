/** @vitest-environment jsdom */
import { beforeAll, describe, expect, it } from "vitest";
import { suggestCardId, sprintEndHint } from "../src/domain/new-card.ts";
import { setLang } from "../src/ui/i18n/index.ts";

describe("new-card domain", () => {
  beforeAll(() => setLang("pt"));
  it("suggests next numeric id", () => {
    expect(suggestCardId(["1", "31", "x"], null)).toBe("32");
  });

  it("extracts tracker id", () => {
    expect(suggestCardId([], "ORCH-212", /(\d{2,})/)).toBe("212");
  });

  it("formats sprint end", () => {
    expect(sprintEndHint("2026-12-14")).toBe("Termina em 14/12");
  });
});
