/** Paths under `web/src/` that already follow the component catalog; guards fail there first. */
export const CATALOG_MIGRATED_PREFIXES: string[] = [];

/** When true, every guard fails the build on any hit. Default: warn everywhere except migrated prefixes. */
export const CATALOG_GUARD_STRICT = process.env.CATALOG_GUARD_MODE === "error";

export const CATALOG_THEME_FILE = "ui/styles.css";

/** Files that may contain hex outside the @theme block. */
export const CATALOG_HEX_ALLOW_FILES = new Set(["ui/styles.css", "ui/code-themes.css"]);

/** TS/TSX trees that may use raw HTML form controls and inline SVG. */
export const CATALOG_RAW_ELEMENT_ALLOW_PREFIXES = [
  "shared/ui/ds/",
  "shared/ui/primitives/",
  "shared/ui/icons/",
  "shared/catalog-guard/",
];

export const CATALOG_RAW_ELEMENT_ALLOW_SUFFIXES = [".stories.tsx", ".test.ts", ".test.tsx"];

/** Chart and demo files that keep inline SVG geometry. */
export const CATALOG_SVG_ALLOW_FILES = new Set([
  "ui/components/kpi.tsx",
  "ui/components/spark.tsx",
  "ui/pages/sprints/BurndownChart.tsx",
]);

export const CATALOG_DEPRECATED_PATTERNS: { id: string; re: RegExp }[] = [
  { id: "actionButtonClassName", re: /\bactionButtonClassName\b/ },
  { id: "legacy Icon import", re: /import\s*\{[^}]*\bIcon\b[^}]*\}\s*from\s*["'][^"']*\/ui\/icons(?:\.tsx)?["']/ },
  { id: "common Empty", re: /import\s*\{[^}]*\bEmpty\b[^}]*\}\s*from\s*["'][^"']*components\/common/ },
  { id: "primitives Badge", re: /from\s*["'][^"']*primitives\/badge/ },
  { id: "primitives Chip", re: /from\s*["'][^"']*primitives\/chip/ },
];
