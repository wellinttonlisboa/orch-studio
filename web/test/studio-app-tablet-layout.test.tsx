/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const studioAppSource = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/ui/StudioApp.tsx"),
  "utf8",
);

describe("StudioApp tablet shell layout", () => {
  it("lays out the tablet nav rail beside main content from md up", () => {
    expect(studioAppSource).toContain('className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:flex-row"');
    expect(studioAppSource).toMatch(
      /data-testid="desktop-shell-rail-slot"[\s\S]*<Rail route=\{route\} \/>/,
    );
    expect(studioAppSource).not.toContain("flex-col lg:flex-row");
  });
});
