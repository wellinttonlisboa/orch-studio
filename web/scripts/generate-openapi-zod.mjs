#!/usr/bin/env node
/** Gera schemas Zod a partir de openapi/orch-studio.openapi.json (contrato do FastAPI). */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const spec = path.join(root, "openapi", "orch-studio.openapi.json");
const outDir = path.join(here, "..", "src", "infrastructure", "openapi");
const outFile = path.join(outDir, "schemas.generated.ts");

if (!fs.existsSync(spec)) {
  console.error(`OpenAPI não encontrado: ${spec}\nRode: python scripts/export_openapi.py`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const bin = path.join(here, "..", "node_modules", ".bin", "openapi-zod-client");
execFileSync(bin, [spec, "-o", outFile, "--export-schemas", "--with-alias"], {
  cwd: path.join(here, ".."),
  stdio: "inherit",
});

let text = fs.readFileSync(outFile, "utf8");
text = `// Gerado por npm run openapi:zod — não editar à mão.\n${text}`;
fs.writeFileSync(outFile, text);

console.log(`wrote ${path.relative(root, outFile)}`);
