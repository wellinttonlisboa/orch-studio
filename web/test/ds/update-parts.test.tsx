/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "../../src/shared/ui/ds/checkbox.tsx";
import { CloseButton } from "../../src/shared/ui/ds/close-button.tsx";
import { StatusBadge } from "../../src/shared/ui/ds/status-badge.tsx";
import { STATUS_TONE } from "../../src/shared/ui/ds/tones.ts";

afterEach(() => cleanup());

describe("CloseButton", () => {
  it("is a named 36px button that closes, and 44px where touched", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<CloseButton label="Close" onClick={onClick} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Close" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Close" }).className).not.toMatch(/size-11/);
    rerender(<CloseButton label="Close" size={44} />);
    expect(screen.getByRole("button", { name: "Close" }).className).toMatch(/size-11/);
  });
});

describe("Checkbox", () => {
  it("toggles through the label and keeps the native input", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Checkbox checked={false} onChange={onChange}>
        Project
      </Checkbox>,
    );
    const box = screen.getByRole("checkbox", { name: "Project" });
    expect(box).not.toBeChecked();
    await userEvent.setup().click(screen.getByText("Project"));
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(
      <Checkbox checked onChange={onChange} disabled>
        Project
      </Checkbox>,
    );
    expect(screen.getByRole("checkbox", { name: "Project" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Project" })).toBeDisabled();
  });
});

describe("StatusBadge", () => {
  it("fills with the ink of the tone", () => {
    render(<StatusBadge tone="ok">done</StatusBadge>);
    const el = screen.getByText("done");
    expect(el.style.background).not.toBe("");
    expect(STATUS_TONE.ok.ink).toBeTruthy();
    expect(el.className).toMatch(/rounded-full/);
  });
});
