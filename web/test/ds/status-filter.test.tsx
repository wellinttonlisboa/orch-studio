/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Button } from "../../src/shared/ui/ds/button.tsx";
import { ClearFiltersButton } from "../../src/shared/ui/ds/clear-filters-button.tsx";
import { SplitButton } from "../../src/shared/ui/ds/split-button.tsx";
import { StatusFilter } from "../../src/shared/ui/ds/status-filter.tsx";
import { setLang } from "../../src/ui/i18n/index.ts";

afterEach(() => cleanup());

const items = [
  { k: "all", label: "All", count: 3 },
  { k: "you", label: "Needs you", count: 1 },
  { k: "bad", label: "With errors", count: 0 },
  { k: "agent", label: "Agents", count: 2 },
  { k: "ok", label: "Shipped", count: 4 },
  { k: "idle", label: "Idle", count: 0 },
] as const;

describe("StatusFilter", () => {
  test("is one framed row of chips with a marker and a count badge filled by meaning", () => {
    render(<StatusFilter label="Status" value="all" onChange={() => {}} items={[...items]} />);
    const group = screen.getByRole("radiogroup", { name: "Status" });
    expect(group.className).toContain("border-line");
    expect(group.className).toContain("bg-panel");
    const badge = (name: string) => within(screen.getByRole("radio", { name })).getByText(/^\d+$/);
    expect(badge("Needs you").className).toContain("bg-you");
    expect(badge("With errors").className).toContain("bg-transparent");
    expect(badge("Agents").className).toContain("bg-[#93c5fd]");
    expect(badge("Shipped").className).toContain("bg-[#86efac]");
    expect(badge("Idle").className).toContain("bg-transparent");
    expect(group.querySelectorAll("span[aria-hidden]")).toHaveLength(5);
  });

  test("reports the chip that was picked and marks the selected one", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StatusFilter label="Status" value="you" onChange={onChange} items={[...items]} />);
    expect(screen.getByRole("radio", { name: "Needs you" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Shipped" }));
    expect(onChange).toHaveBeenCalledWith("ok");
  });
});

describe("ClearFiltersButton", () => {
  test("is a neutral outline button with an X", async () => {
    setLang("en");
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<ClearFiltersButton count={2} onClear={onClick} />);
    const button = screen.getByRole("button", { name: /Clear filters/ });
    expect(button.className).toContain("border-line-2");
    expect(button.className).toContain("bg-panel-2");
    expect(button.querySelector("svg")).toBeTruthy();
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("SplitButton", () => {
  test("joins the label and the chevron in the primary gradient", () => {
    render(
      <SplitButton icon="plus" label="New" menuLabel="Choose" onClick={() => {}}>
        <span>menu</span>
      </SplitButton>,
    );
    const main = screen.getByRole("button", { name: "New" });
    const chevron = screen.getByRole("button", { name: "Choose" });
    expect(main.parentElement).toBe(chevron.parentElement);
    for (const part of [main, chevron]) expect(part.className).toContain("from-violet");
    expect(main.className).toContain("!rounded-r-none");
    expect(chevron.className).toContain("!rounded-l-none");
    expect(chevron.className).toContain("!border-white/25");
    expect(main.className).toContain("h-9");
    expect(main.className).toContain("max-lg:min-h-11");
  });

  test("goes flat as one control when disabled", () => {
    render(
      <SplitButton icon="plus" label="New" menuLabel="Choose" disabled>
        <span>menu</span>
      </SplitButton>,
    );
    for (const name of ["New", "Choose"]) {
      const part = screen.getByRole("button", { name });
      expect(part).toBeDisabled();
      expect(part.className).toContain("disabled:bg-raised");
      expect(part.className).toContain("disabled:bg-none");
      expect(part.className).not.toMatch(/disabled:opacity-(?!100)/);
    }
  });
});

describe("Button disabled state", () => {
  test("is a flat surface with a muted label, never only a faded fill", () => {
    render(
      <Button variant="attention" disabled>
        Commit
      </Button>,
    );
    const className = screen.getByRole("button", { name: "Commit" }).className;
    expect(className).toContain("disabled:text-faint");
    expect(className).toContain("disabled:border-line");
    expect(className).not.toMatch(/disabled:opacity-(?!100)/);
  });
});
