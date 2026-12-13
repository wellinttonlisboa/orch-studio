import { test } from "vitest";
import assert from "node:assert/strict";
import { setLang, t } from "../src/ui/i18n/index.ts";

test("counts pick the singular or the plural form in each language", () => {
  (globalThis as { localStorage?: unknown }).localStorage = { setItem() {}, getItem: () => null };
  (globalThis as { document?: unknown }).document = { documentElement: {} };
  setLang("pt");
  assert.equal(t("ui.answer.question.answer.questions", { n: 1 }), "Responder 1 dúvida");
  assert.equal(t("ui.answer.question.answer.questions", { n: 6 }), "Responder 6 dúvidas");
  setLang("en");
  assert.equal(t("ui.answer.question.answer.questions", { n: 6 }), "Answer 6 questions");
  assert.equal(t("ui.day.days", { n: 1 }), "1 day");
  setLang("es");
  assert.equal(t("ui.unchanged.line.unchanged.lines", { n: 2 }), "2 líneas iguales");
});
