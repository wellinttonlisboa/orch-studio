/**
 * Fail when UI source hard-codes visible English, or feeds text from the data (a document heading, a title the engine
 * wrote) to t() as if it were a catalog key. The companion guard i18n-no-pt-literals.test.ts covers Portuguese.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(webRoot, "src/ui");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (p.includes(path.sep + "i18n")) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

function code(file: string): string[] {
  return readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .split("\n")
    .map((line) => line.replace(/^\s*\/\/.*$/, ""));
}

/** Text between tags that has two or more words, with no expression in it: <span>written by the agent</span>. */
const JSX_TEXT = />([^<>{}=;&|]*[A-Za-z]{3,}\s+[A-Za-z]{2,}[^<>{}=;&|]*)</;
/** Text that runs into an interpolation: <span>one per task · {n} marked</span>. */
const JSX_TEXT_INTERPOLATED = /(?<![=-])>\s*([A-Za-zÀ-ÿ]{2,}\s+[A-Za-zÀ-ÿ]{2,}[^<>{}]*)\{/;
const JSX_TEXT_AFTER_INTERPOLATION = /\}\s+([a-zà-ÿ]{3,}(?:\s+[a-zà-ÿ]+)*)\s*</;
/** Attributes the user reads or a screen reader says. */
const READABLE_ATTR = /\b(?:aria-label|title|alt|placeholder|label)="([A-Za-z][A-Za-z ,.'’!?-]*)"/;
/** t(x.title) or tr(doc.heading): the argument is data, not a catalog key; use a lookup such as docHeading(). */
const DATA_KEY = /\b(?:t|tr)\(\s*(?!head\.)[A-Za-z_][\w.]*\.(?:title|heading)\s*[,)]/;
/** aria-label={`Mark ${name}`}: a sentence glued together in code cannot be translated. */
const READABLE_TEMPLATE = /\b(?:aria-label|title|alt|placeholder|label)=\{\`[A-Za-z][^\`$]*\$\{/;
/** A property that feeds t() later must hold a catalog key, never the text itself: { title: "Create the first sprint" }. */
const KEY_PROPERTY = /\b(?:title|detail|cta|label|text|hint|sub|subtitle|description|empty|msg|reason):\s*"([^"]*)"/g;
function isPlainText(value: string): boolean {
  if (/^(?:ui|overlay|push|api|device|pairing|update)\.[\w.]+$/.test(value)) return false;
  return /^[A-ZÀ-Ý][^"]*[a-zà-ÿ]\s+[a-zà-ÿ]/.test(value) || /^[a-zà-ÿ]+\s+[a-zà-ÿ]+\s+[a-zà-ÿ]+/.test(value);
}

describe("no hard-coded English and no data used as a catalog key", () => {
  const hits = { jsx: [] as string[], attr: [] as string[], data: [] as string[], prop: [] as string[] };
  for (const file of walk(SRC).filter((f) => f.endsWith(".tsx"))) {
    code(file).forEach((line, i) => {
      const where = path.relative(webRoot, file) + ":" + (i + 1) + ": ";
      const jsx = JSX_TEXT.exec(line) ?? JSX_TEXT_INTERPOLATED.exec(line);
      const trailing = /\b(?:if|else|return|for|while)\b|&&|\|\|/.test(line)
        ? null
        : JSX_TEXT_AFTER_INTERPOLATION.exec(line);
      const text = jsx?.[1] ?? trailing?.[1];
      if (text && !/=>/.test(text)) hits.jsx.push(where + text.trim().slice(0, 80));
      const attr = READABLE_ATTR.exec(line);
      if (attr) hits.attr.push(where + attr[0].slice(0, 80));
      const tpl = READABLE_TEMPLATE.exec(line);
      if (tpl) hits.attr.push(where + tpl[0].slice(0, 80));
    });
  }
  for (const file of walk(SRC)) {
    code(file).forEach((line, i) => {
      for (const m of line.matchAll(KEY_PROPERTY))
        if (isPlainText(m[1]!)) hits.prop.push(path.relative(webRoot, file) + ":" + (i + 1) + ": " + m[0].slice(0, 90));
      if (DATA_KEY.test(line))
        hits.data.push(path.relative(webRoot, file) + ":" + (i + 1) + ": " + line.trim().slice(0, 100));
    });
  }

  it("keeps visible text out of JSX", () => expect(hits.jsx, hits.jsx.join("\n")).toEqual([]));
  it("keeps readable attributes (aria-label, title, alt, placeholder, label) out of JSX", () =>
    expect(hits.attr, hits.attr.join("\n")).toEqual([]));
  it("holds catalog keys, not text, in title, detail, label and similar properties", () =>
    expect(hits.prop, hits.prop.join("\n")).toEqual([]));
  it("never feeds a document heading or title to t()", () => expect(hits.data, hits.data.join("\n")).toEqual([]));
});
