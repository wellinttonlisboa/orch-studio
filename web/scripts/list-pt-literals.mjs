import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCAN_DIRS = ["src/ui", "src/shared", ".ladle"].map((d) => path.join(ROOT, d));
const SKIP = /\/(i18n\/catalog-|i18n\/en\.ts|i18n\/pt\.ts|i18n\/es\.ts|i18n\/api-errors\.ts|i18n\/overlay\.ts)/;
const PT_LITERAL =
  /(["'`])(?:(?!\1).)*(?:[ãõçáéíóúÃÕÇÁÉÊÍÓÚ]|(?:você|decisões|decisão|agentes estão|nada pendente|ao vivo agora|semana anterior|Buscar ou filtrar|Precisa de você|Agentes trabalhando|Tudo em dia|em 1 projeto|Legenda das cores|Mais recentes|Passe o mouse))(?:(?!\1).)*\1/g;

const { catalogPt } = await import(pathToFileURL(path.join(ROOT, "src/ui/i18n/catalog-pt.ts")).href);
const ptToKeys = new Map();
for (const [k, v] of Object.entries(catalogPt)) {
  const arr = ptToKeys.get(v) ?? [];
  arr.push(k);
  ptToKeys.set(v, arr);
}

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

function strip(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/^\s*import\s+.+$/gm, "");
}

const found = new Map();
for (const dir of SCAN_DIRS) {
  for (const file of walk(dir)) {
    const body = strip(fs.readFileSync(file, "utf8"));
    const re = new RegExp(PT_LITERAL.source, "g");
    for (let m = re.exec(body); m; m = re.exec(body)) {
      const q = m[1];
      if (q === "`") continue;
      const text = JSON.parse(q === '"' ? m[0] : `"${m[0].slice(1, -1).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
      if (!found.has(text)) found.set(text, { keys: ptToKeys.get(text) ?? [], files: new Set() });
      found.get(text).files.add(path.relative(ROOT, file));
    }
  }
}

const missing = [];
const ok = [];
for (const [text, { keys, files }] of [...found.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  if (keys.length === 0) missing.push({ text, files: [...files] });
  else ok.push({ text, key: keys[0], keys: keys.length > 1 ? keys : undefined });
}

console.log("=== MISSING FROM CATALOG (" + missing.length + ") ===");
for (const { text, files } of missing) {
  console.log(JSON.stringify(text));
  console.log("  " + files.slice(0, 3).join(", ") + (files.length > 3 ? "..." : ""));
}
console.log("\n=== HAS KEY (" + ok.length + ") ===");
for (const { text, key, keys } of ok.slice(0, 20)) {
  console.log(key + (keys ? " ALTS:" + keys.join("|") : "") + " <- " + JSON.stringify(text).slice(0, 60));
}
