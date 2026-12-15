// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { docHeading, docLines, docTitle, formatDay } from "../src/ui/doc-text.ts";
import { catalogEn } from "../src/ui/i18n/catalog-en.ts";
import { catalogEs } from "../src/ui/i18n/catalog-es.ts";
import { catalogPt } from "../src/ui/i18n/catalog-pt.ts";
import { lang, setLang, t } from "../src/ui/i18n/index.ts";

const templates = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.orch/templates");
const original = lang();

afterEach(() => setLang(original));

function normal(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

describe("document headings", () => {
  it("has a heading key in all three languages for every heading of the document templates", () => {
    const known = new Map<string, string>();
    for (const [key, value] of Object.entries(catalogPt))
      if (key.startsWith("ui.doc.heading.")) known.set(normal(value), key);
    const missing: string[] = [];
    for (const file of readdirSync(templates).filter((f) => f.endsWith(".md"))) {
      for (const line of readFileSync(path.join(templates, file), "utf8").split("\n")) {
        const m = /^(#{1,2})\s+(.+?)\s*$/.exec(line);
        if (!m) continue;
        const text = m[2]!.replace(/\{\{\w+\}\}/g, "").trim();
        const candidates = m[1] === "#" ? [text, text.split(":")[0]!, text.split(",")[0]!] : [text];
        if (m[1] === "#" && (text === "AGENTS.md" || /^:?$/.test(text.split(":")[0]!.trim()))) continue;
        const key = candidates.map((c) => known.get(normal(c.replace(/[:,]\s*$/, "")))).find(Boolean);
        if (!key) missing.push(file + ": " + line);
        else {
          for (const catalog of [catalogEn, catalogPt, catalogEs] as Record<string, string>[])
            expect(catalog[key]).toBeTruthy();
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("shows section headings and titles in the language of the studio", () => {
    setLang("en");
    expect(docHeading("Veredito")).toBe("Verdict");
    expect(docHeading("Matriz de cobertura")).toBe("Coverage matrix");
    expect(docHeading("Unknown heading")).toBe("Unknown heading");
    expect(docTitle("Parecer de finalização: 33")).toBe("Sign-off: 33");
    expect(docTitle("PAD: plano de ação de desenvolvimento, 33")).toBe("PAD: development action plan, 33");
    setLang("es");
    expect(docHeading("Desvios")).toBe("Desvíos");
    setLang("pt");
    expect(docHeading("Veredito")).toBe("Veredito");
  });
});

describe("lines the engine writes into documents", () => {
  const verdict = "**Decisão da pessoa:** approved (Ana Dev, 2026-12-10). tudo coberto ok";

  it("translates the verdict status and formats the date in English", () => {
    setLang("en");
    expect(docLines(verdict)).toBe("**Decision:** Approved (Ana Dev, Dec 10, 2026). tudo coberto ok");
  });

  it("translates the verdict status and formats the date in pt-BR and es", () => {
    setLang("pt");
    expect(docLines(verdict)).toBe(
      "**Decisão:** " + t("ui.approved") + " (Ana Dev, " + formatDay("2026-12-10") + "). tudo coberto ok",
    );
    expect(docLines(verdict)).toContain("10 de dez. de 2026");
    setLang("es");
    expect(docLines(verdict)).toContain("**Decisión:** Aprobado (Ana Dev, 10 dic 2026)");
  });

  it("covers the verdict with reservations and a verdict without a reason", () => {
    setLang("en");
    expect(docLines("**Decisão do desenvolvedor:** approved_with_reservations (Bia, 2026-01-02).")).toBe(
      "**Decision:** " + t("ui.approved.with.caveats") + " (Bia, Jan 2, 2026).",
    );
  });

  it("translates an accepted finding and a risk accepted as written, keeping the list marker", () => {
    setLang("en");
    expect(docLines("- aceito por Ana em 2026-12-10: risco baixo")).toBe(
      "- accepted by Ana on Dec 10, 2026: risco baixo",
    );
    expect(docLines("- risco aceito como descrito no achado")).toBe("- risk accepted as described in the finding");
  });

  it("leaves other text alone", () => {
    setLang("en");
    const text = "Plain text\n**Nota:** approved by someone\n- item";
    expect(docLines(text)).toBe(text);
  });
});

describe("word count", () => {
  it("is plural-aware in the three languages", () => {
    setLang("en");
    expect(t("ui.words", { n: 1 })).toBe("1 word");
    expect(t("ui.words", { n: 39 })).toBe("39 words");
    setLang("pt");
    expect(t("ui.words", { n: 1 })).toBe("1 palavra");
    expect(t("ui.words", { n: 39 })).toBe("39 palavras");
    setLang("es");
    expect(t("ui.words", { n: 39 })).toBe("39 palabras");
  });
});
