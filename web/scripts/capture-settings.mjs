/** Capturas da tela Configurações (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["settings--perfil", "configuracoes-perfil.png"],
  ["settings--interface", "configuracoes-interface.png"],
  ["settings--modelos", "configuracoes-modelos.png"],
  ["settings--fluxo", "configuracoes-fluxo.png"],
  ["settings--carregando", "configuracoes-carregando.png"],
  ["settings--erro-salvar", "configuracoes-erro-salvar.png"],
  ["settings--validacao", "configuracoes-validacao.png"],
  ["settings--salvo", "configuracoes-salvo.png"],
  ["settings--tema-claro", "configuracoes-tema-claro.png"],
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
  try {
    await waitFor(base);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1200, height: 720 } });
    for (const [story, file] of stories) {
      await page.goto(`${base}?story=${story}`);
      await page.waitForTimeout(600);
      const dest = path.join(OUT, file);
      await page.screenshot({ path: dest });
      await assertNotBlank(dest);
      console.log("ok", file);
    }
    await browser.close();
  } finally {
    preview.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
