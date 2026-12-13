/** Capturas da tela Sprints (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["sprints--lista", "sprints-lista.png"],
  ["sprints--detalhe", "sprints-detalhe.png"],
  ["sprints--vazio", "sprints-vazio.png"],
  ["sprints--sem-hoje", "sprints-sem-hoje.png"],
  ["sprints--carregando", "sprints-carregando.png"],
  ["sprints--erro", "sprints-erro.png"],
  ["sprints--remover", "sprints-remover-dialog.png"],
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
  const port = "61029";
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
    await page.waitForTimeout(story.includes("carregando") ? 400 : 1200);
    const out = path.join(OUT, file);
    await page.screenshot({ path: out, fullPage: true });
    await assertNotBlank(out);
    console.log("ok", file);
  }
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
