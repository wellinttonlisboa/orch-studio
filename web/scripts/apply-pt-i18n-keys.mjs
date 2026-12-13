/**
 * Replace PT string literals with catalog keys where catalog-pt has a unique match.
 * Skips template literals. Does not rewrite catalog files.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCAN_DIRS = ["src/ui", "src/shared", ".ladle"].map((d) => path.join(ROOT, d));
const SKIP = /\/(i18n\/catalog-|i18n\/en\.ts|i18n\/pt\.ts|i18n\/es\.ts|i18n\/api-errors\.ts|i18n\/overlay\.ts)/;

const { catalogPt } = await import(pathToFileURL(path.join(ROOT, "src/ui/i18n/catalog-pt.ts")).href);
const ptToKey = new Map();
for (const [k, v] of Object.entries(catalogPt)) {
  if (ptToKey.has(v))
    ptToKey.set(v, null); // ambiguous
  else ptToKey.set(v, k);
}

const PT_HINT =
  /[ãõçáéíóúÃÕÇÁÉÊÍÓÚ]|(?:você|decisões|decisão|agentes estão|nada pendente|ao vivo agora|semana anterior|Buscar ou filtrar|Precisa de você|Agentes trabalhando|Tudo em dia|Legenda das cores|Mais recentes|Passe o mouse)/;

const pairs = [...ptToKey.entries()]
  .filter(([pt, k]) => k && PT_HINT.test(pt))
  .sort((a, b) => b[0].length - a[0].length);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (SKIP.test(p)) continue;
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(name)) out.push(p);
  }
  return out;
}

let filesChanged = 0;
let total = 0;

for (const dir of SCAN_DIRS) {
  for (const file of walk(dir)) {
    let text = fs.readFileSync(file, "utf8");
    let changed = false;
    for (const [pt, key] of pairs) {
      for (const quote of ['"', "'"]) {
        const lit = quote + pt.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + quote;
        if (quote === "'" && pt.includes("'")) continue;
        if (!text.includes(lit)) continue;
        const next = text.split(lit).join(quote + key + quote);
        if (next !== text) {
          text = next;
          changed = true;
          total += 1;
        }
      }
    }
    if (changed) {
      fs.writeFileSync(file, text);
      filesChanged += 1;
    }
  }
}

console.log({ filesChanged, replacementPasses: total });
