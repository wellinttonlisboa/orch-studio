/** @vitest-environment jsdom */
import { beforeAll, describe, expect, it } from "vitest";
import { suggestCardId, sprintEndHint } from "../src/domain/new-card.ts";
import { setLang } from "../src/ui/i18n/index.ts";

describe("new-card domain", () => {
  beforeAll(() => setLang("pt"));
  it("sugere o próximo id numérico", () => {
    expect(suggestCardId(["1", "31", "x"], null)).toBe("32");
  });

  it("extrai o id do tracker", () => {
    expect(suggestCardId([], "ORCH-212", /(\d{2,})/)).toBe("212");
  });

  it("formata fim da sprint", () => {
    expect(sprintEndHint("2026-12-14")).toBe("Termina em 14/12");
  });
});
