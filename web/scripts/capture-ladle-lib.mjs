/**
 * Shared Ladle screenshot helpers: production build + preview, story-only canvas, QA guards.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const { PNG } = require("pngjs");

const _here = path.dirname(fileURLToPath(import.meta.url));

export const LOCALES = [
  { id: "pt-BR", lang: "pt" },
  { id: "en", lang: "en" },
  { id: "es", lang: "es" },
];

export function webRootFrom(metaUrl) {
  return path.resolve(path.dirname(fileURLToPath(metaUrl)), "..");
}

export async function waitForHttp(url, ms = 90_000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server did not respond at ${url}`);
}

export async function ensureLadleBuild(webRoot) {
  await new Promise((resolve, reject) => {
    const child = spawn("npx", ["ladle", "build"], { cwd: webRoot, stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ladle build exited ${code}`))));
  });
}

export function startLadlePreview(webRoot, port) {
  const child = spawn("npx", ["ladle", "preview", "--host", "127.0.0.1", "--port", String(port)], {
    cwd: webRoot,
    stdio: "pipe",
  });
  return child;
}

export function storyUrl(base, story, localeId) {
  const u = new URL(base);
  u.searchParams.set("story", story);
  u.searchParams.set("mode", "preview");
  u.searchParams.set("lang", localeId);
  return u.toString();
}

const LOCALE_TEXT_PROBES = {
  pt: [
    "Precisa de você",
    "Custo de IA",
    "Agentes trabalhando",
    "Bom dia",
    "Boa tarde",
    "Iniciando",
    "Orch Studio",
    "Orch",
  ],
  en: ["Needs you", "AI cost", "Agents working", "Good morning", "Good afternoon", "Starting", "Orch Studio", "Orch"],
  es: ["Te necesita", "Costo de IA", "Buenos días", "Buenas tardes", "Iniciando", "Orch Studio", "Orch"],
};

/** Fail when the story canvas has no real app styles (Tailwind theme / Inter / utilities). */
export async function assertStylesApplied(page) {
  const ok = await page.evaluate(() => {
    const root = document.getElementById("ladle-root");
    if (!root || root.innerHTML.length < 80) return { ok: false, why: "empty-root" };
    const sample =
      root.querySelector(".home-page, .doctor-stack, .sprints-stack, .kanban-page, [class*='bg-bg'], main") ??
      root.firstElementChild;
    if (!sample) return { ok: false, why: "no-sample" };
    const cs = getComputedStyle(sample);
    const font = cs.fontFamily || "";
    const themeBg = getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim();
    const fontOk = /inter|ui-sans-serif|system-ui/i.test(font);
    const themeOk = themeBg.length > 0;
    const flexProbe = root.querySelector(".flex, .home-page, .kanban-page");
    const flexOk = !flexProbe || /flex|grid/.test(getComputedStyle(flexProbe).display);
    const layout = root.querySelector(".home-layout, .kanban-scroll");
    const layoutOk = !layout || /grid|flex/.test(getComputedStyle(layout).display);
    return {
      ok: fontOk && themeOk && flexOk && layoutOk,
      why: { font, themeBg, fontOk, themeOk, flexOk, layoutOk },
    };
  });
  if (!ok.ok) throw new Error(`Tailwind/theme not applied: ${JSON.stringify(ok.why)}`);
}

export async function assertLocaleVisible(page, lang, { optional = false } = {}) {
  const probes = LOCALE_TEXT_PROBES[lang] ?? LOCALE_TEXT_PROBES.pt;
  try {
    await page.waitForFunction(
      (want) => {
        const text = document.getElementById("ladle-root")?.textContent ?? "";
        return want.some((s) => text.includes(s));
      },
      probes,
      { timeout: optional ? 6_000 : 25_000 },
    );
  } catch (error) {
    const storageLang = await page.evaluate(() => localStorage.getItem("orch-studio-lang"));
    if (storageLang !== lang) throw error;
    if (!optional) throw error;
  }
}

export async function waitForStory(page, selector, timeout = 60_000) {
  if (selector) {
    const parts = selector.split(",").map((s) => s.trim());
    let lastErr;
    for (const sel of parts) {
      try {
        await page.waitForSelector(sel, { state: "visible", timeout });
        lastErr = undefined;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (lastErr) throw lastErr;
  }
  await page.waitForFunction(() => document.getElementById("ladle-root")?.innerHTML?.length > 100, null, {
    timeout,
  });
  await page.waitForFunction(() => document.documentElement.getAttribute("data-mode") === "preview", null, {
    timeout: 15_000,
  });
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForFunction(
    () => {
      const att = document.querySelector(".home-attention");
      if (att && att.getBoundingClientRect().width < 700) return false;
      const layout = document.querySelector(".home-layout, .kanban-page");
      if (!layout) return true;
      if (layout.classList.contains("home-layout")) {
        const cols = getComputedStyle(layout).gridTemplateColumns;
        return cols && cols !== "none" && !/^0px/.test(cols.trim());
      }
      const setup = document.querySelector(".kanban-setup");
      if (setup) return setup.getBoundingClientRect().height > 120;
      const board = document.querySelector(".kanban-col");
      if (board) {
        const page = document.querySelector(".kanban-page");
        return (page?.getBoundingClientRect().height ?? 0) > 400;
      }
      return true;
    },
    null,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(300);
}

/** Reject blank or broken PNG captures. */
export async function assertPngQuality(filePath) {
  const buf = await readFile(filePath);
  if (buf.length < 14_000) throw new Error(`Screenshot too small (${buf.length} bytes): ${filePath}`);
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;
  if (width < 200 || height < 200) throw new Error(`Screenshot dimensions too small ${width}x${height}: ${filePath}`);
  let nearWhite = 0;
  const step = Math.max(1, Math.floor((width * height) / 12_000));
  let i = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (i % step !== 0) continue;
      const idx = (width * y + x) << 2;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      if (r > 250 && g > 250 && b > 250) nearWhite++;
    }
  }
  const samples = Math.ceil((width * height) / step);
  if (nearWhite / samples > 0.97) throw new Error(`Screenshot is nearly all white: ${filePath}`);
}

export async function captureStoryFrame(
  page,
  {
    url,
    selector,
    outPath,
    lang = "pt",
    localeOptional = false,
    viewport = { width: 1440, height: 900 },
    screenshotSelector = null,
    minCanvasWidth = 1200,
  },
) {
  await page.setViewportSize(viewport);
  await page.goto(url, { waitUntil: "networkidle", timeout: 120_000 });
  await page.evaluate(() => {
    const raw = new URLSearchParams(location.search).get("lang");
    const store = raw === "en" || raw === "es" ? raw : "pt";
    localStorage.setItem("orch-studio-lang", store);
    document.documentElement.lang = store === "pt" ? "pt-BR" : store;
  });
  await page.reload({ waitUntil: "networkidle", timeout: 120_000 });
  await waitForStory(page, selector);
  await assertStylesApplied(page);
  await assertLocaleVisible(page, lang, { optional: localeOptional });
  const shotSel = screenshotSelector ?? selector;
  const target = shotSel ? page.locator(shotSel.split(",")[0].trim()).first() : page.locator("#ladle-root");
  const box = await target.boundingBox();
  if (!shotSel && (!box || box.width < minCanvasWidth)) {
    throw new Error(`Preview canvas too narrow (${box?.width ?? 0}px)`);
  }
  if (shotSel && (!box || box.width < 200 || box.height < 200)) {
    throw new Error(`Shot target too small (${box?.width ?? 0}x${box?.height ?? 0}px): ${shotSel}`);
  }
  await target.screenshot({ path: outPath, animations: "disabled" });
  await assertPngQuality(outPath);
}

export async function withLadleCapture(webRoot, port, fn) {
  if (process.env.SKIP_LADLE_BUILD !== "1") await ensureLadleBuild(webRoot);
  const base = `http://127.0.0.1:${port}/`;
  const server = startLadlePreview(webRoot, port);
  try {
    await waitForHttp(base);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await fn({ page, base, webRoot });
    } finally {
      await browser.close();
    }
  } finally {
    server.kill("SIGTERM");
  }
}
