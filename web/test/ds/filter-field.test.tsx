/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { FilterField } from "../../src/shared/ui/ds/filter-field.tsx";
import { setLang } from "../../src/ui/i18n/index.ts";

afterEach(() => cleanup());

beforeEach(() => setLang("en"));

describe("FilterField", () => {
  test("uses transparent buttons without the selected violet on the Filters control", async () => {
    const user = userEvent.setup();
    render(
      <FilterField
        value=""
        onValue={() => {}}
        placeholder="Search"
        label="Search"
        sections={[
          {
            id: "t",
            title: "Type",
            value: "feature",
            onChange: () => {},
            options: [
              { k: "all", label: "All" },
              { k: "feature", label: "feature" },
            ],
          },
        ]}
        tokens={[{ id: "t", label: "Type: feature", onRemove: () => {} }]}
        onClear={() => {}}
      />,
    );
    const filters = screen.getByRole("button", { name: /Filters/ });
    expect(filters.className).toContain("bg-transparent");
    expect(filters.className).not.toContain("from-[#6c57ff]");
    await user.click(filters);
    const clear = screen.getByRole("button", { name: "Clear" });
    expect(clear.className).toContain("bg-transparent");
    const all = screen.getByRole("radio", { name: "All" });
    expect(all.className).toContain("bg-transparent");
    expect(screen.getByRole("radio", { name: "feature" }).className).toContain("from-selected-from");
  });

  test("runs onClear when clear is enabled", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(
      <FilterField
        value="x"
        onValue={() => {}}
        placeholder="Search"
        label="Search"
        sections={[]}
        tokens={[]}
        onClear={onClear}
        clearEnabled
      />,
    );
    await user.click(screen.getByRole("button", { name: /Filters/ }));
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
