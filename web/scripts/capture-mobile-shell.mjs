/**
 * Playwright screenshots for PR1 mobile shell (phone, tablet, desktop reference).
 * Output: docs/design/screenshots/mobile-shell-*.{pt-BR,en,es}.png
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { LOCALES, captureStoryFrame, storyUrl, webRootFrom, withLadleCapture } from "./capture-ladle-lib.mjs";

const webRoot = webRootFrom(import.meta.url);
const OUT = path.resolve(webRoot, "../docs/design/screenshots");
const port = Number(process.env.LADLE_PORT || 61241);

const SHOTS = [
  { story: "mobile-shell--phone-shell", file: "mobile-shell-phone", width: 390, height: 844 },
  { story: "mobile-shell--tablet-shell", file: "mobile-shell-tablet", width: 768, height: 1024 },
  {
    story: "design-system--shell-preview--shell-preview",
    file: "mobile-shell-desktop",
    width: 1440,
    height: 900,
    waitSelector: ".shell-topbar",
  },
];

async function main() {
  await mkdir(OUT, { recursive: true });
  await withLadleCapture(webRoot, port, async ({ page, base }) => {
    for (const shot of SHOTS) {
      for (const loc of LOCALES) {
        const file = `${shot.file}.${loc.id}.png`;
        const dest = path.join(OUT, file);
        await page.setViewportSize({ width: shot.width, height: shot.height });
        const url = storyUrl(base, shot.story, loc.id);
        const frameSel = '[data-testid="mobile-shell-frame"]';
        const isDesktop = shot.file === "mobile-shell-desktop";
        await captureStoryFrame(page, {
          url,
          selector: shot.waitSelector ?? frameSel,
          screenshotSelector: isDesktop ? "#ladle-root" : frameSel,
          outPath: dest,
          lang: loc.lang,
          viewport: { width: shot.width, height: shot.height },
          localeOptional: isDesktop,
          minCanvasWidth: isDesktop ? 900 : 1200,
        });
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
