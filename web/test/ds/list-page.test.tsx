/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { EmptyState } from "../../src/shared/ui/ds/empty-state.tsx";
import { ListSummaryRow } from "../../src/shared/ui/ds/list-summary-row.tsx";
import { ListToolbar } from "../../src/shared/ui/ds/list-toolbar.tsx";
import { PageHead } from "../../src/shared/ui/ds/page-head.tsx";
import { SegGroup } from "../../src/shared/ui/ds/seg-group.tsx";
import { countPillClassName } from "../../src/shared/ui/ds/shell-chrome.tsx";
import { ViewMenu } from "../../src/shared/ui/ds/view-menu.tsx";

afterEach(() => cleanup());

describe("PageHead", () => {
  test("right-aligns the page actions in one wrapper", () => {
    render(
      <PageHead title="Sprints" sub="Cycles">
        <button type="button">New sprint</button>
      </PageHead>,
    );
    const actions = screen.getByRole("button", { name: "New sprint" }).parentElement!;
    expect(actions.className).toContain("ml-auto");
    expect(actions.className).toContain("gap-2");
  });

  test("renders no action wrapper without children", () => {
    const { container } = render(<PageHead title="Notifications" />);
    expect(container.querySelector(".ml-auto")).toBeNull();
  });
});

describe("ListToolbar", () => {
  test("puts filters on the left and the view menu on the right of one row", () => {
    render(<ListToolbar label="List" filters={<span>filters</span>} view={<span>view</span>} />);
    const bar = screen.getByRole("group", { name: "List" });
    expect(bar.className).toContain("md:grid-cols-[minmax(0,1fr)_auto]");
    expect(bar.querySelector("[data-list-toolbar-filters]")!.className).toContain("overflow-x-auto");
    expect(within(bar).getByText("filters").parentElement!.className).not.toContain("ml-auto");
    expect(within(bar).getByText("view").parentElement!.className).toContain("justify-end");
  });
});

describe("ListSummaryRow", () => {
  test("shows the summary and runs the action, never disabled", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<ListSummaryRow summary="3 unread" actionLabel="Mark all as read" onAction={onAction} />);
    expect(screen.getByText("3 unread")).toBeTruthy();
    const btn = screen.getByRole("button", { name: "Mark all as read" });
    expect(btn).not.toBeDisabled();
    await user.click(btn);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  test("ignores clicks while busy without disabling the button", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<ListSummaryRow summary="3 unread" actionLabel="Mark all" onAction={onAction} busy />);
    const btn = screen.getByRole("button", { name: "Mark all" });
    expect(btn).not.toBeDisabled();
    await user.click(btn);
    expect(onAction).not.toHaveBeenCalled();
  });
});

describe("ViewMenu", () => {
  function Demo() {
    const [v, setV] = useState<"date" | "project">("date");
    return (
      <ViewMenu<"date" | "project">
        label="Group by"
        triggerLabel={`Group: ${v === "date" ? "Date" : "Project"}`}
        value={v}
        onChange={setV}
        items={[
          { k: "date", label: "Date" },
          { k: "project", label: "Project" },
        ]}
      />
    );
  }

  test("opens a radio menu and changes the value", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole("button", { name: "Group: Date" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Project" }));
    expect(screen.getByRole("button", { name: "Group: Project" })).toBeTruthy();
  });
});

describe("count pill", () => {
  test("fills by tone and is outline only at zero", () => {
    expect(countPillClassName("needs", 2)).toContain("bg-you");
    expect(countPillClassName("error", 1)).toContain("bg-[#fca5a5]");
    expect(countPillClassName("done", 4)).toContain("bg-[#86efac]");
    expect(countPillClassName("status", 5)).toContain("bg-[#93c5fd]");
    const zero = countPillClassName("needs", 0);
    expect(zero).toContain("bg-transparent");
    expect(zero).not.toContain("bg-you");
  });

  test("SegGroup renders a toned count as a filled pill", () => {
    render(
      <SegGroup<"a" | "b">
        label="Filter"
        value="a"
        onChange={() => {}}
        items={[
          { k: "a", label: "All", count: 3, tone: "status" },
          { k: "b", label: "Needs you", count: 0, tone: "needs" },
        ]}
      />,
    );
    expect(screen.getByText("3").className).toContain("bg-[#93c5fd]");
    expect(screen.getByText("0").className).toContain("bg-transparent");
  });
});

describe("EmptyState", () => {
  test("is a compact strip with a solid border and a 10px radius", () => {
    const { container } = render(<EmptyState icon="inbox" title="All caught up" text="Nothing here." />);
    const strip = container.firstElementChild as HTMLElement;
    expect(strip.className).toContain("rounded-[10px]");
    expect(strip.className).toContain("border-line");
    expect(strip.className).not.toContain("border-dashed");
    expect(strip.className).not.toContain("py-10");
  });
});
