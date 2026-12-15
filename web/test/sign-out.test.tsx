/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signOutPairedDevice } from "../src/application/sign-out.ts";
import { TopActions } from "../src/shared/ui/ds/top-actions.tsx";

afterEach(() => cleanup());

const profile = {
  user: "w",
  name: "Wellintton Lisboa",
  email: "wl@example.com",
  login: "wl",
  host: "",
  client: "",
  since: "",
  fromGit: true,
  avatar: null,
};

function renderMenu(onSignOut?: () => void) {
  render(
    <TopActions
      profile={profile}
      notifications={null}
      appTheme="dark"
      onAppTheme={() => undefined}
      onSettings={() => undefined}
      onProfile={() => undefined}
      onSignOut={onSignOut}
    />,
  );
}

async function openAccountMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { expanded: false, haspopup: "menu" }));
  await screen.findByRole("menuitem", { name: /Profile|Perfil/ });
}

describe("Sign out in the account menu", () => {
  it("calls the sign-out handler for a paired remote device", async () => {
    const user = userEvent.setup();
    const onSignOut = vi.fn();
    renderMenu(onSignOut);
    await openAccountMenu(user);
    const items = screen.getAllByRole("menuitem");
    await user.click(items[items.length - 1]);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("is not offered on the local studio session", async () => {
    const user = userEvent.setup();
    renderMenu(undefined);
    await openAccountMenu(user);
    expect(screen.queryByRole("menuitem", { name: /Sign out|Sair|Salir/ })).toBeNull();
  });
});

describe("signOutPairedDevice", () => {
  it("revokes the device session, forgets the pairing hint and reloads", async () => {
    const devicesSignOut = vi.fn().mockResolvedValue({ ok: true });
    const clearPairedHint = vi.fn();
    const reload = vi.fn();
    expect(await signOutPairedDevice({ devicesSignOut }, { clearPairedHint, reload })).toBe(true);
    expect(devicesSignOut).toHaveBeenCalledTimes(1);
    expect(clearPairedHint).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("keeps the device signed in when the server refuses", async () => {
    const devicesSignOut = vi.fn().mockRejectedValue(new Error("offline"));
    const clearPairedHint = vi.fn();
    const reload = vi.fn();
    expect(await signOutPairedDevice({ devicesSignOut }, { clearPairedHint, reload })).toBe(false);
    expect(clearPairedHint).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
