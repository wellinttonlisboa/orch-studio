/** Capturas da home (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["home--home-com-decisoes", "home-com-decisoes.png"],
  ["home--home-agentes", "home-agentes.png"],
  ["home--home-em-dia", "home-em-dia.png"],
  ["home--home-com-erro", "home-com-erro.png"],
  ["home--home-primeiro-uso", "home-primeiro-uso.png"],
  ["home--home-carregando", "home-carregando.png"],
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
  const port = "61024";
  const base = `http://127.0.0.1:${port}/`;
  const preview = spawn("npx", ["ladle", "serve", "--host", "127.0.0.1", "--port", port], {
    cwd: webRoot,
    stdio: "pipe",
  });
  await waitFor(base, 60_000);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const [story, file] of stories) {
    await page.goto(`${base}?story=${encodeURIComponent(story)}`);
    await page.waitForSelector(".home-page, .animate-shimmer", { timeout: 25_000 }).catch(() => {});
    await page.waitForTimeout(story.includes("carregando") ? 800 : 2500);
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
  }
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
