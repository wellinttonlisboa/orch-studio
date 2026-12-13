/**
 * Add catalog entries for Portuguese literal t() keys and rewrite to ui.* keys.
 * Run from web/: node scripts/complete-i18n-orphans.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const TRANSLATIONS_PATH = path.join(import.meta.dirname, "orphan-translations.json");
const SCAN_ROOTS = [
  path.join(ROOT, "src"),
  path.join(ROOT, "test"),
  path.join(ROOT, ".ladle"),
];

const { catalogEn: existingEn } = await import(
  pathToFileURL(path.join(ROOT, "src/ui/i18n/catalog-en.ts")).href,
);
const { catalogPt: existingPt } = await import(
  pathToFileURL(path.join(ROOT, "src/ui/i18n/catalog-pt.ts")).href,
);
const { catalogEs: existingEs } = await import(
  pathToFileURL(path.join(ROOT, "src/ui/i18n/catalog-es.ts")).href,
);

const translations = JSON.parse(fs.readFileSync(TRANSLATIONS_PATH, "utf8"));
const usedKeys = new Set(Object.keys(existingEn));

function slugWords(text) {
  const bare = text
    .replace(/\{[^}]+\}/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .toLowerCase();
  return bare.split(/\s+/).filter(Boolean).slice(0, 6);
}

function makeKey(english) {
  const words = slugWords(english);
  const base = words.join(".") || "message";
  let key = `ui.${base}`;
  let n = 2;
  while (usedKeys.has(key)) {
    key = `ui.${base}.${n}`;
    n += 1;
  }
  usedKeys.add(key);
  return key;
}

/** Portuguese orphan id → stable catalog key */
const orphanToKey = new Map();
for (const [pt, { en }] of Object.entries(translations)) {
  if (usedKeys.has(pt) && pt.includes(".") && !pt.includes(" ")) {
    orphanToKey.set(pt, pt);
    continue;
  }
  orphanToKey.set(pt, makeKey(en));
}

const catalogEn = { ...existingEn };
const catalogPt = { ...existingPt };
const catalogEs = { ...existingEs };

let merged = 0;
const missingFromJson = [];

for (const [pt, key] of orphanToKey) {
  if (key === pt && pt in catalogEn) continue;
  const row = translations[pt];
  if (!row) {
    missingFromJson.push(pt);
    continue;
  }
  if (!(key in catalogEn)) {
    catalogEn[key] = row.en;
    catalogPt[key] = pt;
    catalogEs[key] = row.es;
    merged += 1;
  } else if (catalogPt[key] !== pt) {
    catalogEn[key] = row.en;
    catalogPt[key] = pt;
    catalogEs[key] = row.es;
    merged += 1;
  }
}

function decodeQuoted(raw, quote) {
  return JSON.parse(quote + raw + quote);
}

function rewriteFile(text) {
  const re = /(\b(?:t|tr)\(\s*)("((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')/g;
  let next = text;
  next = next.replace(re, (full, prefix, _whole, dq, sq) => {
    const raw = dq ?? sq;
    const quote = dq !== undefined ? '"' : "'";
    let id;
    try {
      id = decodeQuoted(raw, quote);
    } catch {
      return full;
    }
    if (id.startsWith("ui.") || id.startsWith("overlay.") || id.startsWith("api.")) {
      return full;
    }
    const key = orphanToKey.get(id);
    if (!key || key === id) return full;
    return `${prefix}${JSON.stringify(key)}`;
  });
  return next;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      if (name === "i18n" && p.endsWith(`${path.sep}ui${path.sep}i18n`)) continue;
      walk(p, out);
    } else if (/\.(tsx?)$/.test(name) && !name.endsWith(".generated.ts")) out.push(p);
  }
  return out;
}

const files = SCAN_ROOTS.flatMap((d) => walk(d));
let filesChanged = 0;
let rewrites = 0;

for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const next = rewriteFile(text);
  if (next !== text) {
    const lit = /\b(?:t|tr)\(\s*["'](?!ui\.|overlay\.|api\.)/g;
    const before = (text.match(lit) ?? []).length;
    const after = (next.match(lit) ?? []).length;
    rewrites += before - after;
    fs.writeFileSync(file, next);
    filesChanged += 1;
  }
}

function formatCatalog(name, obj) {
  const lines = Object.entries(obj)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  return `/** Auto-generated UI message catalog (${name}). */\nexport const ${name} = {\n${lines.join("\n")}\n} as const;\n`;
}

const i18nDir = path.join(ROOT, "src/ui/i18n");
fs.writeFileSync(path.join(i18nDir, "catalog-en.ts"), formatCatalog("catalogEn", catalogEn));
fs.writeFileSync(path.join(i18nDir, "catalog-pt.ts"), formatCatalog("catalogPt", catalogPt));
fs.writeFileSync(path.join(i18nDir, "catalog-es.ts"), formatCatalog("catalogEs", catalogEs));

const stillOrphan = [];
const re2 = /\b(?:t|tr)\(\s*("((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')/g;
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  let m;
  while ((m = re2.exec(text))) {
    const raw = m[2] ?? m[3];
    const quote = m[2] !== undefined ? '"' : "'";
    let id;
    try {
      id = decodeQuoted(raw, quote);
    } catch {
      continue;
    }
    if (id.startsWith("ui.") || id.startsWith("overlay.") || id.startsWith("api.")) continue;
    if (!stillOrphan.includes(id)) stillOrphan.push(id);
  }
}

console.log(
  JSON.stringify(
    {
      catalogEntriesAdded: merged,
      filesChanged,
      tCallRewrites: rewrites,
      orphansMissingFromJson: missingFromJson,
      remainingLiteralTCalls: stillOrphan,
    },
    null,
    2,
  ),
);