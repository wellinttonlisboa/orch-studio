/** Capturas da tela Revisão (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["review--geral", "revisao-geral.png"],
  ["review--guiada", "revisao-guiada.png"],
  ["review--testes", "revisao-testes.png"],
  ["review--rastreio", "revisao-rastreio.png"],
  ["review--tempo", "revisao-tempo.png"],
  ["review--custos", "revisao-custos.png"],
  ["review--vazio", "revisao-vazio.png"],
  ["review--carregando", "revisao-carregando.png"],
  ["review--erro", "revisao-erro.png"],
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
  const port = "61027";
  const base = `http://127.0.0.1:${port}/`;
  const preview = spawn("npx", ["ladle", "serve", "--host", "127.0.0.1", "--port", port], {
    cwd: webRoot,
    stdio: "pipe",
  });
  await waitFor(base, 90_000);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  for (const [story, file] of stories) {
    await page.goto(`${base}?story=${story}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(story.includes("carregando") ? 400 : 1200);
    await page.screenshot({ path: path.join(OUT, file) });
  }
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
