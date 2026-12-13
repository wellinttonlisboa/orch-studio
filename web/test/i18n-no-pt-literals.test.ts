/**
 * Fail when UI source contains Portuguese string literals outside i18n catalogs.
 * Catches template interpolation, plurals, and placeholders — not only t("ui.*") keys.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SCAN_DIRS = [
  path.join(webRoot, "src/ui"),
  path.join(webRoot, "src/shared"),
  path.join(webRoot, "src/domain"),
  path.join(webRoot, ".ladle"),
];

const SKIP = /\/(i18n\/catalog-|i18n\/en\.ts|i18n\/pt\.ts|i18n\/es\.ts|i18n\/api-errors\.ts|i18n\/overlay\.ts)/;

/** Domain modules still returning PT display strings; new edits must use t() and stay out of this set. */
const DOMAIN_LEGACY_PT = /\/domain\/(card|doctor-page|models|new-card|notifications|sprints-page)\.ts$/;

/** Portuguese diacritics or very common PT-only words in user-facing literals */
const PT_LITERAL =
  /(["'`])(?:(?!\1).)*(?:[ãõçáéêíóúÃÕÇÁÉÊÍÓÚ]|(?:você|decisões|decisão|agentes estão|nada pendente|ao vivo agora|semana anterior|Buscar ou filtrar|Precisa de você|Agentes trabalhando|Tudo em dia|em 1 projeto|Legenda das cores|Mais recentes|Passe o mouse))(?:(?!\1).)*\1/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (SKIP.test(p) || DOMAIN_LEGACY_PT.test(p)) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(name)) out.push(p);
  }
  return out;
}

function stripCommentsAndImports(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/^\s*import\s+.+$/gm, "");
}

describe("no Portuguese UI string literals", () => {
  it("src/ui, src/domain, and .ladle use t() keys instead of PT literals", () => {
    const hits: string[] = [];
    for (const dir of SCAN_DIRS) {
      for (const file of walk(dir)) {
        const body = stripCommentsAndImports(readFileSync(file, "utf8"));
        const m = body.match(PT_LITERAL);
        if (m) hits.push(`${path.relative(webRoot, file)}: ${m[0].slice(0, 80)}…`);
      }
    }
    expect(hits, hits.join("\n")).toEqual([]);
  });
});
