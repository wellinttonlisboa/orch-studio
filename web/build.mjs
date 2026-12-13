// Builds Orch Studio into the Python package (scripts/orchstudio/interface/web), served by `orch serve`.
import { build, context } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../scripts/orchstudio/interface/web");
const watch = process.argv.includes("--watch");
// node_modules of this folder first; a machine-wide tool folder only as a fallback (offline builds).
const nodePaths = [resolve(here, "node_modules"), "/opt/npm-tools/node_modules"].filter(existsSync);

rmSync(out, { recursive: true, force: true });
mkdirSync(resolve(out, "assets"), { recursive: true });
cpSync(resolve(here, "index.html"), resolve(out, "index.html"));
for (const icon of ["icon.svg", "icon-256.png", "mark.svg", "orch-logo.png"])
  cpSync(resolve(here, icon), resolve(out, icon));
writeFileSync(
  resolve(out, "__init__.py"),
  '"""Orch Studio, built from web/ (npm run build). Served by orch serve."""\n',
);

const options = {
  entryPoints: { app: resolve(here, "src/main.tsx") },
  outdir: resolve(out, "assets"),
  bundle: true,
  format: "esm",
  target: ["es2022", "safari16"],
  jsx: "automatic",
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  legalComments: "none",
  nodePaths,
  define: { "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production") },
  logLevel: "info",
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
