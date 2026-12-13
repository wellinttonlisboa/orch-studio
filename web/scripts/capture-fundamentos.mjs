/** Capturas do catálogo e shell Ladle para o relatório de fundamentos. */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../../docs/design/screenshots");
mkdirSync(outDir, { recursive: true });

const base = process.argv[2] ?? "http://127.0.0.1:61000";
const shots = [
  ["design-system-component-catalog--component-catalog", "fundamentos-catalogo.png"],
  ["design-system-shell-preview--shell-preview", "fundamentos-shell.png"],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
for (const [story, file] of shots) {
  await page.goto(`${base}/?story=${story}`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.waitForTimeout(800);
  const path = resolve(outDir, file);
  await page.screenshot({ path, fullPage: true });
  console.log(path);
}
await browser.close();
