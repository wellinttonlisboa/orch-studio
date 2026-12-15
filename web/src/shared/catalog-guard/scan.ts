import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import {
  CATALOG_DEPRECATED_PATTERNS,
  CATALOG_RAW_ELEMENT_ALLOW_PREFIXES,
  CATALOG_RAW_ELEMENT_ALLOW_SUFFIXES,
  CATALOG_SVG_ALLOW_FILES,
  CATALOG_THEME_FILE,
} from "./config.ts";
import type { SourceHit } from "./fs.ts";
import { readLines, relFromSrc, walkSourceFiles } from "./fs.ts";

const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const RAW_TAGS = /<(button|input|select|textarea)\b/g;
const ARBITRARY_TW = /\b(?:rounded|h|w|text|min-h|max-h|min-w|max-w|size|gap)-\[[^\]]+\]|style=\{\{[^}]*\bgap\s*:/;
const CSS_ON_SELECTOR = /--on\b/;
const CSS_HEX_GRADIENT = /#[0-9a-fA-F]{3,8}.*gradient|gradient.*#[0-9a-fA-F]{3,8}/i;

function isTestOrStory(rel: string): boolean {
  return CATALOG_RAW_ELEMENT_ALLOW_SUFFIXES.some((s) => rel.endsWith(s));
}

function isRawElementExempt(rel: string): boolean {
  if (isTestOrStory(rel)) return true;
  return CATALOG_RAW_ELEMENT_ALLOW_PREFIXES.some((p) => rel.startsWith(p));
}

function lineHasRawSvg(code: string): boolean {
  const open = `${String.fromCharCode(60)}svg`;
  return new RegExp(`${open}[\\s>]`).test(code);
}

function stripComments(line: string): string {
  return line.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/, "");
}

function themeBlockLines(css: string): Set<number> {
  const lines = css.split("\n");
  const inTheme = new Set<number>();
  let depth = 0;
  let inside = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!inside && /@theme\s*\{/.test(line)) {
      inside = true;
      depth = (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
      inTheme.add(i + 1);
      if (depth <= 0) inside = false;
      continue;
    }
    if (inside) {
      inTheme.add(i + 1);
      depth += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
      if (depth <= 0) inside = false;
    }
  }
  return inTheme;
}

function componentPascal(base: string): string {
  return base
    .split("-")
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ""))
    .join("");
}

function hasStoryReference(base: string, corpus: string): boolean {
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`/${esc}(?:\\.tsx)?['"]`).test(corpus)) return true;
  const pascal = componentPascal(base);
  if (new RegExp(`import\\s+\\{[^}]*\\b${pascal}\\b`).test(corpus)) return true;
  if (new RegExp(`<${pascal}[\\s/>]`).test(corpus)) return true;
  return false;
}

export function scanRawElements(srcRoot: string): SourceHit[] {
  const hits: SourceHit[] = [];
  for (const abs of walkSourceFiles(srcRoot).filter((f) => /\.tsx?$/.test(f))) {
    const rel = relFromSrc(srcRoot, abs);
    if (isRawElementExempt(rel)) continue;
    readLines(abs).forEach((line, i) => {
      const code = stripComments(line);
      const tag = RAW_TAGS.exec(code);
      RAW_TAGS.lastIndex = 0;
      if (tag) hits.push({ file: rel, line: i + 1, detail: code.trim().slice(0, 100) });
      if (lineHasRawSvg(code) && !CATALOG_SVG_ALLOW_FILES.has(rel)) {
        hits.push({ file: rel, line: i + 1, detail: "raw svg tag" });
      }
    });
  }
  return hits;
}

export function scanHexOutsideTheme(srcRoot: string): SourceHit[] {
  const hits: SourceHit[] = [];
  for (const abs of walkSourceFiles(srcRoot)) {
    const rel = relFromSrc(srcRoot, abs);
    const lines = readLines(abs);
    const themeLines = rel === CATALOG_THEME_FILE ? themeBlockLines(lines.join("\n")) : null;

    if (rel.endsWith(".css")) {
      if (rel === "ui/code-themes.css" || rel === "ui/catalog-deferred-tokens.css") continue;
      if (rel !== CATALOG_THEME_FILE) {
        lines.forEach((line, i) => {
          for (const m of stripComments(line).matchAll(HEX)) {
            hits.push({ file: rel, line: i + 1, detail: m[0] });
          }
        });
        continue;
      }
    }

    lines.forEach((line, i) => {
      if (themeLines?.has(i + 1)) return;
      const code = stripComments(line);
      for (const m of code.matchAll(HEX)) {
        hits.push({ file: rel, line: i + 1, detail: m[0] });
      }
    });
  }
  return hits;
}

export function scanArbitraryTailwind(srcRoot: string): SourceHit[] {
  const hits: SourceHit[] = [];
  for (const abs of walkSourceFiles(srcRoot).filter((f) => /\.tsx?$/.test(f))) {
    const rel = relFromSrc(srcRoot, abs);
    if (isTestOrStory(rel)) continue;
    readLines(abs).forEach((line, i) => {
      if (ARBITRARY_TW.test(stripComments(line))) {
        ARBITRARY_TW.lastIndex = 0;
        hits.push({ file: rel, line: i + 1, detail: line.trim().slice(0, 100) });
      }
    });
  }
  return hits;
}

export function scanDeprecatedApis(srcRoot: string): SourceHit[] {
  const hits: SourceHit[] = [];
  for (const abs of walkSourceFiles(srcRoot).filter((f) => /\.tsx?$/.test(f))) {
    const rel = relFromSrc(srcRoot, abs);
    if (isTestOrStory(rel)) continue;
    readLines(abs).forEach((line, i) => {
      for (const { id, re } of CATALOG_DEPRECATED_PATTERNS) {
        if (re.test(line)) hits.push({ file: rel, line: i + 1, detail: id });
        re.lastIndex = 0;
      }
    });
  }
  return hits;
}

export function scanCssOnAndGradients(stylesCssAbs: string): SourceHit[] {
  if (!existsSync(stylesCssAbs)) return [];
  const rel = CATALOG_THEME_FILE;
  const themeLines = themeBlockLines(readFileSync(stylesCssAbs, "utf8"));
  const hits: SourceHit[] = [];
  readLines(stylesCssAbs).forEach((line, i) => {
    if (themeLines.has(i + 1)) return;
    if (CSS_ON_SELECTOR.test(line)) hits.push({ file: rel, line: i + 1, detail: "--on selector" });
    if (CSS_HEX_GRADIENT.test(line)) hits.push({ file: rel, line: i + 1, detail: "hex gradient outside @theme" });
  });
  return hits;
}

export function scanDsStoryCoverage(srcRoot: string, webRoot: string): SourceHit[] {
  const dsDir = join(srcRoot, "shared/ui/ds");
  if (!existsSync(dsDir)) return [];
  const storyText = collectStoryCorpus(webRoot);
  const hits: SourceHit[] = [];
  for (const name of readdirSync(dsDir)) {
    if (!name.endsWith(".tsx") || name.includes(".test.")) continue;
    const rel = `shared/ui/ds/${name}`;
    const base = basename(name, ".tsx");
    if (base === "index") continue;
    const text = readFileSync(join(dsDir, name), "utf8");
    if (!/^export (function|const) \w+/m.test(text)) continue;
    if (!hasStoryReference(base, storyText)) {
      hits.push({ file: rel, line: 1, detail: "missing Ladle/story reference" });
    }
  }
  return hits;
}

function collectStoryCorpus(webRoot: string): string {
  const chunks: string[] = [];
  const dirs = [join(webRoot, ".ladle"), join(webRoot, "src")];
  const walk = (dir: string) => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".stories.tsx")) chunks.push(readFileSync(full, "utf8"));
    }
  };
  for (const d of dirs) walk(d);
  return chunks.join("\n");
}
