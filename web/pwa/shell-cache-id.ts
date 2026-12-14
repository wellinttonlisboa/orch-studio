import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Relative paths whose bytes define the shell cache generation (fixed asset names in orch serve). */
export const SHELL_CACHE_INPUTS = ["index.html", "assets/app.js", "assets/app.css"] as const;

export function computeShellCacheId(outDir: string): string {
  const hash = createHash("sha256");
  for (const rel of SHELL_CACHE_INPUTS) {
    hash.update(readFileSync(resolve(outDir, rel)));
  }
  return `orch-studio-shell-${hash.digest("hex").slice(0, 16)}`;
}

export const SHELL_URLS = [
  "/index.html",
  "/assets/app.js",
  "/assets/app.css",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
] as const;
