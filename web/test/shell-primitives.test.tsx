/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SwipeTabs } from "../src/shared/ui/primitives/swipe-tabs.tsx";
import { Sheet } from "../src/shared/ui/primitives/sheet.tsx";
import { isMobileDetailRoute, mobileTabForRoute } from "../src/ui/shell/route-chrome.ts";
import { setLang, t } from "../src/ui/i18n/index.ts";

afterEach(() => cleanup());

describe("route chrome", () => {
  it("hides tabs on card detail routes", () => {
    expect(
      isMobileDetailRoute({
        name: "card",
        pid: "demo",
        card: "OD-1",
        screen: null,
        step: null,
      }),
    ).toBe(true);
    expect(mobileTabForRoute({ name: "attention" })).toBe("attention");
    expect(mobileTabForRoute({ name: "projects" })).toBe("home");
  });
});

describe("SwipeTabs", () => {
  it("renders segments and panels", () => {
    render(
      <SwipeTabs
        label="Test tabs"
        value="a"
        items={[
          { key: "a", label: "One", panel: <p>Panel A</p> },
          { key: "b", label: "Two", panel: <p>Panel B</p> },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: /One/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Panel A")).toBeInTheDocument();
  });

  it("calls onChange when a segment is clicked", () => {
    const onChange = vi.fn();
    render(
      <SwipeTabs
        label="Tabs"
        value="a"
        onChange={onChange}
        items={[
          { key: "a", label: "Alpha", panel: <div>A</div> },
          { key: "b", label: "Beta", panel: <div>B</div> },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Beta/i }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});

describe("Shell tab labels", () => {
  it("uses the approved attention tab copy in pt-BR, en, and es", () => {
    setLang("pt");
    expect(t("ui.needs.you")).toBe("Precisa de você");
    setLang("en");
    expect(t("ui.needs.you")).toBe("Needs you");
    setLang("es");
    expect(t("ui.needs.you")).toBe("Te necesita");
  });
});

describe("Sheet", () => {
  it("renders title when open", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="Sheet title">
        <p>Body</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Sheet title" })).toBeInTheDocument();
    expect(screen.getByText("Body")).toBeInTheDocument();
  });
});
