/**
 * Playwright screenshots for the mobile shell using the production Vite build.
 * Output: docs/design/screenshots/mobile-shell-*.{pt-BR,en,es}.png
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  LOCALES,
  appUrl,
  captureViewport,
  primeAppLocale,
  waitForStudioReady,
  webRootFrom,
  withVitePreview,
} from "./capture-app-lib.mjs";

const webRoot = webRootFrom(import.meta.url);
const OUT = path.resolve(webRoot, "../docs/design/screenshots");
const port = Number(process.env.PREVIEW_PORT || 4173);

const SHOTS = [
  {
    file: "mobile-shell-phone",
    width: 390,
    height: 844,
    pathname: "/attention",
    expectTabBar: true,
    expectDesktopRail: false,
    tablet: false,
  },
  {
    file: "mobile-shell-tablet",
    width: 768,
    height: 1024,
    pathname: "/attention",
    expectTabBar: false,
    expectDesktopRail: false,
    tablet: true,
  },
  {
    file: "mobile-shell-desktop",
    width: 1440,
    height: 900,
    pathname: "/",
    expectTabBar: false,
    expectDesktopRail: true,
    tablet: false,
  },
];

async function main() {
  await mkdir(OUT, { recursive: true });
  await withVitePreview(webRoot, port, async ({ page, base }) => {
    for (const shot of SHOTS) {
      for (const loc of LOCALES) {
        const file = `${shot.file}.${loc.id}.png`;
        const dest = path.join(OUT, file);
        await primeAppLocale(page, loc.id, loc.storage);
        const url = appUrl(base, shot.pathname);
        await page.setViewportSize({ width: shot.width, height: shot.height });
        await page.goto(url, { waitUntil: "load", timeout: 120_000 });
        await waitForStudioReady(page, {
          expectTabBar: shot.expectTabBar,
          expectDesktopRail: shot.expectDesktopRail,
          tablet: shot.tablet,
        });
        await captureViewport(page, { outPath: dest, width: shot.width, height: shot.height });
        console.log("ok", file);
      }
    }
  });
  console.log(`Wrote ${SHOTS.length * LOCALES.length} files under ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
