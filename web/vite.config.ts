// Build de produção em scripts/orchstudio/interface/web (orch serve). Dev com proxy de /api para 4317.
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../scripts/orchstudio/interface/web");
const icons = ["icon.svg", "icon-256.png", "mark.svg", "orch-logo.png"];
function contentType(name: string): string | undefined {
  if (name.endsWith(".webmanifest")) return "application/manifest+json";
  if (name === "sw.js") return "text/javascript; charset=utf-8";
  return undefined;
}

function emitPwaAssets() {
  execSync(`node scripts/generate-pwa-icons.mjs ${JSON.stringify(out)}`, { cwd: here, stdio: "inherit" });
  cpSync(resolve(here, "manifest.webmanifest"), resolve(out, "manifest.webmanifest"));
  const version = JSON.parse(readFileSync(resolve(here, "package.json"), "utf-8")).version as string;
  const cacheId = `orch-studio-shell-v${version}`;
  const shell = [
    "/index.html",
    "/assets/app.js",
    "/assets/app.css",
    "/icon.svg",
    "/icon-192.png",
    "/icon-512.png",
    "/icon-maskable-512.png",
    "/apple-touch-icon.png",
    "/manifest.webmanifest",
  ];
  let sw = readFileSync(resolve(here, "sw-source.js"), "utf-8");
  sw = sw.replace("__ORCH_SW_CACHE__", cacheId).replace("__ORCH_SW_SHELL__", JSON.stringify(shell));
  writeFileSync(resolve(out, "sw.js"), sw);
}

/** Ícones na raiz do pacote Python, index.html com paths fixos e __init__.py (contrato do antigo build.mjs). */
function orchStudioPackage(): Plugin {
  const copyIcons = () => {
    for (const icon of icons) {
      cpSync(resolve(here, icon), resolve(out, icon));
    }
  };

  const fixBuiltIndex = () => {
    const indexPath = resolve(out, "index.html");
    if (!existsSync(indexPath)) return;
    let html = readFileSync(indexPath, "utf-8");
    html = html
      .replace(/href="\/assets\/manifest\.webmanifest"/g, 'href="/manifest.webmanifest"')
      .replace(/href="\/assets\/icon\.svg"/g, 'href="/icon.svg"')
      .replace(/href="\/assets\/icon-256\.png"/g, 'href="/icon-256.png"');
    writeFileSync(indexPath, html);
    for (const stray of ["assets/icon.svg", "assets/icon-256.png"]) {
      const path = resolve(out, stray);
      if (existsSync(path)) rmSync(path);
    }
  };

  const serveRootFile = (
    req: { url?: string },
    res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: Buffer) => void },
    next: () => void,
  ) => {
    const name = (req.url ?? "").split("?")[0]!.replace(/^\//, "");
    const roots = [
      ...icons,
      "manifest.webmanifest",
      ...["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"],
    ];
    if (!roots.includes(name)) return next();
    const file = resolve(here, name);
    const generated = resolve(here, "pwa-icons", name);
    const path = existsSync(file)
      ? file
      : existsSync(generated)
        ? generated
        : name === "manifest.webmanifest"
          ? resolve(here, "manifest.webmanifest")
          : null;
    if (!path || !existsSync(path)) return next();
    const ctype = contentType(name);
    res.statusCode = 200;
    if (ctype) res.setHeader("Content-Type", ctype);
    res.end(readFileSync(path));
  };

  return {
    name: "orch-studio-package",
    configureServer(server) {
      server.middlewares.use((req, res, next) => serveRootFile(req, res, next));
    },
    async closeBundle() {
      copyIcons();
      fixBuiltIndex();
      emitPwaAssets();
      const strayManifest = resolve(out, "assets/manifest.webmanifest");
      if (existsSync(strayManifest)) rmSync(strayManifest);
      writeFileSync(
        resolve(out, "__init__.py"),
        '"""Orch Studio, built from web/ (npm run build). Served by orch serve."""\n',
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), orchStudioPackage()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4317",
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    outDir: out,
    emptyOutDir: true,
    target: "es2022",
    cssCodeSplit: false,
    rolldownOptions: {
      output: {
        codeSplitting: false,
        entryFileNames: "assets/app.js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: (info) => {
          const name = info.names?.[0] ?? info.name ?? "";
          if (name.endsWith(".css")) return "assets/app.css";
          return "assets/[name][extname]";
        },
      },
    },
  },
  test: {
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    environment: "node",
    setupFiles: ["./test/setup.ts"],
  },
});
