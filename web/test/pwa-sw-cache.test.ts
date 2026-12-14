import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeShellCacheId } from "../pwa/shell-cache-id.ts";

function writeShellFixture(dir: string, appJsBody = "console.log('a')") {
  writeFileSync(join(dir, "index.html"), "<!doctype html><html></html>");
  const jsPath = join(dir, "assets", "app.js");
  mkdirSync(dirname(jsPath), { recursive: true });
  writeFileSync(jsPath, appJsBody);
  writeFileSync(join(dir, "assets", "app.css"), "body{}");
}

describe("PWA shell cache id", () => {
  it("changes when built shell asset content changes", () => {
    const dir = mkdtempSync(join(tmpdir(), "orch-shell-"));
    writeShellFixture(dir, "v1");
    const first = computeShellCacheId(dir);
    writeShellFixture(dir, "v2");
    const second = computeShellCacheId(dir);
    expect(first).toMatch(/^orch-studio-shell-[0-9a-f]{16}$/);
    expect(second).toMatch(/^orch-studio-shell-[0-9a-f]{16}$/);
    expect(first).not.toBe(second);
  });

  it("is not tied to package version alone", () => {
    const dir = mkdtempSync(join(tmpdir(), "orch-shell-"));
    writeShellFixture(dir, "same");
    const id = computeShellCacheId(dir);
    expect(id).not.toMatch(/orch-studio-shell-v\d/);
  });
});

describe("service worker shell fetch policy", () => {
  it("uses network-first for shell HTML and keeps /api out of the worker", () => {
    const src = readFileSync(join(import.meta.dirname, "../sw-source.js"), "utf-8");
    expect(src).toMatch(/url\.pathname\.startsWith\("\/api"\)/);
    expect(src).toMatch(/isShellHtml/);
    expect(src).toMatch(/networkFirst\(request\)/);
    expect(src).not.toMatch(/orch-studio-shell-v\$\{/);
  });

  it("deletes older orch-studio-shell caches on activate", () => {
    const src = readFileSync(join(import.meta.dirname, "../sw-source.js"), "utf-8");
    expect(src).toContain('k.startsWith("orch-studio-shell-")');
    expect(src).toContain("caches.delete(k)");
  });
});
