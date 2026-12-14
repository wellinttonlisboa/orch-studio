/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Toggle } from "../../src/shared/ui/ds/toggle.tsx";

afterEach(() => cleanup());

describe("Toggle", () => {
  it("toggles with switch role", async () => {
    const user = userEvent.setup();
    let on = false;
    render(<Toggle checked={on} onCheckedChange={(v) => (on = v)} label="Ligar" />);
    const sw = screen.getByRole("switch", { name: "Ligar" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    await user.click(sw);
    expect(on).toBe(true);
  });
});
