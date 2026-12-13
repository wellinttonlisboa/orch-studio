import { test } from "node:test";
import assert from "node:assert/strict";
import { activities, elapsed, touchedFiles } from "../src/domain/live.ts";

test("each start opens a new activity with its own result", () => {
  const acts = activities([
    { event: "start", skill: "specify", model: "opus", started: 10 },
    { event: "text", text: "lendo" },
    { event: "result", ok: true, cost: 0.5, turns: 3 },
    { event: "start", skill: "plan" },
    { event: "tool", tool: "Read", detail: "src/A.java" },
  ]);
  assert.equal(acts.length, 2);
  assert.equal(acts[0]!.started, 10000);
  assert.deepEqual(acts[0]!.result, { ok: true, cost: 0.5, turns: 3, text: "" });
  assert.equal(acts[1]!.result, null);
});

test("touched files keep the strongest use, newest first", () => {
  const files = touchedFiles(
    [
      { event: "tool", tool: "Read", detail: "/repo/src/A.java" },
      { event: "tool", tool: "Read", detail: "/repo/src/B.java" },
      { event: "tool", tool: "Edit", detail: "/repo/src/A.java" },
      { event: "tool", tool: "Bash", detail: "mvn test" },
    ],
    "/repo",
  );
  assert.deepEqual(files, [
    { path: "src/A.java", kind: "edit" },
    { path: "src/B.java", kind: "read" },
  ]);
});

test("elapsed reads like a clock", () => {
  assert.equal(elapsed(5_000), "5s");
  assert.equal(elapsed(83_000), "1m 23s");
  assert.equal(elapsed(3_720_000), "1h 02m");
});

test("the agent's task list follows TodoWrite, TaskCreate and TaskUpdate", async () => {
  const { agentTodos } = await import("../src/domain/live.ts");
  assert.deepEqual(
    agentTodos([
      {
        event: "todo",
        op: "set",
        items: [
          { text: "ler TASK-1", status: "completed" },
          { text: "testar", status: "in_progress" },
        ],
      },
    ]).map((t) => t.status),
    ["completed", "in_progress"],
  );
  const list = agentTodos([
    { event: "todo", op: "add", text: "a" },
    { event: "todo", op: "add", text: "b" },
    { event: "todo", op: "add", text: "c" },
    { event: "todo", op: "update", id: "1", status: "completed" },
    { event: "todo", op: "update", id: "2", status: "in_progress" },
    { event: "todo", op: "update", id: "3", status: "deleted" },
  ]);
  assert.deepEqual(list, [
    { text: "a", status: "completed" },
    { text: "b", status: "in_progress" },
  ]);
});
