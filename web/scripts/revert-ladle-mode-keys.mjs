import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(import.meta.dirname, "../.ladle");
const map = [
  ["overlay.update.badge.error", "erro"],
  ["ui.stopped", "parado"],
  ["ui.blocked.2", "bloqueado"],
  ["ui.open.6", "aberta"],
];

let n = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith(".tsx")) continue;
  const file = path.join(dir, name);
  const text = fs.readFileSync(file, "utf8");
  let next = text;
  for (const [from, to] of map) {
    next = next.replaceAll(`"${from}"`, `"${to}"`);
    next = next.replaceAll(`'${from}'`, `'${to}'`);
  }
  // review stories mode: testes not ui.tests.2
  next = next.replaceAll('"ui.tests.2"', '"testes"');
  if (next !== text) {
    fs.writeFileSync(file, next);
    n++;
  }
}
console.log({ files: n });
