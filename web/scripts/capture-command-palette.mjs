/** Capturas da paleta ⌘K (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["command-palette--aberta", "paleta-aberta.png"],
  ["command-palette--buscando", "paleta-buscando.png"],
  ["command-palette--acoes-bloqueadas", "paleta-acoes-bloqueadas.png"],
  ["command-palette--nada-encontrado", "paleta-nada-encontrado.png"],
  ["command-palette--erro", "paleta-erro.png"],
  ["command-palette--teclado", "paleta-teclado.png"],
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
  const buf = await readFile(file);
  const sample = buf.subarray(0, Math.min(buf.length, 24_000));
  const unique = new Set(sample);
  if (unique.size < 32) throw new Error(`Captura provavelmente em branco: ${file}`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const port = process.env.LADLE_PORT || "61024";
  const base = `http://127.0.0.1:${port}/`;
  let preview = null;
  try {
    await waitFor(base, 3_000);
  } catch {
    preview = spawn("npx", ["ladle", "preview", "--host", "127.0.0.1", "--port", port], {
      cwd: webRoot,
      stdio: "ignore",
    });
    await waitFor(base, 90_000);
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const [story, file] of stories) {
    await page.goto(`${base}?story=${encodeURIComponent(story)}`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await page.waitForSelector('[role="dialog"][aria-label*="Paleta"]', { timeout: 45_000 });
    await page.waitForTimeout(1200);
    const out = path.join(OUT, file);
    await page.screenshot({ path: out, fullPage: true });
    await assertNotBlank(out);
  }
  await browser.close();
  preview?.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
