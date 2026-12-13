/** Capturas da tela Agente ao vivo (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["live--rodando", "aovivo-rodando.png"],
  ["live--terminou", "aovivo-terminou.png"],
  ["live--erro", "aovivo-erro.png"],
  ["live--nenhuma", "aovivo-sem-execucao.png"],
  ["live--carregando", "aovivo-carregando.png"],
  ["live--desconectado", "aovivo-desconectado.png"],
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
  const port = "61028";
  const base = `http://127.0.0.1:${port}/`;
  await new Promise((resolve, reject) => {
    const build = spawn("npm", ["run", "ladle:build"], { cwd: webRoot, stdio: "inherit" });
    build.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("ladle:build falhou"))));
  });
  const preview = spawn("npx", ["ladle", "preview", "--host", "127.0.0.1", "--port", port], {
    cwd: webRoot,
    stdio: "pipe",
  });
  await waitFor(base, 90_000);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  for (const [story, file] of stories) {
    await page.goto(`${base}?story=${story}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(story.includes("carregando") ? 400 : 1200);
    const shot = await page.screenshot({ path: path.join(OUT, file) });
    if (!shot?.length || shot.length < 20_000) {
      throw new Error(`captura suspeita (muito pequena): ${file}`);
    }
  }
  await browser.close();
  preview.kill("SIGTERM");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
