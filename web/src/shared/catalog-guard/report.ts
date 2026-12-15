import { expect } from "vitest";
import { CATALOG_GUARD_STRICT, CATALOG_MIGRATED_PREFIXES } from "./config.ts";
import type { SourceHit } from "./fs.ts";

export function isMigratedPath(rel: string): boolean {
  return CATALOG_MIGRATED_PREFIXES.some((p) => rel === p || rel.startsWith(p));
}

export function finishGuard(ruleId: string, hits: SourceHit[]): void {
  const failing = CATALOG_GUARD_STRICT ? hits : hits.filter((h) => isMigratedPath(h.file));
  const warning = CATALOG_GUARD_STRICT ? [] : hits.filter((h) => !isMigratedPath(h.file));

  if (warning.length) {
    const sample = warning
      .slice(0, 25)
      .map((h) => `  ${h.file}:${h.line} ${h.detail}`)
      .join("\n");
    const more = warning.length > 25 ? `\n  …and ${warning.length - 25} more` : "";
    console.warn(`[catalog-guard:${ruleId}] warning (${warning.length}): baseline until migration\n${sample}${more}`);
  }

  if (failing.length) {
    const msg = failing.map((h) => `${h.file}:${h.line} ${h.detail}`).join("\n");
    expect(failing, `[catalog-guard:${ruleId}]\n${msg}`).toEqual([]);
  }
}
