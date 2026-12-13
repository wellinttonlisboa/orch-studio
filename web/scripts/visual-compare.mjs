/** Capturas da tela splash (sem token) para comparar main × F3. */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../../docs/refatoracao-f3/screenshots");
mkdirSync(outDir, { recursive: true });

const shots = [
  {
    label: "splash-antes-main",
    url: "http://127.0.0.1:8765/",
  },
  {
    label: "splash-depois-f3",
    url: "http://127.0.0.1:8766/",
  },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

for (const shot of shots) {
  await page.goto(shot.url, { waitUntil: "networkidle" });
  await page.screenshot({ path: resolve(outDir, `${shot.label}.png`), fullPage: true });
}

await browser.close();
console.log(`Capturas em ${outDir}`);
