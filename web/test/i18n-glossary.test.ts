import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { catalogEn } from "../src/ui/i18n/catalog-en.ts";
import { catalogEs } from "../src/ui/i18n/catalog-es.ts";
import { catalogPt } from "../src/ui/i18n/catalog-pt.ts";

/**
 * The banned synonyms come from docs/design/glossary.md (the columns "Banned (en)", "Banned (pt-BR)" and
 * "Banned (es)"), so the glossary is the single place where a term is decided.
 */
const glossary = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/design/glossary.md"),
  "utf8",
);

function bannedBy(column: string): string[] {
  const out: string[] = [];
  let index = -1;
  for (const line of glossary.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells[0] === "Concept") {
      index = cells.indexOf(column);
      continue;
    }
    if (index < 0 || /^-+$/.test(cells[0] ?? "")) continue;
    for (const phrase of (cells[index] ?? "").split(";")) if (phrase.trim()) out.push(phrase.trim());
  }
  return out;
}

function offenders(catalog: Record<string, string>, phrases: string[]): string[] {
  const hits: string[] = [];
  for (const phrase of phrases) {
    const escaped = phrase.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
    const re = new RegExp("(?<![\\p{L}\\p{N}])" + escaped + "(?![\\p{L}\\p{N}])", "iu");
    for (const [key, value] of Object.entries(catalog))
      if (!key.startsWith("ui.doc.") && re.test(value)) hits.push(phrase + " -> " + key + ": " + value);
  }
  return hits;
}

describe("glossary guard", () => {
  it("reads every banned column", () => {
    expect(bannedBy("Banned (en)").length).toBeGreaterThan(10);
    expect(bannedBy("Banned (pt-BR)").length).toBeGreaterThan(10);
    expect(bannedBy("Banned (es)").length).toBeGreaterThan(10);
  });

  it("keeps banned synonyms out of the English catalog", () => {
    expect(offenders(catalogEn, bannedBy("Banned (en)"))).toEqual([]);
  });

  it("keeps banned synonyms out of the pt-BR catalog", () => {
    expect(offenders(catalogPt, bannedBy("Banned (pt-BR)"))).toEqual([]);
  });

  it("keeps banned synonyms out of the Spanish catalog", () => {
    expect(offenders(catalogEs, bannedBy("Banned (es)"))).toEqual([]);
  });

  it("uses the canonical term for the status label in the three languages", () => {
    expect(catalogEn["ui.needs.you"]).toBe("Needs you");
    expect(catalogPt["ui.needs.you"]).toBe("Precisa de você");
    expect(catalogEs["ui.needs.you"]).toBe("Te necesita");
  });
});
