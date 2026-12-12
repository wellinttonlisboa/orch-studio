import { test } from "node:test";
import assert from "node:assert/strict";
import { turns } from "../src/domain/session.ts";

test("a chat splits into turns: what the developer asked and what the agent did for it", () => {
  const t = turns([
    { role: "developer", event: "message", text: "extraia o método" },
    { role: "agent", event: "text", text: "feito" },
    { role: "agent", event: "tool", tool: "Edit" },
    { role: "agent", event: "turn_end", ok: true, cost: 0.02 },
    { role: "developer", event: "message", text: "renomeie" },
    { role: "agent", event: "text", text: "pronto" },
    { role: "developer", event: "commit", sha: "abc" },
  ]);
  assert.equal(t.length, 2);
  assert.equal(t[0]!.ask?.text, "extraia o método");
  assert.equal(t[0]!.agent.length, 2);
  assert.equal(t[0]!.end?.cost, 0.02);
  assert.equal(t[1]!.end, null);   // still running
});

test("a commit message links to its card or session and to the ids it cites", async () => {
  const { citedIn, ago } = await import("../src/domain/git.ts");
  assert.deepEqual(citedIn("#600 TASK-1: valida o limite"), { card: "600", ids: ["TASK-1"] });
  assert.deepEqual(citedIn("#SESSION-3: renomeia"), { card: "SESSION-3", ids: [] });
  assert.deepEqual(citedIn("ajusta o README"), { card: null, ids: [] });
  assert.deepEqual(ago("2026-12-04T10:00:00Z", Date.parse("2026-12-04T12:30:00Z")), { n: 2, unit: "h" });
});
