/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());
import { MenuContent, MenuItem, MenuLabel, MenuRoot, MenuTrigger } from "../src/shared/ui/ds/menu.tsx";
import { PopoverContent, PopoverRoot, PopoverTrigger } from "../src/shared/ui/ds/popover.tsx";
import { Dialog } from "../src/shared/ui/ds/dialog.tsx";
import { Button } from "../src/shared/ui/ds/button.tsx";

describe("DS Menu", () => {
  it("opens on click, closes on Escape, and runs the action", async () => {
    const user = userEvent.setup();
    let picked = false;
    render(
      <MenuRoot>
        <MenuTrigger asChild>
          <Button variant="neutral">Open menu</Button>
        </MenuTrigger>
        <MenuContent>
          <MenuLabel>Test</MenuLabel>
          <MenuItem onSelect={() => (picked = true)}>Choose</MenuItem>
        </MenuContent>
      </MenuRoot>,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const item = await screen.findByRole("menuitem", { name: "Choose" });
    expect(item).toBeVisible();
    await user.click(item);
    expect(picked).toBe(true);
    expect(screen.queryByRole("menuitem", { name: "Choose" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menuitem", { name: "Choose" })).toBeNull();
  });
});

describe("DS Popover", () => {
  it("opens and closes with Escape", async () => {
    const user = userEvent.setup();
    render(
      <PopoverRoot>
        <PopoverTrigger asChild>
          <Button variant="ghost">Open popover</Button>
        </PopoverTrigger>
        <PopoverContent role="dialog" aria-label="Test panel">
          Popover body
        </PopoverContent>
      </PopoverRoot>,
    );
    await user.click(screen.getByRole("button", { name: "Open popover" }));
    expect(await screen.findByRole("dialog", { name: "Test panel" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Test panel" })).toBeNull();
  });
});

describe("DS Dialog", () => {
  it("closes with Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Dialog title="Confirm" onClose={onClose} footer={<Button variant="primary">OK</Button>}>
        Body
      </Dialog>,
    );
    expect(screen.getByRole("dialog", { name: "Confirm" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
