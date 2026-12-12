import { test } from "node:test";
import assert from "node:assert/strict";
import { setLang, t } from "../src/ui/i18n/index.ts";

test("counts pick the singular or the plural form in each language", () => {
  (globalThis as { localStorage?: unknown }).localStorage = { setItem() {}, getItem: () => null };
  (globalThis as { document?: unknown }).document = { documentElement: {} };
  setLang("pt");
  assert.equal(t("Responder {n} dúvida(s)", { n: 1 }), "Responder 1 dúvida");
  assert.equal(t("Responder {n} dúvida(s)", { n: 6 }), "Responder 6 dúvidas");
  setLang("en");
  assert.equal(t("Responder {n} dúvida(s)", { n: 6 }), "Answer 6 questions");
  assert.equal(t("{n} dia(s)", { n: 1 }), "1 day");
  setLang("es");
  assert.equal(t("{n} linha(s) iguais", { n: 2 }), "2 líneas iguales");
});
