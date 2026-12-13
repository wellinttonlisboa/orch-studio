/** Undo mistaken replacement of "ok" -> "ui.ok" from apply-pt-i18n-keys (catalog value "ok" for ui.ok). */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCAN = ["src/ui", "src/shared", ".ladle", "test"].map((d) => path.join(ROOT, d));
const SKIP = /i18n\/catalog-/;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (SKIP.test(p)) continue;
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx?)$/.test(name)) out.push(p);
  }
  return out;
}

const MARK = "\u0000UI_OK_KEY\u0000";
let files = 0;
for (const dir of SCAN) {
  for (const file of walk(dir)) {
    const text = fs.readFileSync(file, "utf8");
    const next = text
      .replaceAll('t("ui.ok")', `t(${MARK})`)
      .replaceAll("t('ui.ok')", `t(${MARK})`)
      .replaceAll('"ui.ok"', '"ok"')
      .replaceAll("'ui.ok'", "'ok'")
      .replaceAll(`t(${MARK})`, 't("ui.ok")');
    if (next !== text) {
      fs.writeFileSync(file, next);
      files++;
    }
  }
}
console.log({ filesFixed: files });
