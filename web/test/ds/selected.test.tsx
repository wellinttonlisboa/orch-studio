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
import { segmentedItemClassName } from "../../src/shared/ui/ds/segmented-control.tsx";
import { Segmented, SegmentedItem } from "../../src/shared/ui/primitives/segmented.tsx";
import { SwipeTabs } from "../../src/shared/ui/primitives/swipe-tabs.tsx";
import { Tabs, TabsList, TabsTrigger } from "../../src/shared/ui/primitives/tabs.tsx";
import { Segmented as StudioSegmented } from "../../src/ui/components/segmented.tsx";

afterEach(() => cleanup());

const OLD_ACTIVE = /bg-raised|bg-\[#1c2444\]|bg-\[#1b2342\]|\bbg-text\b/;

describe("the shared selected state", () => {
  it("is the AA-safe violet gradient with white text", () => {
    for (const cls of [
      selectedClassName,
      selectedWithChildrenClassName,
      selectedStateOnClassName,
      selectedStateActiveClassName,
    ]) {
      expect(cls).toContain("bg-gradient-to-br");
      expect(cls).toContain("from-[#6c57ff]");
      expect(cls).toContain("to-[#4e61ff]");
      expect(cls).not.toMatch(/from-[#6c57ff]|to-[#4e61ff]/);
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
    for (const hex of ["#6c57ff", "#4e61ff"]) expect(1.05 / (lum(hex) + 0.05)).toBeGreaterThanOrEqual(4.5);
    const css = readFileSync("src/ui/styles.css", "utf8");
    const grouped = css.slice(css.indexOf("/* Selected/active state"));
    expect(grouped).toContain("linear-gradient(to bottom right, #6c57ff, #4e61ff)");
    expect(grouped).not.toContain("var(--color-violet)");
  });
});

describe("shared components use the selected state", () => {
  it("Segmented marks only the selected option", () => {
    render(
      <StudioSegmented
        label="View"
        tabs
        value="a"
        onChange={() => undefined}
        options={[
          { value: "a", label: "Terminals" },
          { value: "b", label: "Journal" },
        ]}
      />,
    );
    const [a, b] = screen.getAllByRole("tab");
    expect(a.className).toContain("from-[#6c57ff]");
    expect(a.className).toContain("text-white");
    expect(a.className).not.toMatch(OLD_ACTIVE);
    expect(b.className).not.toContain("from-[#6c57ff]");
    expect(segmentedItemClassName(true)).toContain("to-[#4e61ff]");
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
    expect(a.className).toContain("data-[state=on]:from-[#6c57ff]");
    expect(a.className).toContain("data-[state=on]:text-white");
    expect(a.className).not.toContain("data-[state=on]:bg-raised");
    expect(b).toHaveAttribute("data-state", "off");
  });

  it("the primitive Segmented marks the on item", () => {
    render(
      <Segmented type="single" value="a">
        <SegmentedItem value="a">A</SegmentedItem>
        <SegmentedItem value="b">B</SegmentedItem>
      </Segmented>,
    );
    const a = screen.getByRole("radio", { name: "A" });
    expect(a.className).toContain("data-[state=on]:from-[#6c57ff]");
    expect(a.className).not.toContain("data-[state=on]:bg-raised");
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
    expect(active.className).toContain("data-[state=active]:from-[#6c57ff]");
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
    expect(tabs[0].className).toContain("from-[#6c57ff]");
    expect(tabs[0].className).not.toMatch(/1c2444|bg-raised/);
    expect(tabs[1].className).not.toContain("from-[#6c57ff]");
  });

  it("choices and the selected action button are violet, never white or amber", () => {
    for (const cls of [
      optionChoiceClassName(true),
      checkChoiceClassName(true),
      actionButtonClassName({ selected: true }),
    ]) {
      expect(cls).toContain("from-[#6c57ff]");
      expect(cls).toContain("text-white");
      expect(cls).not.toMatch(/bg-text|border-you|bg-you/);
    }
    expect(checkChoiceClassName(false)).not.toContain("from-[#6c57ff]");
  });
});
