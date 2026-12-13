/** Square PWA icons from web/orch-logo.png (letterboxed on #070a16). */
import { createReadStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PNG } from "pngjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const logoPath = resolve(root, "orch-logo.png");
const outDir = resolve(root, "pwa-icons");

const BG = { r: 7, g: 10, b: 22, a: 255 };

function loadPng(path) {
  return new Promise((resolveP, reject) => {
    createReadStream(path)
      .pipe(new PNG())
      .on("parsed", function onParsed() {
        resolveP(this);
      })
      .on("error", reject);
  });
}

function fill(dst, color) {
  for (let y = 0; y < dst.height; y++) {
    for (let x = 0; x < dst.width; x++) {
      const i = (dst.width * y + x) << 2;
      dst.data[i] = color.r;
      dst.data[i + 1] = color.g;
      dst.data[i + 2] = color.b;
      dst.data[i + 3] = color.a;
    }
  }
}

function sample(src, sx, sy) {
  const x = Math.min(src.width - 1, Math.max(0, Math.floor(sx)));
  const y = Math.min(src.height - 1, Math.max(0, Math.floor(sy)));
  const i = (src.width * y + x) << 2;
  return [src.data[i], src.data[i + 1], src.data[i + 2], src.data[i + 3]];
}

function blitFit(src, dst, insetFrac) {
  fill(dst, BG);
  const inset = insetFrac * dst.width;
  const box = dst.width - inset * 2;
  const scale = Math.min(box / src.width, box / src.height);
  const dw = src.width * scale;
  const dh = src.height * scale;
  const ox = (dst.width - dw) / 2;
  const oy = (dst.height - dh) / 2;
  for (let y = 0; y < dst.height; y++) {
    for (let x = 0; x < dst.width; x++) {
      const i = (dst.width * y + x) << 2;
      const lx = (x - ox) / scale;
      const ly = (y - oy) / scale;
      if (lx < 0 || ly < 0 || lx >= src.width || ly >= src.height) continue;
      const [r, g, b, a] = sample(src, lx, ly);
      if (a === 0) continue;
      const alpha = a / 255;
      dst.data[i] = Math.round(r * alpha + BG.r * (1 - alpha));
      dst.data[i + 1] = Math.round(g * alpha + BG.g * (1 - alpha));
      dst.data[i + 2] = Math.round(b * alpha + BG.b * (1 - alpha));
      dst.data[i + 3] = 255;
    }
  }
}

function toBuffer(png) {
  return PNG.sync.write(png);
}

export async function generatePwaIcons(targetDir = outDir) {
  if (!existsSync(logoPath)) throw new Error(`missing ${logoPath}`);
  mkdirSync(targetDir, { recursive: true });
  const src = await loadPng(logoPath);
  const sizes = [
    { name: "icon-192.png", size: 192, inset: 0.08 },
    { name: "icon-512.png", size: 512, inset: 0.08 },
    { name: "icon-maskable-512.png", size: 512, inset: 0.18 },
    { name: "apple-touch-icon.png", size: 180, inset: 0.1 },
  ];
  for (const spec of sizes) {
    const png = new PNG({ width: spec.size, height: spec.size });
    blitFit(src, png, spec.inset);
    writeFileSync(resolve(targetDir, spec.name), toBuffer(png));
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const target = process.argv[2] ? resolve(process.argv[2]) : outDir;
  await generatePwaIcons(target);
  console.log(`wrote PWA icons to ${target}`);
}
