/** Capturas do quadro do projeto (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["project-kanban--projeto-com-decisoes", "projeto-com-decisoes.png"],
  ["project-kanban--projeto-agentes", "projeto-agentes.png"],
  ["project-kanban--projeto-em-dia", "projeto-em-dia.png"],
  ["project-kanban--projeto-com-erro", "projeto-com-erro.png"],
  ["project-kanban--projeto-sem-cards-meus", "projeto-sem-cards-meus.png"],
  ["project-kanban--projeto-preparando", "projeto-preparando.png"],
  ["project-kanban--projeto-preparando-claude", "projeto-preparando-claude.png"],
  ["project-kanban--projeto-carregando", "projeto-carregando.png"],
  ["project-kanban--projeto-commitar", "projeto-commitar.png"],
];

async function waitFor(url, ms = 45_000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Servidor não respondeu em ${url}`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const port = "61025";
  const base = `http://127.0.0.1:${port}/`;
  const preview = spawn("npx", ["ladle", "serve", "--host", "127.0.0.1", "--port", port], {
    cwd: webRoot,
    stdio: "pipe",
  });
  await waitFor(base, 90_000);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  for (const [story, file] of stories) {
    await page.goto(`${base}?story=${encodeURIComponent(story)}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page
      .waitForSelector(".kanban-page, .project-setup, .animate-shimmer, .empty-state", { timeout: 35_000 })
      .catch(() => {});
    await page.waitForTimeout(story.includes("carregando") ? 700 : 2800);
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
  }
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
