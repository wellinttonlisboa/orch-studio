/**
 * Playwright helpers for screenshots against `vite preview` (production CSS bundle).
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const { PNG } = require("pngjs");

export const LOCALES = [
  { id: "pt-BR", lang: "pt", storage: "pt" },
  { id: "en", lang: "en", storage: "en" },
  { id: "es", lang: "es", storage: "es" },
];

const EXPECTED_BG = { r: 7, g: 10, b: 22 };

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

export async function ensureProductionBuild(webRoot) {
  if (process.env.SKIP_VITE_BUILD === "1") return;
  await new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "build"], { cwd: webRoot, stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`vite build exited ${code}`))));
  });
}

export function startVitePreview(webRoot, port) {
  return spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", String(port), "--bypass-lock"], {
    cwd: webRoot,
    stdio: "pipe",
  });
}

export function startMockOrchApi(webRoot) {
  return spawn("node", ["scripts/fixtures/mock-orch-api-server.mjs"], {
    cwd: webRoot,
    stdio: "pipe",
    env: { ...process.env, ORCH_API_PORT: "4317" },
  });
}

function parseRgb(rgb) {
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(rgb ?? "");
  if (!m) return null;
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
}

function near(a, b, tol = 18) {
  return Math.abs(a - b) <= tol;
}

/** Fail when Tailwind theme CSS is missing or native button styles dominate. */
export async function assertAppStylesApplied(page) {
  const report = await page.evaluate(() => {
    const themeBg = getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim();
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const cssLink = document.querySelector('link[href*="app.css"]');
    const hasAppCss = !!cssLink;
    const shell = document.querySelector(".orch-app-shell, .home-page, nav.mobile-tabbar, nav.rail");
    const shellDisplay = shell ? getComputedStyle(shell).display : "";
    const tabbar = document.querySelector("nav.mobile-tabbar");
    const tabbarPos = tabbar ? getComputedStyle(tabbar).position : "";
    const tabbarGrid = tabbar ? getComputedStyle(tabbar).gridTemplateColumns : "";
    const btn = document.querySelector("button.mobile-touch");
    const btnAppearance = btn ? getComputedStyle(btn).appearance || getComputedStyle(btn).webkitAppearance || "" : "";
    const unstyledButton = !!btn && (btnAppearance === "button" || btnAppearance === "push-button");
    return {
      themeBg,
      bodyBg,
      hasAppCss,
      shellDisplay,
      tabbarPos,
      tabbarGrid,
      btnAppearance: btnAppearance,
      unstyledButton,
    };
  });

  if (!report.hasAppCss) {
    throw new Error("app.css stylesheet link missing — build may not have loaded");
  }
  if (report.themeBg !== "#070a16" && report.themeBg !== "rgb(7, 10, 22)") {
    throw new Error(`--color-bg expected #070a16, got "${report.themeBg}"`);
  }
  const rgb = parseRgb(report.bodyBg);
  if (!rgb || !near(rgb.r, EXPECTED_BG.r) || !near(rgb.g, EXPECTED_BG.g) || !near(rgb.b, EXPECTED_BG.b)) {
    throw new Error(`body background not dark theme (${report.bodyBg})`);
  }
  if (report.unstyledButton) {
    throw new Error(`default-styled control detected (appearance=${report.btnAppearance})`);
  }
  if (report.tabbarPos && report.tabbarPos !== "fixed") {
    throw new Error(`mobile tab bar position expected fixed, got ${report.tabbarPos}`);
  }
  if (report.tabbarGrid && !report.tabbarGrid.includes(" ")) {
    throw new Error(`mobile tab bar grid columns look wrong: ${report.tabbarGrid}`);
  }
}

export async function assertPngViewport(filePath, width, height, slack = 4) {
  const buf = await readFile(filePath);
  if (buf.length < 20_000) throw new Error(`Screenshot too small (${buf.length} bytes): ${filePath}`);
  const png = PNG.sync.read(buf);
  if (Math.abs(png.width - width) > slack || Math.abs(png.height - height) > slack) {
    throw new Error(`Expected ${width}x${height}, got ${png.width}x${png.height}: ${filePath}`);
  }
}

export async function waitForStudioReady(
  page,
  { expectTabBar = false, expectDesktopRail = false, tablet = false } = {},
) {
  await page.waitForSelector(".orch-app-shell", { state: "attached", timeout: 90_000 });
  await page.waitForFunction(() => !document.querySelector(".splash-screen"), null, { timeout: 90_000 });
  await page.waitForFunction(() => document.fonts?.ready, null, { timeout: 15_000 }).catch(() => {});
  if (expectTabBar) {
    await page.waitForSelector("nav.mobile-tabbar", { state: "visible", timeout: 30_000 });
  }
  if (expectDesktopRail) {
    await page.waitForSelector("nav.rail", { state: "visible", timeout: 30_000 });
    await page.waitForSelector(".home-page", { state: "visible", timeout: 30_000 });
  }
  if (tablet) {
    await page.waitForSelector(".tablet-rail", { state: "visible", timeout: 30_000 });
    await page.waitForSelector("header.shell-topbar", { state: "visible", timeout: 30_000 });
  }
  await page.waitForTimeout(400);
}

export async function captureViewport(page, { outPath, width, height }) {
  await page.setViewportSize({ width, height });
  await assertAppStylesApplied(page);
  await page.screenshot({ path: outPath, fullPage: false, animations: "disabled" });
  await assertPngViewport(outPath, width, height);
}

export async function withVitePreview(webRoot, port, fn) {
  await ensureProductionBuild(webRoot);
  const base = `http://127.0.0.1:${port}/`;
  const api = startMockOrchApi(webRoot);
  const server = startVitePreview(webRoot, port);
  try {
    await waitForHttp(`http://127.0.0.1:4317/api/session`);
    await waitForHttp(base);
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await fn({ page, base, webRoot, context });
    } finally {
      await browser.close();
    }
  } finally {
    server.kill("SIGKILL");
    api.kill("SIGKILL");
  }
}

export function appUrl(base, pathname) {
  const u = new URL(pathname, base);
  u.hash = `token=${encodeURIComponent("screenshot")}`;
  return u.toString();
}

export async function primeAppLocale(page, localeId, storageLang) {
  await page.addInitScript(
    ({ storage, htmlLang, theme }) => {
      localStorage.setItem("orch-studio-lang", storage);
      localStorage.setItem("orch-studio-app-theme", theme);
      localStorage.setItem("orch-studio-seen", "1");
      sessionStorage.setItem("orch-studio-seen", "1");
      document.documentElement.lang = htmlLang;
      document.documentElement.dataset.theme = theme;
    },
    {
      storage: storageLang,
      htmlLang: localeId,
      theme: "dark",
    },
  );
}
