import { test } from "vitest";
import assert from "node:assert/strict";
import {
  attention,
  duration,
  historyByDay,
  layers,
  OUTSIDE,
  proven,
  ranking,
  sectionOf,
  type CardReview,
} from "../src/domain/review.ts";

const file = (path: string, steps: string[], more: object = {}) =>
  ({
    path,
    status: "modified",
    before: "a",
    after: "b",
    ops: [],
    added: 2,
    removed: 1,
    steps,
    criteria: [],
    tests: [],
    findings: [],
    issues: [],
    uncommitted: false,
    inPlan: steps.length > 0,
    commits: [],
    ...more,
  }) as CardReview["files"][number];

const review = (over: Partial<CardReview> = {}): CardReview => ({
  how: "",
  base: "",
  head: "",
  binary: [],
  uncommitted: ["README.md"],
  verdict: "",
  files: [
    file("src/Wallet.java", ["TASK-1"]),
    file("src/Api.java", ["TASK-2"]),
    file("README.md", [], { uncommitted: true }),
  ],
  commits: [
    { short: "abc", subject: "#1 TASK-1: wallet", date: "", author: "", files: ["src/Wallet.java"], steps: ["TASK-1"] },
  ],
  summary: { delivers: "", problem: "" },
  flow: [{ artifact: "review", file: "review.md", status: "draft", approvedBy: "", approvedAt: "", returned: 0 }],
  steps: [
    { id: "TASK-1", title: "Carteira", status: "done", criteria: ["CRITERION-1"], tests: ["TEST-1"], files: [] },
    { id: "TASK-2", title: "API", status: "done", criteria: ["CRITERION-2"], tests: ["TEST-2"], files: [] },
  ],
  criteria: [
    { id: "CRITERION-1", text: "a", tests: ["TEST-1"] },
    { id: "CRITERION-2", text: "b", tests: ["TEST-2"] },
    { id: "CRITERION-3", text: "c", tests: [] },
  ],
  tests: [
    {
      id: "TEST-1",
      criterion: "CRITERION-1",
      level: "unit",
      scenario: "",
      automated: true,
      status: "passed",
      suite: "",
      ranAt: "",
      log: "",
    },
    {
      id: "TEST-2",
      criterion: "CRITERION-2",
      level: "integration",
      scenario: "",
      automated: true,
      status: "failed",
      suite: "",
      ranAt: "",
      log: "",
    },
  ],
  findings: [
    { id: "FINDING-1", severity: "minor", status: "open", text: "x", file: "src/Api.java", line: 3, step: "" },
  ],
  issues: [],
  timeline: [],
  prompts: [{ name: "TASK-1.md", step: "TASK-1", title: "", status: "approved", text: "" }],
  costs: {
    summary: {
      cost: 3,
      reworkCost: 1,
      reworkShare: 1 / 3,
      tokensIn: 0,
      tokensOut: 0,
      cacheRead: 0,
      runs: 3,
      reworkRuns: 1,
      firstPassYield: 0.5,
      leadSeconds: 0,
      agentSeconds: 0,
      waitingSeconds: 0,
      blockedSeconds: 0,
      decisions: {},
      phases: {
        planning: { cost: 1, rework: 0, runs: 1 },
        implementation: { cost: 2, rework: 1, runs: 2 },
        release: { cost: 0, rework: 0, runs: 0 },
      },
      skills: {},
      models: {},
      causes: {},
    },
    waits: [],
    terminal: { turns: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0, seconds: 0 },
    activities: [
      {
        key: "implement:TASK-1",
        skill: "implement",
        step: "TASK-1",
        phase: "implementation",
        start: "",
        end: "",
        seconds: 1,
        ok: true,
        attempt: 1,
        cost: 1,
        tokensIn: 0,
        tokensOut: 0,
        rework: false,
        cause: "",
        model: "sonnet",
      },
    ],
  },
  ...over,
});

test("the guided review has one layer per task in plan order, and one for files outside the plan", () => {
  const l = layers(review());
  assert.deepEqual(
    l.map((x) => x.id),
    ["TASK-1", "TASK-2", OUTSIDE],
  );
  assert.deepEqual(
    l[0]!.files.map((f) => f.path),
    ["src/Wallet.java"],
  );
  assert.equal(l[0]!.commits.length, 1);
  assert.equal(l[0]!.prompt?.name, "TASK-1.md");
  assert.equal(l[0]!.activities.length, 1);
  assert.deepEqual(
    l[1]!.findings.map((f) => f.id),
    ["FINDING-1"],
  ); // found by the file it points to
  assert.deepEqual(
    l[1]!.tests.map((t) => t.id),
    ["TEST-2"],
  );
  assert.deepEqual(
    l[2]!.files.map((f) => f.path),
    ["README.md"],
  );
});

test("attention lists what blocks an approval, most serious first", () => {
  const kinds = attention(review()).map((a) => a.kind);
  assert.deepEqual(kinds, ["gate", "finding", "failing", "untested", "uncommitted", "outside"]);
  assert.deepEqual(attention(review()).find((a) => a.kind === "untested")!.ids, ["CRITERION-3"]);
});

test("a criterion is proven only when every test of it passed", () => {
  assert.deepEqual(proven(review()), { proven: 1, total: 3 });
});

test("history groups by day, newest first, and filters by who acted", () => {
  const rows = [
    { ts: "2026-12-01T10:00:00", kind: "ok" as const, event: "activity", args: {} },
    { ts: "2026-12-02T09:00:00", kind: "developer" as const, event: "approve", args: {} },
    { ts: "2026-12-02T11:00:00", kind: "wait" as const, event: "waiting", args: {} },
  ];
  assert.deepEqual(
    historyByDay(rows).map((d) => [d.day, d.rows.length]),
    [
      ["2026-12-02", 2],
      ["2026-12-01", 1],
    ],
  );
  assert.deepEqual(
    historyByDay(rows, "developer").map((d) => d.day),
    ["2026-12-02"],
  );
  assert.deepEqual(
    historyByDay(rows, "agent").map((d) => d.day),
    ["2026-12-01"],
  );
});

test("cost rankings drop empty buckets and scale to the largest", () => {
  const r = ranking(review().costs.summary.phases);
  assert.deepEqual(
    r.map((x) => [x.key, x.share]),
    [
      ["implementation", 1],
      ["planning", 0.5],
    ],
  );
  assert.equal(r[0]!.reworkShare, 0.5);
});

test("durations and sections read well", () => {
  assert.equal(duration(40), "40s");
  assert.equal(duration(720), "12m");
  assert.equal(duration(3 * 3600 + 300), "3h 05m");
  assert.equal(duration(2 * 86400 + 4 * 3600), "2d 4h");
  assert.equal(sectionOf("costs"), "costs");
  assert.equal(sectionOf("trace"), "trace");
  assert.equal(sectionOf("findings"), "guided");
  assert.equal(sectionOf("nope"), "overview");
});

test("criterion trace rows link criterion, task, and test", async () => {
  const { criterionTraceRows } = await import("../src/domain/review.ts");
  const rows = criterionTraceRows(review());
  assert.ok(rows.length >= 2);
  assert.ok(rows.some((r) => r.criterionId === "CRITERION-1" && r.taskId === "TASK-1"));
});

test("review queue filters commit, verdict, and failing test decisions", async () => {
  const { reviewQueueCards } = await import("../src/domain/review.ts");
  const { pendingDecision } = await import("../src/domain/card.ts");
  const base = review().steps;
  void base;
  const card = {
    id: "1",
    title: "t",
    type: "feature" as const,
    phase: "implement" as const,
    stage: "",
    situation: "you" as const,
    running: false,
    facts: { createdBy: "", sprint: "", size: { set: false, by: "", who: "", model: null, at: "" } },
    updatedAt: "",
    gate: {
      name: "feature",
      choice: "commit",
      reason: "",
      command: null,
      waiting: [],
      openQuestions: [],
      proposedVerdict: null,
    },
  };
  assert.ok(pendingDecision(card as never));
  assert.equal(reviewQueueCards([card as never]).length, 1);
});

test("the trace graph links tests, criteria, tasks, files and findings, and marks where the chain breaks", async () => {
  const { traceGraph, traceChain } = await import("../src/domain/review.ts");
  const g = traceGraph(review());
  assert.deepEqual(
    g.columns.map((c) => c.map((n) => n.id)),
    [
      ["TEST-1", "TEST-2"],
      ["CRITERION-1", "CRITERION-2", "CRITERION-3"],
      ["TASK-1", "TASK-2"],
      ["src/Wallet.java", "src/Api.java", "README.md"],
      ["FINDING-1"],
    ],
  );
  const broken = Object.fromEntries(
    g.columns
      .flat()
      .filter((n) => n.broken)
      .map((n) => [n.id, n.broken]),
  );
  assert.deepEqual(broken, {
    "TEST-2": "Test failing",
    "CRITERION-3": "Criterion without test",
    "README.md": "File outside the plan",
  });
  assert.deepEqual([...traceChain(g, "TASK-2")].sort(), [
    "CRITERION-2",
    "FINDING-1",
    "TASK-2",
    "TEST-2",
    "src/Api.java",
  ]);
  assert.deepEqual([...traceChain(g, "TEST-1")].sort(), ["CRITERION-1", "TASK-1", "TEST-1", "src/Wallet.java"]);
});

test("the review keeps the developer's terminal tokens and defaults them when the server has none", async () => {
  const { cardReview } = await import("../src/infrastructure/schemas.ts");
  const base = { costs: { summary: {}, waits: [], activities: [] } };
  const none = cardReview.parse(base);
  assert.deepEqual(none.costs.terminal, {
    turns: 0,
    tokensIn: 0,
    tokensOut: 0,
    cacheRead: 0,
    cacheWrite: 0,
    seconds: 0,
  });
  const some = cardReview.parse({
    costs: {
      ...base.costs,
      terminal: { turns: 3, tokens_in: 10, tokens_out: 5, cache_read: 100, cache_write: 7, ms: 61000 },
    },
  });
  assert.deepEqual(some.costs.terminal, {
    turns: 3,
    tokensIn: 10,
    tokensOut: 5,
    cacheRead: 100,
    cacheWrite: 7,
    seconds: 61,
  });
});
