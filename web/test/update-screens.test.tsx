/** @vitest-environment jsdom */
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UpdateCheck, UpdateJob } from "../src/domain/project.ts";
import { AboutDialog } from "../src/ui/overlays/about-dialog.tsx";
import { UpdateRailPopover } from "../src/ui/overlays/update-rail-popover.tsx";
import { UpdateDialog, UpdateDoneDialog, UpdateHost, UPDATED_FLAG } from "../src/ui/components/update.tsx";
import { useChromeStore } from "../src/ui/chrome-store.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const mocks = vi.hoisted(() => ({
  check: null as unknown,
  recheck: vi.fn(),
  api: { checkUpdate: vi.fn(), startUpdate: vi.fn(), updateJob: vi.fn() },
  projects: [] as unknown[],
}));

vi.mock("../src/ui/context.tsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ui/context.tsx")>();
  return {
    ...actual,
    useSessionVersion: () => "2.15.10",
    useStudio: () => ({ api: mocks.api }),
    useProjects: () => mocks.projects,
  };
});

vi.mock("../src/ui/components/update.tsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ui/components/update.tsx")>();
  return { ...actual, useUpdateCheck: () => [mocks.check, mocks.recheck] };
});

const PATH = "/Users/wlisboa/MoonSpace/projects/code/orch-studio";

function check(over: Partial<UpdateCheck> = {}): UpdateCheck {
  return {
    current: "2.15.10",
    latest: "2.16.0",
    available: true,
    reason: "version",
    behind: 3,
    changes: 3,
    notes: ["Redesigned update screens", "Fixed the step order"],
    skills: [],
    ts: 1_765_700_000,
    source: { kind: "checkout", path: PATH, index: "" },
    error: null,
    ...over,
  };
}

function job(state: UpdateJob["state"], steps: [string, string, number?, string?][], log = ""): UpdateJob {
  return {
    state,
    target: "2.16.0",
    log,
    projects: [],
    steps: steps.map(
      ([id, status, seconds = 0, detail = ""]) => ({ id, status, seconds, detail }) as UpdateJob["steps"][number],
    ),
  };
}

const projects = [
  { id: "a", name: "alpha", initialized: true, exists: true, filesOutdated: 2 },
  { id: "b", name: "beta", initialized: true, exists: true, filesOutdated: 0 },
];

beforeEach(() => {
  setLang("en");
  localStorage.clear();
  useChromeStore.setState({ updateOpen: false });
  mocks.check = check();
  mocks.recheck.mockReset().mockResolvedValue(null);
  mocks.api.checkUpdate.mockReset().mockResolvedValue(check());
  mocks.api.startUpdate.mockReset();
  mocks.api.updateJob.mockReset().mockResolvedValue(null);
  mocks.projects = projects;
});
afterEach(() => cleanup());

async function openPopover() {
  const user = userEvent.setup();
  render(<UpdateRailPopover />);
  await user.click(screen.getByRole("button", { name: "orch update" }));
  const panel = await screen.findByRole("dialog", { name: "orch update" });
  return { user, panel };
}

describe("update rail popover", () => {
  it("shows a new version with the badge, version line, meta rows and both actions", async () => {
    const { panel } = await openPopover();
    const p = within(panel);
    expect(p.getByText("New version 2.16.0")).toBeVisible();
    expect(p.getByText("new")).toBeVisible();
    expect(p.getByText("Version 2.15.10 → 2.16.0")).toBeVisible();
    expect(p.getByText("Redesigned update screens")).toBeVisible();
    expect(p.getByText("Last check")).toBeVisible();
    expect(p.getByText("Automatic check")).toBeVisible();
    expect(p.getByText("Twice a day")).toBeVisible();
    expect(p.getByText("Origin")).toBeVisible();
    expect(p.getByRole("button", { name: "Check now" })).toBeVisible();
    expect(p.getByRole("button", { name: "Update to 2.16.0" })).toBeVisible();
  });

  it("closes with the X", async () => {
    const { user, panel } = await openPopover();
    await user.click(within(panel).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "orch update" })).toBeNull();
  });

  it("says Orch is up to date, with the version in normal text and no update button", async () => {
    mocks.check = check({ available: false, latest: "2.15.10", reason: "", notes: [] });
    const { panel } = await openPopover();
    const p = within(panel);
    expect(p.getByText("Orch is up to date")).toBeVisible();
    expect(p.getByText("up to date")).toBeVisible();
    const version = p.getByText("Version 2.15.10");
    expect(version.className).not.toMatch(/font-mono/);
    expect(p.queryByRole("button", { name: /^Update/ })).toBeNull();
    expect(p.getByRole("button", { name: "Check now" })).toBeVisible();
  });

  it("offers the update for new changes under the same version number", async () => {
    mocks.check = check({ latest: "2.15.10", reason: "changes" });
    const { panel } = await openPopover();
    expect(within(panel).getByText("New changes available")).toBeVisible();
    expect(within(panel).getByText("changes")).toBeVisible();
    expect(within(panel).getByRole("button", { name: "Update now" })).toBeVisible();
  });

  it("shows a failed check as an alert with Try again", async () => {
    mocks.check = check({ available: false, error: { code: "update.check.failed", params: {} } });
    const { panel } = await openPopover();
    expect(within(panel).getByText("Could not check for updates")).toBeVisible();
    expect(within(panel).getByRole("alert")).toHaveTextContent("Could not reach the update source");
    expect(within(panel).getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("shows the checking state while Check now runs", async () => {
    let done: (c: UpdateCheck | null) => void = () => undefined;
    mocks.recheck.mockReturnValue(new Promise((r) => (done = r)));
    const { user, panel } = await openPopover();
    await user.click(within(panel).getByRole("button", { name: "Check now" }));
    expect(mocks.recheck).toHaveBeenCalledWith(true);
    expect(within(panel).getByText("Checking for updates…")).toBeVisible();
    expect(within(panel).getByRole("button", { name: "Checking…" })).toBeDisabled();
    await act(async () => done(check()));
    expect(await within(panel).findByText("New version 2.16.0")).toBeVisible();
  });

  it("shortens a long origin path and copies the full one", async () => {
    const { user, panel } = await openPopover();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    const shown = within(panel).getByText("/Users/wlisboa/…/orch-studio");
    expect(shown).toHaveAttribute("title", PATH);
    await user.click(within(panel).getByRole("button", { name: "Copy path" }));
    expect(writeText).toHaveBeenCalledWith(PATH);
    expect(await within(panel).findByRole("button", { name: "Path copied" })).toBeVisible();
  });

  it("opens the update dialog from Update and closes itself", async () => {
    const { user, panel } = await openPopover();
    await user.click(within(panel).getByRole("button", { name: "Update to 2.16.0" }));
    expect(useChromeStore.getState().updateOpen).toBe(true);
    expect(screen.queryByRole("dialog", { name: "orch update" })).toBeNull();
  });
});

describe("About dialog", () => {
  it("shares the panel, closes with the X and hands over to the update dialog", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<AboutDialog onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "orch update" });
    expect(within(dialog).getByText("New version 2.16.0")).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "Update to 2.16.0" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useChromeStore.getState().updateOpen).toBe(true);
    await user.click(within(dialog).getAllByRole("button", { name: "Close" })[0]!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("update dialog", () => {
  const open = (onClose = vi.fn()) => {
    render(<UpdateDialog check={mocks.check as UpdateCheck} projects={projects as never} onClose={onClose} />);
    return onClose;
  };

  it("confirms with the notes, the projects, Cancel on the left and Update on the right", async () => {
    const user = userEvent.setup();
    const onClose = open();
    const dialog = screen.getByRole("dialog", { name: "Update Orch Studio to 2.16.0" });
    const d = within(dialog);
    expect(d.getByText("Version 2.15.10 → 2.16.0")).toBeVisible();
    expect(d.getByText("The studio restarts at the end.")).toBeVisible();
    expect(d.getByRole("checkbox", { name: /alpha/ })).toBeChecked();
    expect(d.getByRole("checkbox", { name: /beta/ })).toBeChecked();
    const buttons = d.getAllByRole("button").map((b) => b.textContent);
    expect(buttons.indexOf("Cancel")).toBeLessThan(buttons.indexOf("Update now"));
    await user.click(d.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(d.getAllByRole("button", { name: "Close" })[0]!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("starts the update with the projects that stay checked", async () => {
    const user = userEvent.setup();
    mocks.api.startUpdate.mockResolvedValue(job("running", [["pull", "running"]]));
    open();
    await user.click(screen.getByRole("checkbox", { name: /beta/ }));
    await user.click(screen.getByRole("button", { name: "Update now" }));
    expect(mocks.api.startUpdate).toHaveBeenCalledWith(["a"]);
    expect(await screen.findByText("Updating Orch Studio")).toBeVisible();
  });

  it("lists the steps in the order the job gives, by state, and lets the studio be used meanwhile", async () => {
    mocks.api.updateJob.mockResolvedValue(
      job("running", [
        ["pull", "done", 3],
        ["install", "running"],
        ["app", "pending"],
      ]),
    );
    const onClose = open();
    await screen.findByText("Updating Orch Studio");
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((r) => r.getAttribute("data-status"))).toEqual(["done", "running", "pending"]);
    expect(rows[0]).toHaveTextContent("Pull changes from the Orch Studio");
    expect(rows[0]).toHaveTextContent("3 s");
    expect(screen.getByText("You can close this window; the update keeps going.")).toBeVisible();
    await userEvent.setup().click(screen.getByRole("button", { name: "Keep using the studio" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("says the studio is restarting while the restart step runs", async () => {
    mocks.api.updateJob.mockResolvedValue(
      job("running", [
        ["pull", "done", 3],
        ["restart", "running"],
      ]),
    );
    open();
    expect(await screen.findByText("Restarting the studio")).toBeVisible();
    expect(screen.getByText("The page reloads when the studio is back.")).toBeVisible();
  });

  it("opens the log by itself on failure, shows why, toggles it, and retries", async () => {
    const user = userEvent.setup();
    mocks.api.updateJob.mockResolvedValue(
      job(
        "failed",
        [
          ["pull", "done", 2],
          ["install", "failed", 5, "pip exited with 1"],
        ],
        "ERROR: no matching distribution",
      ),
    );
    mocks.api.startUpdate.mockResolvedValue(job("running", [["pull", "running"]]));
    // the failed job is read from the server on open only when running, so start one that fails
    mocks.api.updateJob.mockResolvedValueOnce(null);
    mocks.api.startUpdate.mockResolvedValueOnce(
      job(
        "failed",
        [
          ["pull", "done", 2],
          ["install", "failed", 5, "pip exited with 1"],
        ],
        "ERROR: no matching distribution",
      ),
    );
    const onClose = open();
    await user.click(screen.getByRole("button", { name: "Update now" }));
    expect(await screen.findByText("Update failed")).toBeVisible();
    expect(screen.getByText("Still on version 2.15.10")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("pip exited with 1");
    expect(screen.getByText("ERROR: no matching distribution")).toBeVisible();
    const toggle = screen.getByRole("button", { name: "Hide log" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(toggle);
    expect(screen.queryByText("ERROR: no matching distribution")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show log" }));
    expect(screen.getByText("ERROR: no matching distribution")).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    await user.click(screen.getAllByRole("button", { name: "Close" })[0]!);
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the finished state with Continue", async () => {
    const user = userEvent.setup();
    mocks.api.startUpdate.mockResolvedValue(job("done", [["pull", "done", 2]]));
    const onClose = open();
    await user.click(screen.getByRole("button", { name: "Update now" }));
    expect(await screen.findByText("Orch Studio updated")).toBeVisible();
    expect(screen.getByText("Now on version 2.16.0")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("update host", () => {
  it("opens the dialog when the store asks for it, and closes it with the X", async () => {
    const user = userEvent.setup();
    render(<UpdateHost />);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => useChromeStore.getState().openUpdate());
    const dialog = await screen.findByRole("dialog", { name: "Update Orch Studio to 2.16.0" });
    await user.click(within(dialog).getAllByRole("button", { name: "Close" })[0]!);
    await waitFor(() => expect(useChromeStore.getState().updateOpen).toBe(false));
  });

  it("confirms once after the studio comes back on the new version", async () => {
    const user = userEvent.setup();
    localStorage.setItem(UPDATED_FLAG, "1");
    render(<UpdateHost />);
    const dialog = await screen.findByRole("dialog", { name: "Orch Studio updated" });
    expect(within(dialog).getByText("Now on version 2.15.10")).toBeVisible();
    expect(localStorage.getItem(UPDATED_FLAG)).toBeNull();
    await user.click(within(dialog).getAllByRole("button", { name: "Close" })[0]!);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes the done notice with Continue", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<UpdateDoneDialog version="2.16.0" onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(onClose).toHaveBeenCalled();
  });
});
