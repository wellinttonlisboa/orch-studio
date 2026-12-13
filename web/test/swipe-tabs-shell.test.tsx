/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SwipeTabs } from "../src/shared/ui/primitives/swipe-tabs.tsx";

afterEach(() => cleanup());

describe("SwipeTabs mobileShell", () => {
  it("applies mobile shell segment classes", () => {
    const { container } = render(
      <SwipeTabs
        label="Queue"
        value="a"
        mobileShell
        items={[
          { key: "a", label: "All", count: 1, panel: <p>panel</p> },
          { key: "b", label: "Other", panel: <p>other</p> },
        ]}
      />,
    );
    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist?.className).toContain("max-md:bg-[#151c36]");
    expect(tablist?.className).toContain("max-md:border-[#6b77a3]");
  });
});
