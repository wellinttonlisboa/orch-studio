import { t as tr } from "../../i18n/index.ts";

/** The file as a data URL: the studio's content policy takes images from itself and data: only (no blob:). */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result || ""));
    reader.onerror = () => fail(new Error(tr("Não deu para ler esta imagem")));
    reader.readAsDataURL(file);
  });
}

/** Square crop of the center, 256 px, as WebP (PNG where the browser cannot write WebP). */
export async function shrinkProfileAvatar(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error(tr("Use uma imagem PNG, JPG ou WebP"));
  const source = await readAsDataUrl(file);
  const image = await new Promise<HTMLImageElement>((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error(tr("Não deu para ler esta imagem")));
    img.src = source;
  });
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  if (!side) throw new Error(tr("Não deu para ler esta imagem"));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(tr("Não deu para ler esta imagem"));
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
  const webp = canvas.toDataURL("image/webp", 0.9);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
}
