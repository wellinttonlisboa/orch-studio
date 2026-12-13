/** Capturas da splash (Ladle preview) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["splash--splash-iniciando", "splash-iniciando.png"],
  ["splash--splash-erro", "splash-erro-servidor.png"],
  ["splash--splash-sem-chave", "splash-sem-chave.png"],
  ["splash--splash-movimento-reduzido", "splash-movimento-reduzido.png"],
];

async function waitFor(url, ms = 30_000) {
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
  const preview = spawn("npx", ["ladle", "preview", "--port", "61021"], {
    cwd: webRoot,
    stdio: "pipe",
  });
  await waitFor("http://127.0.0.1:61021/");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [story, file] of stories) {
    await page.goto(`http://127.0.0.1:61021/?story=${story}`);
    await page.waitForSelector(".splash-screen", { timeout: 20_000 });
    await page.waitForTimeout(400);
    await page.locator(".splash-screen").screenshot({ path: path.join(OUT, file) });
    console.log("saved", file);
  }
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
