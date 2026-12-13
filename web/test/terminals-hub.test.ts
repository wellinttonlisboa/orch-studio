import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { TerminalHub } from "../src/application/terminals.ts";
import type { TerminalInfo } from "../src/domain/terminal.ts";

test("runningCount counts shells marked running", () => {
  const hub = new TerminalHub({} as never);
  const list: TerminalInfo[] = [
    { id: "a", project: "", cwd: "/", title: "zsh", kind: "home", card: "", started: 0, running: true, exit: null },
    { id: "b", project: "", cwd: "/", title: "zsh", kind: "home", card: "", started: 0, running: false, exit: 0 },
  ];
  vi.spyOn(hub, "list").mockReturnValue(list);
  vi.spyOn(hub, "running").mockImplementation((id) => id === "a");
  assert.equal(hub.runningCount(), 1);
});
