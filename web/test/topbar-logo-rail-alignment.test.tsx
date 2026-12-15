/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  shellRailBtnClassName,
  shellRailNavClassName,
  shellTopbarClassName,
} from "../src/shared/ui/ds/shell-chrome.tsx";

const shellSource = readFileSync(resolve(__dirname, "../src/ui/components/shell.tsx"), "utf-8");

/** Tailwind spacing unit in px. */
const UNIT = 4;

function spacing(classes: string, utility: string): number {
  const match = new RegExp(`(?:^|\\s)(-?)${utility}-(\\d+(?:\\.\\d+)?)(?:\\s|$)`).exec(classes);
  if (!match) throw new Error(`missing ${utility}-* in "${classes}"`);
  return (match[1] === "-" ? -1 : 1) * Number(match[2]) * UNIT;
}

describe("top bar logo tile alignment with the desktop rail", () => {
  const link =
    /<Link to="\/" className="([^"]*)" aria-label=\{t\("ui\.orch\.studio\.projects"\)\}>\s*<OrchMark size=\{(\d+)\}(?: className="([^"]*)")?/.exec(
      shellSource,
    );

  it("gives the logo tile the same width as the rail item buttons", () => {
    expect(link).not.toBeNull();
    expect(shellRailBtnClassName()).toContain("size-9");
    expect(Number(link?.[2])).toBe(36);
  });

  it("places the logo tile on the rail item edges, on whole pixels", () => {
    const rail = shellRailNavClassName();
    const railWidth = Number(/w-\[(\d+)px\]/.exec(rail)?.[1]);
    const railBorderRight = /(?:^|\s)border-r(?:\s|$)/.test(rail) ? 1 : 0;
    const itemSize = 36;
    // Flex centring happens inside the rail content box; the 1px right border leaves the items at 7.5px,
    // which paints on the pixel column starting at 8px.
    const itemLeft = (railWidth - railBorderRight - itemSize) / 2;

    const paddingLeft = spacing(shellTopbarClassName(), "px");
    const linkMarginLeft = spacing(link?.[1] ?? "", "ml");
    const markShift = link?.[3] ? spacing(link[3], "translate-x") : 0;
    const markLeft = paddingLeft + linkMarginLeft + markShift;

    expect(Number.isInteger(markLeft)).toBe(true);
    expect(markLeft).toBe(Math.round(itemLeft));
    expect(markLeft + itemSize).toBe(Math.round(itemLeft) + itemSize);
  });
});
