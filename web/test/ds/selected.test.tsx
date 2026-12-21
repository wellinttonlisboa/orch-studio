/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { actionButtonClassName } from "../../src/shared/ui/ds/action-button.tsx";
import { checkChoiceClassName, optionChoiceClassName } from "../../src/shared/ui/ds/choice.tsx";
import { SegGroup } from "../../src/shared/ui/ds/seg-group.tsx";
import {
  selectedClassName,
  selectedStateActiveClassName,
  selectedStateOnClassName,
  selectedWithChildrenClassName,
} from "../../src/shared/ui/ds/selected.ts";
import { SwipeTabs } from "../../src/shared/ui/primitives/swipe-tabs.tsx";
import { Tabs, TabsList, TabsTrigger } from "../../src/shared/ui/primitives/tabs.tsx";

afterEach(() => cleanup());

const OLD_ACTIVE = /bg-raised|bg-\[#1c2444\]|bg-\[#1b2342\]|\bbg-text\b/;
const SELECTED_FROM = "from-selected-from";
const SELECTED_TO = "to-selected-to";

function themeHex(name: string): string {
  const css = readFileSync("src/ui/styles.css", "utf8");
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]+)`));
  if (!m) throw new Error(`missing --color-${name} in @theme`);
  return m[1]!;
}

describe("the shared selected state", () => {
  it("is the AA-safe violet gradient with white text", () => {
    for (const cls of [
      selectedClassName,
      selectedWithChildrenClassName,
      selectedStateOnClassName,
      selectedStateActiveClassName,
    ]) {
      expect(cls).toContain("bg-gradient-to-br");
      expect(cls).toContain(SELECTED_FROM);
      expect(cls).toContain(SELECTED_TO);
      expect(cls).toContain("text-white");
      expect(cls).not.toMatch(OLD_ACTIVE);
    }
  });

  it("keeps white text at 4.5:1 or more on both ends of the gradient", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const hex of [themeHex("selected-from"), themeHex("selected-to")]) {
      expect(1.05 / (lum(hex) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("shared components use the selected state", () => {
  it("SegGroup in tab mode marks only the selected tab", () => {
    render(
      <SegGroup<"a" | "b">
        label="View"
        tabRole
        value="a"
        onChange={() => undefined}
        items={[
          { k: "a", label: "Terminals" },
          { k: "b", label: "Journal" },
        ]}
      />,
    );
    const [a, b] = screen.getAllByRole("tab");
    expect(a).toHaveAttribute("aria-selected", "true");
    expect(b).toHaveAttribute("aria-selected", "false");
    expect(a.className).toContain("data-[state=on]:from-selected-from");
    expect(a.className).toContain("data-[state=on]:text-white");
    expect(a.className).not.toContain("data-[state=on]:bg-raised");
  });

  it("SegGroup marks the on item", () => {
    render(
      <SegGroup<"a" | "b">
        label="Filter"
        value="a"
        onChange={() => undefined}
        items={[
          { k: "a", label: "A" },
          { k: "b", label: "B" },
        ]}
      />,
    );
    const [a, b] = screen.getAllByRole("radio");
    expect(a.className).toContain("data-[state=on]:from-selected-from");
    expect(a.className).toContain("data-[state=on]:text-white");
    expect(a.className).not.toContain("data-[state=on]:bg-raised");
    expect(b).toHaveAttribute("data-state", "off");
  });

  it("Tabs and SwipeTabs mark the active tab", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const active = screen.getByRole("tab", { name: "A" });
    expect(active).toHaveAttribute("data-state", "active");
    expect(active.className).toContain("data-[state=active]:from-selected-from");
    expect(active.className).not.toContain("data-[state=active]:bg-raised");

    const { container } = render(
      <SwipeTabs
        label="Panes"
        value="a"
        mobileShell
        items={[
          { key: "a", label: "All", panel: <p>a</p> },
          { key: "b", label: "Other", panel: <p>b</p> },
        ]}
      />,
    );
    const tabs = container.querySelectorAll('[role="tab"]');
    expect(tabs[0].className).toContain(SELECTED_FROM);
    expect(tabs[0].className).not.toMatch(/1c2444|bg-raised/);
    expect(tabs[1].className).not.toContain(SELECTED_FROM);
  });

  it("choices and the selected action button are violet, never white or amber", () => {
    for (const cls of [
      optionChoiceClassName(true),
      checkChoiceClassName(true),
      actionButtonClassName({ selected: true }),
    ]) {
      expect(cls).toContain(SELECTED_FROM);
      expect(cls).toContain("text-white");
      expect(cls).not.toMatch(/bg-text|border-you|bg-you/);
    }
    expect(checkChoiceClassName(false)).not.toContain(SELECTED_FROM);
  });
});
