import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export type SourceHit = { file: string; line: number; detail: string };

export function webSrcRoot(webRoot: string): string {
  return join(webRoot, "src");
}

export function walkSourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walkSourceFiles(full, out);
    else if (/\.(ts|tsx|css)$/.test(name)) out.push(full);
  }
  return out;
}

export function relFromSrc(srcRoot: string, abs: string): string {
  return relative(srcRoot, abs).split("\\").join("/");
}

export function readLines(abs: string): string[] {
  return readFileSync(abs, "utf8").split("\n");
}
