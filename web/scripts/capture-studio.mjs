/** Captura uma rota do Studio servido pelo orch (URL com #token=). */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../../docs/refatoracao-f3/screenshots");
mkdirSync(outDir, { recursive: true });

const url = process.argv[2];
const file = process.argv[3];
if (!url || !file) {
  console.error("Uso: node capture-studio.mjs <url> <arquivo.png>");
  process.exit(1);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(outDir, file), fullPage: true });
await browser.close();
console.log(resolve(outDir, file));
