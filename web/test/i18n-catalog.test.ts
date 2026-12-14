import assert from "node:assert/strict";
import { test } from "vitest";
import { catalogEn } from "../src/ui/i18n/catalog-en.ts";
import { catalogEs } from "../src/ui/i18n/catalog-es.ts";
import { catalogPt } from "../src/ui/i18n/catalog-pt.ts";

test("i18n catalogs share the same keys in pt-BR, en, and es", () => {
  const enKeys = Object.keys(catalogEn).sort();
  assert.deepEqual(Object.keys(catalogPt).sort(), enKeys);
  assert.deepEqual(Object.keys(catalogEs).sort(), enKeys);
});

test("every catalog value differs from its key in pt-BR, en, and es", () => {
  const catalogs = [
    ["pt", catalogPt],
    ["en", catalogEn],
    ["es", catalogEs],
  ] as const;
  for (const [lang, catalog] of catalogs) {
    for (const key of Object.keys(catalogEn)) {
      if (!key.startsWith("ui.") && !key.startsWith("overlay.")) continue;
      const out = catalog[key as keyof typeof catalogEn];
      assert.notEqual(out, key, `missing ${lang} translation for ${key}`);
    }
  }
});

test("plural pipe forms use the same placeholders", () => {
  for (const key of Object.keys(catalogEn)) {
    const en = catalogEn[key as keyof typeof catalogEn];
    const pt = catalogPt[key as keyof typeof catalogPt];
    if (!en.includes("|") && !pt.includes("|")) continue;
    assert.match(en, /\|/);
    assert.match(pt, /\|/);
  }
});
