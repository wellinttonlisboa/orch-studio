/**
 * Regenerate all design screenshots (pt-BR, en, es) with English base names.
 * Usage: node scripts/capture-design-screenshots.mjs [file-base-prefix]
 */
import { mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SCREENSHOTS } from "./screenshot-catalog.mjs";
import {
  LOCALES,
  captureStoryFrame,
  storyUrl,
  webRootFrom,
  withLadleCapture,
} from "./capture-ladle-lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = webRootFrom(import.meta.url);
const OUT = path.resolve(webRoot, "../docs/design/screenshots");
const port = Number(process.env.LADLE_PORT || 61240);
const prefix = process.argv[2]?.trim() || "";
const localeFilter = process.env.LOCALES?.split(",").map((s) => s.trim()).filter(Boolean);

async function removeLegacyPngs() {
  const names = await readdir(OUT);
  for (const name of names) {
    if (name.endsWith(".png")) await unlink(path.join(OUT, name));
  }
}

async function main() {
  const shots = SCREENSHOTS.filter((s) => !prefix || s.file.startsWith(prefix));
  if (!shots.length) throw new Error(`No screenshots match prefix "${prefix}"`);
  await mkdir(OUT, { recursive: true });
  if (!prefix) await removeLegacyPngs();

  const locales = localeFilter?.length
    ? LOCALES.filter((l) => localeFilter.includes(l.id))
    : LOCALES;

  await withLadleCapture(webRoot, port, async ({ page, base }) => {
    for (const shot of shots) {
      for (const loc of locales) {
        const file = `${shot.file}.${loc.id}.png`;
        const dest = path.join(OUT, file);
        const url = storyUrl(base, shot.story, loc.id);
        try {
          await captureStoryFrame(page, {
            url,
            selector: shot.selector,
            outPath: dest,
            lang: loc.lang,
            localeOptional: shot.localeOptional,
          });
          console.log("ok", file);
        } catch (error) {
          if (process.env.CONTINUE_ON_ERROR === "1") {
            console.error("fail", file, error instanceof Error ? error.message : error);
          } else {
            throw error;
          }
        }
      }
    }
  });
  console.log(`Wrote ${shots.length * locales.length} files under ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});