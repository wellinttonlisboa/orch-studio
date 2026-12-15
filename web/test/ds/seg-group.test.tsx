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
});
