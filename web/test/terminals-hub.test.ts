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

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const fresh: TerminalInfo = {
  id: "t1",
  project: "",
  cwd: "/",
  title: "fish",
  kind: "home",
  card: "",
  started: 0,
  running: true,
  exit: null,
};

/** An API whose first read of t1 returns the given output; the next reads wait forever, like an idle shell. */
function fakeApi(firstRead: Promise<{ data: string; next: number; running: boolean }>) {
  let reads = 0;
  return {
    terminals: vi.fn(async () => ({ available: true, terminals: [fresh] })),
    openTerminal: vi.fn(async () => fresh),
    readTerminal: vi.fn(() => (reads++ === 0 ? firstRead : new Promise(() => {}))),
    terminalDo: vi.fn(async () => ({})),
  };
}

test("the reply to a fresh shell's device attributes query goes back to its PTY", async () => {
  const api = fakeApi(Promise.resolve({ data: btoa("\x1b[0c"), next: 4, running: true }));
  const hub = new TerminalHub(api as never);
  await hub.open({ where: "home" }, { cols: 80, rows: 24 });
  await vi.waitFor(() => assert.equal(api.terminalDo.mock.calls.length, 1));
  assert.deepEqual(api.terminalDo.mock.calls[0], ["t1", "input", { data: "\x1b[?62;22c" }]);
});

test("a load racing the open does not swallow the fresh shell's query replies", async () => {
  const first = deferred<{ data: string; next: number; running: boolean }>();
  const opened = deferred<TerminalInfo>();
  const api = fakeApi(first.promise);
  api.openTerminal.mockImplementation(() => opened.promise);
  const hub = new TerminalHub(api as never);
  const opening = hub.open({ where: "home" }, { cols: 80, rows: 24 });
  await hub.load(); // the list already has the new shell: followed as a replay
  opened.resolve(fresh);
  await opening;
  first.resolve({ data: btoa("\x1b[6n\x1b[0c"), next: 8, running: true });
  await vi.waitFor(() => assert.equal(api.terminalDo.mock.calls.length, 1));
  assert.deepEqual(api.terminalDo.mock.calls[0], ["t1", "input", { data: "\x1b[1;1R\x1b[?62;22c" }]);
});

test("the old output of a shell found on reload is not answered again", async () => {
  const api = fakeApi(Promise.resolve({ data: btoa("\x1b[0c"), next: 4, running: true }));
  const hub = new TerminalHub(api as never);
  await hub.load();
  await vi.waitFor(() => assert.equal(api.readTerminal.mock.calls.length, 2));
  assert.equal(api.terminalDo.mock.calls.length, 0);
});

test("keys go to the shell in the order they were typed, one request at a time", async () => {
  const answers: Array<() => void> = [];
  const api = {
    terminalDo: vi.fn(() => new Promise<object>((r) => answers.push(() => r({})))),
  };
  const hub = new TerminalHub(api as never);
  for (const key of "seq 1 300") hub.send("t1", key);
  assert.deepEqual(api.terminalDo.mock.calls, [["t1", "input", { data: "s" }]]);
  answers[0]();
  await vi.waitFor(() => assert.equal(api.terminalDo.mock.calls.length, 2));
  assert.deepEqual(api.terminalDo.mock.calls[1], ["t1", "input", { data: "eq 1 300" }]);
  answers[1]();
  hub.send("t1", "\r");
  await vi.waitFor(() => assert.equal(api.terminalDo.mock.calls.length, 3));
  assert.deepEqual(api.terminalDo.mock.calls[2], ["t1", "input", { data: "\r" }]);
});
