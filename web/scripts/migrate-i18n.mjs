/**
 * One-off migration: Portuguese-as-key catalogs → English dot keys.
 * Run from web/: node scripts/migrate-i18n.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");

const legacyEn = (await import(pathToFileURL(path.join(ROOT, "src/ui/i18n/en.ts")).href)).en;
const legacyEs = (await import(pathToFileURL(path.join(ROOT, "src/ui/i18n/es.ts")).href)).es;
const legacyPtPlural = (await import(pathToFileURL(path.join(ROOT, "src/ui/i18n/pt.ts")).href)).pt;
const { overlayEn, overlayPt, overlayEs } = await import(pathToFileURL(path.join(ROOT, "src/ui/i18n/overlay.ts")).href);
const { apiErrorEn, apiErrorPt, apiErrorEs } = await import(
  pathToFileURL(path.join(ROOT, "src/ui/i18n/api-errors.ts")).href,
);

const legacyToKey = new Map();
const usedKeys = new Set([...Object.keys(overlayEn), ...Object.keys(apiErrorEn)]);

function slugWords(text) {
  const bare = text
    .replace(/\{[^}]+\}/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .toLowerCase();
  return bare.split(/\s+/).filter(Boolean).slice(0, 6);
}

function makeKey(english, legacyId) {
  if (legacyId.includes(".") && !legacyId.includes(" ")) return legacyId;
  const words = slugWords(english || legacyId);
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

for (const [legacyId, english] of Object.entries(legacyEn)) {
  if (!legacyToKey.has(legacyId)) legacyToKey.set(legacyId, makeKey(english, legacyId));
}
for (const k of Object.keys(overlayEn)) legacyToKey.set(k, k);
for (const k of Object.keys(apiErrorEn)) legacyToKey.set(k, k);

const catalogEn = { ...overlayEn, ...apiErrorEn };
const catalogPt = { ...overlayPt, ...apiErrorPt };
const catalogEs = { ...overlayEs, ...apiErrorEs };

for (const [legacyId, key] of legacyToKey) {
  if (catalogEn[key]) continue;
  const english = legacyEn[legacyId];
  if (english === undefined && !legacyId.startsWith("ui.")) continue;
  catalogEn[key] = english ?? legacyId;
  catalogPt[key] = legacyPtPlural[legacyId] ?? legacyId;
  catalogEs[key] = legacyEs[legacyId] ?? english ?? legacyId;
}

function decodeQuoted(raw, quote) {
  return JSON.parse(quote + raw + quote);
}

function rewriteFile(text) {
  const re =
    /(\b(?:t|tr)\(\s*|id:\s*)("((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')/g;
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
    const key = legacyToKey.get(id);
    if (!key || key === id) return full;
    return `${prefix}${JSON.stringify(key)}`;
  });
  return next;
}

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      if (name === "i18n" && p.endsWith(`${path.sep}ui${path.sep}i18n`)) continue;
      walk(p, out);
    } else if (/\.(tsx?)$/.test(name) && !name.endsWith(".generated.ts")) out.push(p);
  }
  return out;
}

const files = [...walk(SRC), ...walk(path.join(ROOT, "test")), ...walk(path.join(ROOT, ".ladle"))];
let changed = 0;
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const next = rewriteFile(text);
  if (next !== text) {
    fs.writeFileSync(file, next);
    changed++;
  }
}

function formatCatalog(name, obj) {
  const lines = Object.entries(obj)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  return `/** Auto-generated UI message catalog (${name}). */\nexport const ${name} = {\n${lines.join("\n")}\n} as const;\n`;
}

const i18nDir = path.join(SRC, "ui/i18n");
fs.writeFileSync(path.join(i18nDir, "catalog-en.ts"), formatCatalog("catalogEn", catalogEn));
fs.writeFileSync(path.join(i18nDir, "catalog-pt.ts"), formatCatalog("catalogPt", catalogPt));
fs.writeFileSync(path.join(i18nDir, "catalog-es.ts"), formatCatalog("catalogEs", catalogEs));

console.log(`Catalog keys: ${Object.keys(catalogEn).length}, files changed: ${changed}`);