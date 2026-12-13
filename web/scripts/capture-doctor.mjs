/** Capturas da tela Doctor (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["doctor--parado", "doctor-parado.png"],
  ["doctor--contexto", "doctor-contexto.png"],
  ["doctor--primeira", "doctor-primeira.png"],
  ["doctor--avisos", "doctor-avisos.png"],
  ["doctor--tudo-ok", "doctor-tudo-ok.png"],
  ["doctor--verificando", "doctor-verificando.png"],
  ["doctor--carregando", "doctor-carregando.png"],
  ["doctor--erro", "doctor-erro.png"],
  ["doctor--dialogo-avisos", "doctor-dialogo-avisos.png"],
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

async function assertNotBlank(file) {
  const fs = await import("node:fs/promises");
  const buf = await fs.readFile(file);
  if (buf.length < 12_000) throw new Error(`Captura suspeita (muito pequena): ${file}`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const port = "61028";
  const base = `http://127.0.0.1:${port}/`;
  const preview = spawn("npx", ["ladle", "preview", "--host", "127.0.0.1", "--port", port], {
    cwd: webRoot,
    stdio: "pipe",
  });
  await waitFor(base, 90_000);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  for (const [story, file] of stories) {
    await page.goto(`${base}?story=${story}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    if (story.includes("carregando")) {
      await page.waitForSelector(".doctor-stack--loading", { timeout: 30_000 });
    } else if (story.includes("erro")) {
      await page.waitForSelector("text=Servidor não responde", { timeout: 30_000 });
    } else if (story.includes("dialogo")) {
      await page.waitForSelector('[role="dialog"]', { timeout: 30_000 });
    } else {
      await page.waitForSelector(".doctor-head, .doctor-stack", { timeout: 30_000 });
    }
    await page.waitForTimeout(1500);
    const out = path.join(OUT, file);
    await page.screenshot({ path: out });
    await assertNotBlank(out);
  }
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
