/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { useState } from "react";
import { SegGroup } from "../../src/shared/ui/ds/seg-group.tsx";

afterEach(() => cleanup());

function Demo() {
  const [value, setValue] = useState<"a" | "b">("a");
  return (
    <SegGroup<"a" | "b">
      label="Demo"
      value={value}
      onChange={setValue}
      items={[
        { k: "a", label: "A", count: 1 },
        { k: "b", label: "B", bar: "#f5a524", count: 2 },
      ]}
    />
  );
}

describe("SegGroup", () => {
  test("toggles value on click", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    const b = screen.getByRole("radio", { name: "B" });
    await user.click(b);
    expect(b).toHaveAttribute("data-state", "on");
  });

  test("calls onChange", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SegGroup<"a" | "b">
        label="X"
        value="a"
        onChange={onChange}
        items={[
          { k: "a", label: "A" },
          { k: "b", label: "B" },
        ]}
      />,
    );
    await user.click(screen.getByRole("radio", { name: "B" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  test("icon-only items keep unselected segments transparent, so no native grey button fill shows", () => {
    render(
      <SegGroup<"dark" | "light" | "system">
        label="Theme"
        value="dark"
        onChange={() => undefined}
        items={[
          { k: "dark", icon: <span>D</span>, aria: "Dark" },
          { k: "light", icon: <span>L</span>, aria: "Light" },
          { k: "system", icon: <span>S</span>, aria: "System" },
        ]}
      />,
    );
    for (const name of ["Dark", "Light", "System"]) {
      expect(screen.getByRole("radio", { name })).toHaveClass("bg-transparent");
    }
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute("data-state", "on");
  });

  test("unselected items are neutral and raise on hover, the control is 36 px (44 px on touch) with 8 px gap", () => {
    render(<Demo />);
    const group = screen.getByRole("radiogroup", { name: "Demo" });
    for (const cls of ["h-9", "max-md:h-11", "gap-2", "rounded-[10px]", "border-line", "bg-panel"]) {
      expect(group).toHaveClass(cls);
    }
    const b = screen.getByRole("radio", { name: "B" });
    expect(b).toHaveClass(
      "text-muted",
      "bg-transparent",
      "data-[state=off]:hover:bg-raised",
      "data-[state=off]:hover:text-text",
    );
    expect(b).toHaveClass("h-7", "max-md:h-[38px]");
  });

  test("tab mode announces a tablist with tabs and switches on click", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SegGroup<"a" | "b">
        label="View"
        tabRole
        value="a"
        onChange={onChange}
        items={[
          { k: "a", label: "A", count: 2 },
          { k: "b", label: "B" },
        ]}
      />,
    );
    expect(screen.getByRole("tablist", { name: "View" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "B" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});
