/**
 * Component catalog CI guards (step 1): report baseline violations as warnings until each directory migrates.
 * Set CATALOG_GUARD_MODE=error to fail on every hit (final rollout).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "vitest";
import { finishGuard } from "../src/shared/catalog-guard/report.ts";
import {
  scanArbitraryTailwind,
  scanCssOnAndGradients,
  scanDeprecatedApis,
  scanDsStoryCoverage,
  scanHexOutsideTheme,
  scanRawElements,
} from "../src/shared/catalog-guard/scan.ts";
import { webSrcRoot } from "../src/shared/catalog-guard/fs.ts";
import { CATALOG_THEME_FILE } from "../src/shared/catalog-guard/config.ts";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = webSrcRoot(webRoot);

describe("component catalog guards (warning mode)", () => {
  it("raw button/input/select/textarea/svg only inside ds, primitives and icons", () => {
    finishGuard("raw-elements", scanRawElements(srcRoot));
  });

  it("hex only in styles.css @theme and code-themes.css", () => {
    finishGuard("hex-outside-theme", scanHexOutsideTheme(srcRoot));
  });

  it("no arbitrary rounded/h/w/text sizes or inline gap styles", () => {
    finishGuard("arbitrary-tailwind", scanArbitraryTailwind(srcRoot));
  });

  it("no actionButtonClassName, legacy Icon, Empty, Badge or Chip entry points", () => {
    finishGuard("deprecated-apis", scanDeprecatedApis(srcRoot));
  });

  it("no --on row selectors or hex gradients outside @theme in styles.css", () => {
    finishGuard("css-on-selectors", scanCssOnAndGradients(path.join(srcRoot, CATALOG_THEME_FILE)));
  });

  it("every ds component has a story reference (Ladle or primitives catalog)", () => {
    finishGuard("ds-story-coverage", scanDsStoryCoverage(srcRoot, webRoot));
  });
});
