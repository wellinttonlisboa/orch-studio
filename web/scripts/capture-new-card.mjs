/** Capturas do diálogo Novo card (Ladle) para o relatório e o PR. */
import { spawn } from "node:child_process";
import net from "node:net";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const OUT = path.resolve(webRoot, "../docs/design/screenshots");

const stories = [
  ["new-card--escrever", "novocard-escrever.png"],
  ["new-card--bug", "novocard-bug.png"],
  ["new-card--tracker", "novocard-tracker.png"],
  ["new-card--bloqueado", "novocard-bloqueado.png"],
  ["new-card--escrever", "novocard-validacao.png", "validacao"],
  ["new-card--enviando", "novocard-enviando.png"],
  ["new-card--sucesso", "novocard-sucesso.png"],
  ["new-card--erro", "novocard-erro.png", "erro"],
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

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const addr = s.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      s.close(() => resolve(port));
    });
  });
}

async function assertNotBlank(file) {
  const fs = await import("node:fs/promises");
  const buf = await fs.readFile(file);
  if (buf.length < 12_000) throw new Error(`Captura suspeita (muito pequena): ${file}`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  await new Promise((resolve, reject) => {
    const build = spawn("npm", ["run", "ladle:build"], { cwd: webRoot, stdio: "inherit" });
    build.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("ladle:build falhou"))));
  });
  const port = String(await freePort());
  const base = `http://127.0.0.1:${port}/`;
  const preview = spawn("npx", ["ladle", "preview", "--host", "127.0.0.1", "--port", port], {
    cwd: webRoot,
    stdio: "ignore",
  });
  await waitFor(base, 90_000);
  await new Promise((r) => setTimeout(r, 2000));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(() => {
    localStorage.setItem("orch-studio-lang", "pt");
  });
  for (const [story, file, action] of stories) {
    await page.goto(`${base}?story=${story}`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await page.waitForSelector('[role="dialog"]', { timeout: 45_000, state: "visible" }).catch(() => {
      throw new Error(`Diálogo não apareceu na story ${story}`);
    });
    if (story.includes("tracker")) {
      const tracker = page.getByRole("radio", { name: /Do tracker/i });
      if (await tracker.count()) await tracker.click();
      const input = page.getByPlaceholder(/Buscar ou filtrar/i);
      if (await input.count()) await input.fill("pix");
      await page.waitForTimeout(1400);
    }
    if (story.includes("bug")) {
      const bug = page.getByRole("radio", { name: /^bug$/i });
      if (await bug.count()) await bug.click();
    }
    if (action === "validacao") {
      await page.getByTestId("new-card-submit").click();
      await page.waitForSelector("text=Informe um título", { timeout: 10_000 });
    }
    if (action === "erro") {
      await page.getByRole("combobox").first().waitFor({ timeout: 15_000 });
      await page.getByPlaceholder(/O que muda/i).fill("Pagamento por Pix");
      await page.getByTestId("new-card-submit").click();
      await page.waitForSelector('[role="alert"]', { timeout: 12_000 });
    }
    if (story.includes("enviando") || story.includes("sucesso")) {
      await page.waitForTimeout(story.includes("enviando") ? 2200 : 2800);
    } else {
      await page.waitForTimeout(1200);
    }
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
