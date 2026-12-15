/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { ClearFiltersButton } from "../../src/shared/ui/ds/clear-filters-button.tsx";
import { setLang } from "../../src/ui/i18n/index.ts";

beforeAll(() => setLang("en"));
afterEach(() => cleanup());

describe("ClearFiltersButton", () => {
  test("shows only while a filter is on", () => {
    const { container } = render(<ClearFiltersButton count={0} onClear={() => {}} />);
    expect(container.innerHTML).toBe("");
  });

  test("is the neutral outline button with the x icon and a filled count", async () => {
    const onClear = vi.fn();
    render(<ClearFiltersButton count={3} onClear={onClear} />);
    const button = screen.getByRole("button", { name: /Clear filters/ });
    expect(button.className).toContain("h-9");
    expect(button.className).toContain("rounded-[10px]");
    expect(button.className).toContain("border-line-2");
    expect(button.querySelector("svg")).not.toBeNull();
    const badge = button.querySelector("span");
    expect(badge?.textContent).toBe("3");
    expect(badge?.className).toContain("text-bg");
    await userEvent.setup().click(button);
    expect(onClear).toHaveBeenCalledOnce();
  });
});
