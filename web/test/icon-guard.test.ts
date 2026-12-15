import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Guard for the one-icon-set rule: every icon is a DsIcon at 16, 20 or 24 with the fixed stroke.
const SRC = join(__dirname, "..", "src");
const ICONS_DIR = join("shared", "ui", "icons");
// Charts draw their own geometry, so they are the only raw <svg> users outside the icon folder.
const CHART_FILES = new Set([
  join("ui", "components", "kpi.tsx"),
  join("ui", "components", "spark.tsx"),
  join("ui", "pages", "sprints", "BurndownChart.tsx"),
]);
const ALLOWED_SIZES = new Set(["16", "20", "24"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

const files = sourceFiles(SRC).map((full) => ({ rel: relative(SRC, full), text: readFileSync(full, "utf8") }));

describe("icon system guard", () => {
  it("has no second icon component", () => {
    expect(existsSync(join(SRC, "ui", "icons.tsx"))).toBe(false);
    const offenders = files.filter(({ text }) =>
      /import\s*\{[^}]*\bIcon\b[^}]*\}\s*from\s*["'][^"']*\/icons(\.tsx)?["']/.test(text),
    );
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });

  it("draws raw <svg> only in the icon folder and in charts", () => {
    const offenders = files.filter(
      ({ rel, text }) =>
        /<svg[\s>]/.test(text) &&
        !rel.startsWith(ICONS_DIR + sep) &&
        !CHART_FILES.has(rel) &&
        !rel.endsWith(".stories.tsx"),
    );
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });

  it("keeps DsIcon at a standard size, without stroke or sizing overrides", () => {
    const problems: string[] = [];
    for (const { rel, text } of files) {
      if (rel.startsWith(ICONS_DIR + sep)) continue;
      for (const match of text.matchAll(/<DsIcon\b[\s\S]*?\/>/g)) {
        const tag = match[0];
        const where = `${rel}: ${tag.replace(/\s+/g, " ").slice(0, 80)}`;
        if (/\b(strokeWidth|stroke|strokeLinecap|strokeLinejoin|shapeRendering|viewBox|width|height)\s*=/.test(tag))
          problems.push(where);
        const size = tag.match(/\bsize=\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/)?.[1];
        if (size) {
          const numbers = size.match(/\d+/g) ?? [];
          if (numbers.some((n) => !ALLOWED_SIZES.has(n))) problems.push(where);
        }
        const classes = tag.match(/className=(?:"([^"]*)"|\{([^}]*)\})/);
        if (classes && /(^|[\s"'])(size-|w-|h-|scale-|\[&_svg\])/.test(classes[1] ?? classes[2] ?? ""))
          problems.push(where);
      }
    }
    expect(problems).toEqual([]);
  });

  it("does not restyle icons from the outside", () => {
    const offenders = files.filter(
      ({ rel, text }) =>
        !rel.startsWith(ICONS_DIR + sep) &&
        /scale-\[1\.\d+\]|stroke-width|strokeWidth/.test(text) &&
        /\bsvg\b/.test(text),
    );
    expect(
      offenders.map((f) => f.rel).filter((rel) => !CHART_FILES.has(rel) && !rel.endsWith("shell-chrome.tsx")),
    ).toEqual([]);
  });
});
