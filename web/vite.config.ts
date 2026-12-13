// Build de produção em scripts/orchstudio/interface/web (orch serve). Dev com proxy de /api para 4317.
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../scripts/orchstudio/interface/web");
const icons = ["icon.svg", "icon-256.png", "mark.svg", "orch-logo.png"];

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
      .replace(/href="\/assets\/icon\.svg"/g, 'href="/icon.svg"')
      .replace(/href="\/assets\/icon-256\.png"/g, 'href="/icon-256.png"');
    writeFileSync(indexPath, html);
    for (const stray of ["assets/icon.svg", "assets/icon-256.png"]) {
      const path = resolve(out, stray);
      if (existsSync(path)) rmSync(path);
    }
  };

  return {
    name: "orch-studio-package",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? "").split("?")[0]!.replace(/^\//, "");
        if (!icons.includes(name)) return next();
        const file = resolve(here, name);
        if (!existsSync(file)) return next();
        res.statusCode = 200;
        res.end(readFileSync(file));
      });
    },
    closeBundle() {
      copyIcons();
      fixBuiltIndex();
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
    environmentMatchGlobs: [["test/**/*.test.tsx", "jsdom"]],
    setupFiles: ["./test/setup.ts"],
  },
});
