/** Sprint screen screenshots (delegates to the shared design capture pipeline). */
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";

const child = spawn(process.execPath, ["scripts/capture-design-screenshots.mjs", "sprints-"], {
  cwd: new URL(".", import.meta.url).pathname.replace(/\/[^/]+$/, "/.."),
  stdio: "inherit",
  env: { ...process.env, SKIP_LADLE_BUILD: process.env.SKIP_LADLE_BUILD ?? "1" },
});
child.on("exit", (code) => process.exit(code ?? 1));