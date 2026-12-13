/** Capturas dos popovers e modais (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["popovers--menu-novo", "popovers-menu-novo.png", '[role="menu"]'],
  ["popovers--menu-projeto", "popovers-menu-projeto.png", '[role="menu"]'],
  ["popovers--menu-conta", "popovers-menu-conta.png", '[role="menu"]'],
  ["popovers--popover-atualizacao", "popovers-atualizacao.png", '[role="dialog"]'],
  ["popovers--dialog-detalhes", "popovers-detalhes-card.png", '[role="dialog"]'],
  ["popovers--dialog-confirmar", "popovers-confirmar.png", '[role="dialog"]'],
  ["popovers--toast-aviso", "popovers-toast.png", '[role="status"]'],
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
  const port = "61025";
  const base = `http://127.0.0.1:${port}/`;
  const preview = spawn("npx", ["ladle", "preview", "--host", "127.0.0.1", "--port", port], {
    cwd: webRoot,
    stdio: "pipe",
  });
  try {
    await waitFor(base, 60_000);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 820 } });
    for (const [story, file, selector] of stories) {
      await page.goto(`${base}?story=${story}`, { waitUntil: "networkidle", timeout: 120_000 });
      await page.waitForSelector(selector, { timeout: 45_000 });
      await page.waitForTimeout(300);
      const dest = path.join(OUT, file);
      await page.screenshot({ path: dest, fullPage: false });
      await assertNotBlank(dest);
      console.log("ok", file);
    }
    await browser.close();
  } finally {
    preview.kill("SIGTERM");
  }
  console.log(`Screenshots in ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
