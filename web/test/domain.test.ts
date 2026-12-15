import assert from "node:assert/strict";
import { test } from "vitest";
import {
  boardColumn,
  decisionLabel,
  pendingDecision,
  phaseOfTarget,
  NO_FACTS,
  readableBody,
  tileView,
  validationProgress,
  type CardSummary,
  traceItems,
} from "../src/domain/card.ts";
import { buildTree } from "../src/domain/project.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";

const card = (over: Partial<CardSummary> = {}): CardSummary => ({
  id: "W-2",
  title: "Extrato",
  type: "feature",
  size: "medium",
  stage: "specify",
  phase: "specify",
  phaseIndex: 0,
  situation: "you",
  blocked: null,
  cost: 0,
  runningBy: null,
  updatedAt: null,
  gate: {
    name: "feature",
    choice: "approve",
    reason: "",
    command: null,
    waiting: [{ target: "feature", what: "" }],
    openQuestions: [],
    proposedVerdict: null,
  },
  ...over,
});

test("each gate becomes the decision of its own screen", () => {
  assert.equal(pendingDecision(card())?.screen, "specify");
  const prompts = card({
    phase: "prompts",
    gate: {
      ...card().gate!,
      name: "prompts",
      waiting: [
        { target: "PROMPT-1", what: "" },
        { target: "PROMPT-2", what: "" },
      ],
    },
  });
  const decision = pendingDecision(prompts)!;
  assert.deepEqual(
    [decision.kind, decision.screen, decisionLabel(decision)],
    ["approve", "prompts", "ui.approve.prompts"],
  );
  const homolog = card({ phase: "homolog", gate: { ...card().gate!, name: "homolog", choice: "deploy", waiting: [] } });
  assert.equal(pendingDecision(homolog)?.kind, "deploy-homolog");
  const production = card({
    phase: "homolog",
    gate: { ...card().gate!, name: "deploy", choice: "deploy", waiting: [] },
  });
  assert.equal(pendingDecision(production)?.screen, "production");
  assert.equal(pendingDecision(card({ situation: "agent", gate: null })), null);
});

test("the board groups cards by who acts now", () => {
  assert.equal(boardColumn(card()), "you");
  assert.equal(boardColumn(card({ situation: "agent" })), "agent");
  assert.equal(boardColumn(card({ situation: "ready" })), "waiting");
  assert.equal(boardColumn(card({ phase: "homolog" })), "homolog");
  assert.equal(boardColumn(card({ situation: "done", phase: "production" })), "done");
});

test("targets map to the phase that shows them", () => {
  assert.equal(phaseOfTarget("PROMPT-3"), "prompts");
  assert.equal(phaseOfTarget("test-design"), "test-design");
  assert.equal(phaseOfTarget("signoff"), "verdict");
  assert.equal(phaseOfTarget("unknown"), null);
});

test("validation progress and readable markdown", () => {
  const item = (state: "ok" | "failed" | "pending") => ({
    item: "X",
    text: "",
    state,
    evidence: "",
    note: "",
    by: "",
    at: "",
  });
  assert.deepEqual(validationProgress([item("ok"), item("failed"), item("pending")]), { done: 1, total: 3, failed: 1 });
  assert.equal(readableBody("## A\n<!-- guia -->\n\n\n\ntexto"), "## A\n\ntexto");
});

test("the file tree puts folders first and marks changed folders", () => {
  const tree = buildTree(["src/b.ts", "README.md", "src/a/x.ts"], { "src/a/x.ts": "M" });
  assert.deepEqual(
    tree.children.map((c) => c.name),
    ["src", "README.md"],
  );
  assert.deepEqual(
    tree.children[0]!.children.map((c) => c.name),
    ["a", "b.ts"],
  );
  assert.equal(tree.children[0]!.status, "•");
  assert.equal(tree.children[0]!.children[0]!.children[0]!.status, "M");
});

test("the API payload is validated and defaulted at the border", () => {
  const parsed = cardDetail.parse({ ...card(), phase: "nonsense", documents: null, rollout: undefined });
  assert.equal(parsed.phase, "specify");
  assert.deepEqual(parsed.documents, []);
  assert.deepEqual(parsed.rollout.items, []);
});

import { focusedStep, resolveScreen } from "../src/domain/card.ts";

test("steps ahead of the card do not open, and each step keeps its own focus", () => {
  const card = {
    phase: "specify" as const,
    phases: [
      { key: "specify" as const, label: "", state: "current" as const },
      { key: "analysis" as const, label: "", state: "next" as const },
      { key: "test-design" as const, label: "", state: "next" as const },
      { key: "tasks" as const, label: "", state: "next" as const },
    ],
  };
  assert.equal(resolveScreen(card, "plan", "specify"), "specify");
  const later = {
    ...card,
    phases: card.phases.map((p) => ({ ...p, state: p.key === "specify" ? ("done" as const) : ("current" as const) })),
  };
  assert.equal(resolveScreen(later, "plan", "specify"), "plan");
  assert.equal(focusedStep(later, "plan", "tasks"), "tasks");
  assert.equal(focusedStep(later, "plan", null), "analysis");
  assert.equal(focusedStep(card, "plan", "tasks"), "analysis");
});

import { documentSections } from "../src/domain/card.ts";

test("a document splits into its sections, empty ones included", () => {
  const body = "---\nstatus: draft\n---\n# T\n\n## Contexto\n\nUm texto.\n\n## Escopo\n\n## Fora de escopo\n- nada\n";
  assert.deepEqual(documentSections(body), [
    { title: "Contexto", text: "Um texto." },
    { title: "Escopo", text: "" },
    { title: "Fora de escopo", text: "- nada" },
  ]);
});

const summary = (over: Partial<CardSummary>): CardSummary => ({
  id: "1",
  title: "t",
  type: "feature",
  size: "medium",
  stage: "",
  phase: "specify",
  phaseIndex: 0,
  situation: "ready",
  gate: null,
  blocked: null,
  cost: 0,
  runningBy: null,
  updatedAt: null,
  facts: NO_FACTS,
  live: null,
  ...over,
});

test("a tile says what happens now, in one line", () => {
  const asking = tileView(
    summary({
      situation: "you",
      facts: { ...NO_FACTS, questions: { total: 6, open: 6 } },
      gate: {
        name: "feature",
        choice: "approve",
        reason: "",
        command: null,
        waiting: [{ target: "feature", what: "" }],
        openQuestions: [],
        proposedVerdict: null,
      },
    }),
  );
  assert.deepEqual(
    [asking.tone, asking.status],
    ["you", { id: "ui.answer.question.answer.questions", vars: { n: 6 } }],
  );
  const working = tileView(
    summary({
      situation: "agent",
      phase: "implement",
      facts: { ...NO_FACTS, task: { id: "TASK-2", index: 2, total: 4 } },
      live: { event: "tool", tool: "Edit", detail: "/repo/src/Statement.java" },
    }),
  );
  assert.deepEqual(
    [working.tone, working.status, working.context],
    [
      "agent",
      { id: "ui.editing", vars: { x: "Statement.java" } },
      { id: "ui.of.2", vars: { task: "TASK-2", total: 4 } },
    ],
  );
  const done = tileView(
    summary({ situation: "done", phase: "production", facts: { ...NO_FACTS, production: "v1.2.0" } }),
  );
  assert.deepEqual([done.tone, done.context], ["ok", { id: "v1.2.0" }]);
});

import { blockNotice, splitAnswer } from "../src/domain/card.ts";

test("a blocked card says why in words a developer acts on", () => {
  const workflow = (error: string) => ({
    status: "blocked",
    message: "",
    runs: 1,
    activities: [
      { ts: null, key: "specify:spec.md", skill: "specify", step: null, ok: false, cost: 0, model: null, error },
    ],
  });
  const limit = blockNotice({
    blocked: "spec:spec.md failed 3 times",
    workflow: workflow("You've hit your 5-hour limit · resets 12:40pm (America/Bahia)"),
  });
  assert.deepEqual([limit?.kind, limit?.resetsAt], ["limit", "12:40pm"]);
  const failures = blockNotice({
    blocked: "spec:spec.md failed 3 times; a developer must look",
    workflow: workflow("exit 1"),
  });
  assert.deepEqual(failures?.title, { id: "ui.the.agent.failed.times.in.a", vars: { n: 3 } });
  assert.equal(blockNotice({ blocked: null, workflow: { status: "", message: "", runs: 0, activities: [] } }), null);
});

test("an answer splits into what was said, who and when", () => {
  assert.deepEqual(splitAnswer("Idempotente (devolve a carteira) (Ana Souza, 2026-11-30)"), {
    text: "Idempotente (devolve a carteira)",
    by: "Ana Souza",
    day: "2026-11-30",
  });
  assert.deepEqual(splitAnswer("só isso"), { text: "só isso", by: "", day: "" });
});

test("traced bullets split into id, references, tags, text and reason", () => {
  const items = traceItems(
    "- **DECISION-1** (CRITERION-1, CRITERION-3) O saldo entra. Motivo: porque sim (RN-3).\n- **DECISION-2** (CRITERION-1) Faz algo\n  continuando aqui. Motivo: falha cedo. [ADR]\n",
  );
  assert.equal(items!.length, 2);
  assert.deepEqual(items![0]!.refs, ["CRITERION-1", "CRITERION-3"]);
  assert.equal(items![0]!.why, "Porque sim (RN-3).");
  assert.deepEqual(items![1]!.tags, ["ADR"]);
  assert.equal(items![1]!.text, "Faz algo continuando aqui.");
  assert.equal(traceItems("Um parágrafo qualquer."), null);
});

test("a project belongs to who opened it and can be in more than one situation for the filter", async () => {
  const { involves, inState, projectState } = await import("../src/domain/project.ts");
  const p = { exists: true, git: true, initialized: true, owner: "ana@x.com" };
  const s = {
    waiting: 1,
    agents: 2,
    sprint: null,
    developers: [{ user: "bia@x.com", name: "Bia", initials: "B" }],
  } as never;
  assert.ok(involves(p, s, "ana@x.com"));
  assert.ok(involves(p, s, "bia@x.com"));
  assert.ok(!involves(p, s, "caio@x.com"));
  assert.ok(involves({ owner: "ana@x.com" }, null, "ana@x.com")); // not started yet: still hers
  assert.equal(projectState(p, s, 0), "you");
  assert.ok(inState(p, s, 0, "you") && inState(p, s, 0, "agent") && inState(p, s, 0, "nosprint"));
  assert.ok(!inState(p, s, 0, "health") && !inState(p, s, 0, "start"));
  assert.ok(inState({ ...p, git: false }, null, 0, "start"));
});

test("a blocked card is named as on its page: the Claude limit, or the failures in a row", () => {
  const limit = pendingDecision(
    card({
      situation: "blocked",
      gate: null,
      blocked: "triage:spec.md failed 1 times; a developer must look",
      blockedDetail: "You've hit your usage limit · resets 7pm (America/Bahia)",
    }),
  )!;
  assert.equal(limit.kind, "blocked");
  assert.equal(limit.reason, "ui.claude.usage.limit.reached.it.resets");
  assert.match(String(limit.vars?.time), /^7pm/);
  const failed = pendingDecision(
    card({ situation: "blocked", gate: null, blocked: "triage:spec.md failed 2 times; a developer must look" }),
  )!;
  assert.equal(failed.reason, "ui.the.agent.failed.times.in.a");
  assert.equal(failed.vars?.n, 2);
});

test("a model is named as people say it", async () => {
  const { modelLabel } = await import("../src/domain/models.ts");
  assert.equal(modelLabel("claude-opus-4-1-20250805"), "Opus 4.1");
  assert.equal(modelLabel("claude-opus-5-5"), "Opus 5.5");
  assert.equal(modelLabel("claude-haiku-test"), "Haiku");
  assert.equal(modelLabel("sonnet"), "Sonnet");
  assert.equal(modelLabel("gpt-x"), "gpt-x");
});

import { firstRun, type ProjectSummary } from "../src/domain/project.ts";

const frProject = (id: string, over: Partial<{ exists: boolean; git: boolean; initialized: boolean }> = {}) => ({
  id,
  name: id,
  exists: true,
  git: true,
  initialized: true,
  ...over,
});
const frSummary = (over: Partial<ProjectSummary>) => ({ cards: 0, sprint: null, ...over }) as ProjectSummary;

test("first run: no project means no step is done", () => {
  assert.deepEqual(firstRun([], {}), { project: null, done: 0 });
});

test("first run: the steps follow what the project already has", () => {
  const sprint = { id: "S1", day: 1, workingDays: 10 };
  assert.equal(firstRun([frProject("a", { exists: false })], {})?.done, 0);
  assert.equal(firstRun([frProject("a", { initialized: false })], {})?.done, 1);
  assert.equal(firstRun([frProject("a", { git: false })], {})?.done, 1);
  assert.equal(firstRun([frProject("a")], { a: frSummary({}) })?.done, 2);
  assert.equal(firstRun([frProject("a")], { a: frSummary({ sprint }) })?.done, 3);
});

test("first run: it follows the project furthest along and ends with the first card", () => {
  const sprint = { id: "S1", day: 1, workingDays: 10 };
  const projects = [frProject("a", { initialized: false }), frProject("b"), frProject("c")];
  const summaries = { b: frSummary({}), c: frSummary({ sprint }) };
  assert.equal(firstRun(projects, summaries)?.project?.id, "c");
  assert.equal(firstRun(projects, { ...summaries, a: frSummary({ cards: 1 }) }), null);
  assert.equal(firstRun([frProject("a")], { a: frSummary({ cards: 1 }) }), null);
});
