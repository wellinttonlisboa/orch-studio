/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { comboRows, MultiCombobox, type ComboOption } from "../../src/shared/ui/ds/multi-combobox.tsx";
import { setLang } from "../../src/ui/i18n/index.ts";

const many: ComboOption[] = Array.from({ length: 200 }, (_, i) => ({
  value: `p${i}`,
  label: i === 7 ? "calculator" : `project-${String(i).padStart(3, "0")}`,
  count: i,
}));

function Demo({ options = many, recentKey }: { options?: ComboOption[]; recentKey?: string }) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <>
      <MultiCombobox
        label="Projects"
        placeholder="All projects"
        searchPlaceholder="Search project"
        options={options}
        selected={selected}
        onChange={setSelected}
        recentKey={recentKey}
      />
      <output data-testid="value">{selected.join(",")}</output>
    </>
  );
}

beforeAll(() => {
  setLang("en");
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("MultiCombobox", () => {
  test("draws only the rows in view of a long list", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole("button", { name: "Projects" }));
    const list = screen.getByRole("listbox", { name: "Projects" });
    expect(list).toHaveAttribute("aria-multiselectable", "true");
    const drawn = within(list).getAllByRole("option").length;
    expect(drawn).toBeGreaterThan(5);
    expect(drawn).toBeLessThan(40);
  });

  test("searches, moves with the arrows and toggles with Enter", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole("button", { name: "Projects" }));
    const input = screen.getByRole("combobox", { name: "Search project" });
    await user.type(input, "CALC");
    expect(
      within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["calculator7"]);
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("value").textContent).toBe("p7");
    await user.clear(input);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(screen.getByTestId("value").textContent).toBe("p7,p2");
    expect(input.getAttribute("aria-activedescendant")).toBeTruthy();
  });

  test("sums up a multiple choice as the first one and +N", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole("button", { name: "Projects" }));
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    await user.click(options[0]!);
    await user.click(options[1]!);
    await user.click(options[2]!);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    const trigger = screen.getByRole("button", { name: /^Projects: / });
    expect(trigger.textContent).toContain("project-000");
    expect(trigger.textContent).toContain("+2");
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByTestId("value").textContent).toBe("");
  });

  test("offers the recent picks first", async () => {
    const user = userEvent.setup();
    render(<Demo recentKey="test.projects" />);
    await user.click(screen.getByRole("button", { name: "Projects" }));
    await user.type(screen.getByRole("combobox"), "calc");
    await user.keyboard("{Enter}{Escape}");
    await user.click(screen.getByRole("button", { name: /^Projects/ }));
    const list = screen.getByRole("listbox");
    expect(list.textContent?.startsWith("Recentcalculator")).toBe(true);
  });

  test("groups the options under their headers", () => {
    const rows = comboRows(
      [
        { value: "a/1", label: "#1", group: "calculator" },
        { value: "a/2", label: "#2", group: "calculator" },
        { value: "b/7", label: "#7", group: "phone" },
      ],
      "",
      [],
      "Cards",
    );
    expect(rows.map((r) => (r.kind === "header" ? `[${r.label}]` : r.option.label))).toEqual([
      "[calculator]",
      "#1",
      "#2",
      "[phone]",
      "#7",
    ]);
  });
});
