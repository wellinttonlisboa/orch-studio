// The review of a card: the change, the tests that prove it, the findings, the history and what it cost.
// Pure model, no I/O: the screens only arrange what these functions return.
import type { ChangedFile } from "./change.ts";
import type { CardSummary } from "./card.ts";
import { pendingDecision } from "./card.ts";
import { t } from "../ui/i18n/index.ts";

export interface ReviewStep {
  id: string;
  title: string;
  status: string;
  criteria: string[];
  tests: string[];
  files: string[];
}
export interface ReviewTest {
  id: string;
  criterion: string;
  level: string;
  scenario: string;
  automated: boolean;
  status: string;
  suite: string;
  ranAt: string;
  log: string;
}
export interface ReviewFinding {
  id: string;
  severity: string;
  status: string;
  text: string;
  file: string;
  line: number | null;
  step: string;
}
export interface ReviewIssue {
  tool: string;
  rule: string;
  severity: string;
  file: string;
  line: number | null;
  message: string;
}
export interface ReviewCommit {
  short: string;
  subject: string;
  date: string;
  author: string;
  files: string[];
  steps: string[];
}
export interface TimelineRow {
  ts: string;
  kind: "ok" | "fail" | "wait" | "developer";
  event: string;
  args: Record<string, string | number | boolean>;
}
export interface Activity {
  key: string;
  skill: string;
  step: string;
  phase: string;
  start: string;
  end: string;
  seconds: number;
  ok: boolean;
  attempt: number;
  cost: number;
  tokensIn: number;
  tokensOut: number;
  rework: boolean;
  cause: string;
  model: string;
}
export interface Wait {
  kind: "gate" | "blocked";
  gate: string;
  start: string;
  end: string;
  seconds: number;
  message: string;
}
export interface Bucket {
  cost: number;
  rework: number;
  runs: number;
  seconds?: number;
  tokensIn?: number;
  tokensOut?: number;
  phase?: string;
}
export interface CostSummary {
  cost: number;
  reworkCost: number;
  reworkShare: number;
  tokensIn: number;
  tokensOut: number;
  cacheRead: number;
  runs: number;
  reworkRuns: number;
  firstPassYield: number;
  leadSeconds: number;
  agentSeconds: number;
  waitingSeconds: number;
  blockedSeconds: number;
  decisions: Record<string, number>;
  phases: Record<string, Bucket>;
  skills: Record<string, Bucket>;
  models: Record<string, Bucket>;
  causes: Record<string, { cost: number; runs: number }>;
}
export interface FlowGate {
  artifact: string;
  file: string;
  status: string;
  approvedBy: string;
  approvedAt: string;
  returned: number;
}

export interface CardReview {
  how: string;
  base: string;
  head: string;
  files: ChangedFile[];
  binary: string[];
  uncommitted: string[];
  commits: ReviewCommit[];
  summary: { delivers: string; problem: string };
  flow: FlowGate[];
  verdict: string;
  steps: ReviewStep[];
  criteria: { id: string; text: string; tests: string[] }[];
  tests: ReviewTest[];
  findings: ReviewFinding[];
  issues: ReviewIssue[];
  timeline: TimelineRow[];
  prompts: { name: string; step: string; title: string; status: string; text: string }[];
  costs: { summary: CostSummary; waits: Wait[]; activities: Activity[]; terminal: TerminalUsage };
}

export const OUTSIDE = "outside";

/** One layer of the guided review: a task of the plan, in plan order, with everything that belongs to it. */
export interface Layer {
  id: string; // TASK-n, or OUTSIDE for files no task names
  title: string;
  status: string;
  files: ChangedFile[];
  criteria: string[];
  tests: ReviewTest[];
  findings: ReviewFinding[];
  issues: ReviewIssue[];
  commits: ReviewCommit[];
  activities: Activity[];
  prompt: CardReview["prompts"][number] | null;
  added: number;
  removed: number;
}

function sameFile(path: string, mention: string): boolean {
  const m = mention.replace(/^\/+|`/g, "");
  return !!m && (path === m || path.endsWith(`/${m}`) || m.endsWith(`/${path}`));
}

export function layers(review: CardReview): Layer[] {
  const tests = new Map(review.tests.map((t) => [t.id, t]));
  const make = (
    id: string,
    title: string,
    status: string,
    files: ChangedFile[],
    criteria: string[],
    testIds: string[],
  ): Layer => {
    const paths = files.map((f) => f.path);
    const findings = review.findings.filter((f) => f.step === id || (f.file && paths.some((p) => sameFile(p, f.file))));
    return {
      id,
      title,
      status,
      files,
      criteria,
      tests: testIds.map((t) => tests.get(t)).filter((t): t is ReviewTest => !!t),
      findings: findings.filter((f, i) => findings.findIndex((g) => g.id === f.id) === i),
      issues: review.issues.filter((i) => i.file && paths.some((p) => sameFile(p, i.file))),
      commits: review.commits.filter(
        (c) => c.steps.includes(id) || (id === OUTSIDE && c.files.some((f) => paths.includes(f))),
      ),
      activities: review.costs.activities.filter((a) => a.step === id),
      prompt: review.prompts.find((p) => p.step === id) ?? null,
      added: files.reduce((n, f) => n + f.added, 0),
      removed: files.reduce((n, f) => n + f.removed, 0),
    };
  };
  const out = review.steps.map((s) =>
    make(
      s.id,
      s.title,
      s.status,
      review.files.filter((f) => f.steps.includes(s.id)),
      s.criteria,
      s.tests,
    ),
  );
  const outside = review.files.filter((f) => !f.steps.length);
  if (outside.length) out.push(make(OUTSIDE, "", "", outside, [], []));
  return out;
}

/** What needs the developer's attention before approving, most serious first; each item says where to look. */
export type AttentionKind =
  "gate" | "finding" | "accepted" | "failing" | "untested" | "uncommitted" | "outside" | "reservations";
export interface Attention {
  kind: AttentionKind;
  ids: string[];
  section: Section;
}

export function attention(review: CardReview): Attention[] {
  const out: Attention[] = [];
  const waiting = review.flow.filter(
    (g) => g.status === "draft" && ["review", "test_report", "signoff"].includes(g.artifact.replace(/-/g, "_")),
  );
  if (waiting.length) out.push({ kind: "gate", ids: waiting.map((g) => g.artifact), section: "overview" });
  const open = review.findings.filter((f) => f.status === "open");
  if (open.length) out.push({ kind: "finding", ids: open.map((f) => f.id), section: "guided" });
  const failing = review.tests.filter((t) => t.status === "failed");
  if (failing.length) out.push({ kind: "failing", ids: failing.map((t) => t.id), section: "tests" });
  const untested = review.criteria.filter((c) => !c.tests.length);
  if (untested.length) out.push({ kind: "untested", ids: untested.map((c) => c.id), section: "tests" });
  const accepted = review.findings.filter((f) => f.status === "accepted");
  if (accepted.length) out.push({ kind: "accepted", ids: accepted.map((f) => f.id), section: "guided" });
  if (review.uncommitted.length) out.push({ kind: "uncommitted", ids: review.uncommitted, section: "guided" });
  const outside = review.files.filter((f) => !f.inPlan).map((f) => f.path);
  if (outside.length) out.push({ kind: "outside", ids: outside, section: "guided" });
  if (review.verdict === "approved_with_reservations") out.push({ kind: "reservations", ids: [], section: "overview" });
  return out;
}

/** Tokens of the developer's own Claude Code turns on the card (the orch-studio mod adds them up, on this machine). */
export interface TerminalUsage {
  turns: number;
  tokensIn: number;
  tokensOut: number;
  cacheRead: number;
  cacheWrite: number;
  seconds: number;
}

export const SECTIONS = ["overview", "guided", "tests", "trace", "history", "costs"] as const;
export type Section = (typeof SECTIONS)[number];
export const sectionOf = (value: string | null): Section => {
  if (value === "findings") return "guided";
  return (SECTIONS as readonly string[]).includes(value ?? "") ? (value as Section) : "overview";
};

export type TraceTone = "ok" | "bad" | "you" | "neutral";

/** Uma linha do grafo critério → task → teste (proposta Revisão). */
export interface CriterionTraceRow {
  criterionId: string;
  criterionTitle: string;
  criterionTone: TraceTone;
  taskId: string;
  taskTitle: string;
  taskTone: TraceTone;
  testLabel: string;
  testDetail: string;
  testTone: TraceTone;
}

function testToneForIds(ids: string[], status: Map<string, string>): TraceTone {
  if (!ids.length) return "you";
  if (ids.some((id) => status.get(id) === "failed")) return "bad";
  if (ids.every((id) => status.get(id) === "passed")) return "ok";
  return "neutral";
}

function criterionTitle(review: CardReview, id: string): string {
  const c = review.criteria.find((x) => x.id === id);
  if (!c) return id;
  const plain = c.text
    .replace(/\*\*|__|`/g, "")
    .split("\n")[0]
    ?.trim();
  return plain?.slice(0, 80) || id;
}

/** Linhas do rastreio critério → task → teste para a seção Rastreio. */
export function criterionTraceRows(review: CardReview): CriterionTraceRow[] {
  const status = new Map(review.tests.map((t) => [t.id, t.status]));
  const testById = new Map(review.tests.map((t) => [t.id, t]));
  const rows: CriterionTraceRow[] = [];
  const critIds =
    review.criteria.length > 0
      ? review.criteria.map((c) => c.id)
      : [...new Set(review.steps.flatMap((s) => s.criteria))];

  for (const critId of critIds) {
    const critTests = review.criteria.find((c) => c.id === critId)?.tests ?? [];
    const tasks = review.steps.filter((s) => s.criteria.includes(critId));
    if (!tasks.length) {
      rows.push({
        criterionId: critId,
        criterionTitle: criterionTitle(review, critId),
        criterionTone: critTests.length ? testToneForIds(critTests, status) : "you",
        taskId: "—",
        taskTitle: "—",
        taskTone: "neutral",
        testLabel: "—",
        testDetail: t("ui.review.trace.no_task_in_plan"),
        testTone: "you",
      });
      continue;
    }
    for (const task of tasks) {
      const testIds = [...new Set([...task.tests, ...critTests])].filter(Boolean);
      if (!testIds.length) {
        rows.push({
          criterionId: critId,
          criterionTitle: criterionTitle(review, critId),
          criterionTone: "you",
          taskId: task.id,
          taskTitle: task.title || task.id,
          taskTone: task.status === "done" ? "ok" : "neutral",
          testLabel: t("ui.review.trace.no_test"),
          testDetail: t("ui.review.trace.no_test_proves_criterion"),
          testTone: "you",
        });
        continue;
      }
      const labels = testIds.map((id) => id).join(" · ");
      const levels = [...new Set(testIds.map((id) => testById.get(id)?.level).filter(Boolean))];
      const detail =
        testIds.length > 1
          ? t("ui.review.trace.multiple_passing", { levels: levels.join(" · ") })
          : testById.get(testIds[0]!)?.scenario || testById.get(testIds[0]!)?.status || "";
      rows.push({
        criterionId: critId,
        criterionTitle: criterionTitle(review, critId),
        criterionTone: testToneForIds(critTests.length ? critTests : testIds, status),
        taskId: task.id,
        taskTitle: task.title || task.id,
        taskTone: task.status === "done" ? "ok" : "neutral",
        testLabel: labels,
        testDetail: detail,
        testTone: testToneForIds(testIds, status),
      });
    }
  }
  return rows;
}

/** Cards do projeto cuja próxima decisão é típica da aba Revisão. */
export function reviewQueueCards(cards: CardSummary[]): CardSummary[] {
  return cards.filter((c) => {
    const d = pendingDecision(c);
    return d && (d.kind === "commit" || d.kind === "verdict" || d.kind === "failing-tests");
  });
}

/** A criterion is proven when it has tests and all of them passed. */
export function proven(review: CardReview): { proven: number; total: number } {
  const status = new Map(review.tests.map((t) => [t.id, t.status]));
  const total = review.criteria.length;
  return {
    total,
    proven: review.criteria.filter((c) => c.tests.length && c.tests.every((t) => status.get(t) === "passed")).length,
  };
}

/** The history grouped by local day, newest day first, keeping the order inside a day. */
export type HistoryFilter = "all" | "developer" | "agent" | "wait";
export function historyByDay(
  rows: TimelineRow[],
  filter: HistoryFilter = "all",
): { day: string; rows: TimelineRow[] }[] {
  const keep = rows.filter(
    (r) =>
      filter === "all" ||
      (filter === "developer"
        ? r.kind === "developer"
        : filter === "wait"
          ? r.kind === "wait"
          : r.kind === "ok" || r.kind === "fail"),
  );
  const days = new Map<string, TimelineRow[]>();
  for (const r of keep) {
    const day = (r.ts || "").slice(0, 10) || "—";
    days.set(day, [...(days.get(day) ?? []), r]);
  }
  return [...days].sort((a, b) => b[0].localeCompare(a[0])).map(([day, list]) => ({ day, rows: list }));
}

/** Rows of a ranking bar chart: each value as a share of the largest one, in descending order. */
export function ranking(
  buckets: Record<string, Bucket>,
): { key: string; cost: number; rework: number; runs: number; share: number; reworkShare: number }[] {
  const rows = Object.entries(buckets)
    .map(([key, b]) => ({ key, cost: b.cost, rework: b.rework, runs: b.runs }))
    .filter((r) => r.cost > 0)
    .sort((a, b) => b.cost - a.cost);
  const top = Math.max(0, ...rows.map((r) => r.cost));
  return rows.map((r) => ({ ...r, share: top ? r.cost / top : 0, reworkShare: top ? r.rework / top : 0 }));
}

/** "2d 4h", "3h 05m", "12m", "40s". */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m) return `${m}m`;
  return `${s}s`;
}

/** Reviewed layers are a note of the reader, kept in this browser per card. */
const KEY = (card: string) => `orch-review-seen:${card}`;
export function seenLayers(card: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY(card)) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
export function markSeen(card: string, layer: string, seen: boolean): Set<string> {
  const set = seenLayers(card);
  if (seen) set.add(layer);
  else set.delete(layer);
  try {
    localStorage.setItem(KEY(card), JSON.stringify([...set]));
  } catch {
    /* private mode: kept for this view only */
  }
  return set;
}

// ------------------------------------------------------------------------------------------- trace graph

/** The trace of a card as five columns: tests → criteria → tasks → files → findings. */
export const TRACE_COLUMNS = ["test", "criterion", "task", "file", "finding"] as const;
export type TraceColumn = (typeof TRACE_COLUMNS)[number];
export interface TraceNode {
  id: string; // the trace id, or the file path
  column: TraceColumn;
  label: string; // what the node shows (the file name for a file)
  tone: "" | "ok" | "bad" | "you";
  broken: string; // why the chain breaks here; empty when it doesn't
}
export interface TraceGraph {
  columns: TraceNode[][];
  edges: [string, string][];
}

export function traceGraph(review: CardReview): TraceGraph {
  const edges: [string, string][] = [];
  const add = (a: string, b: string) => {
    if (!edges.some(([x, y]) => x === a && y === b)) edges.push([a, b]);
  };
  const status = new Map(review.tests.map((t) => [t.id, t.status]));

  // criteria in their order; tests by the first criterion they prove; tasks in plan order
  const criteria = review.criteria.map((c) => c.id);
  for (const c of review.criteria) for (const t of c.tests) add(t, c.id);
  for (const t of review.tests) {
    for (const c of t.criterion.split(/[,\s]+/).filter((x) => /^CRITERION-\d+$/.test(x))) add(t.id, c);
  }
  const testRank = (id: string) => {
    const i = edges
      .filter(([a]) => a === id)
      .map(([, b]) => criteria.indexOf(b))
      .filter((n) => n >= 0);
    return i.length ? Math.min(...i) : Number.MAX_SAFE_INTEGER;
  };
  const tests = [...new Set([...review.tests.map((t) => t.id), ...review.criteria.flatMap((c) => c.tests)])].sort(
    (a, b) => testRank(a) - testRank(b) || a.localeCompare(b, undefined, { numeric: true }),
  );

  for (const s of review.steps) for (const c of s.criteria) add(c, s.id);
  const tasks = review.steps.map((s) => s.id);
  for (const f of review.files) for (const s of f.steps) add(s, f.path);
  const fileRank = (f: ChangedFile) =>
    Math.min(...f.steps.map((s) => tasks.indexOf(s)).filter((n) => n >= 0), Number.MAX_SAFE_INTEGER);
  const files = [...review.files].sort((a, b) => fileRank(a) - fileRank(b) || a.path.localeCompare(b.path));

  const fileOf = (mention: string) => review.files.find((f) => mention && sameFile(f.path, mention))?.path;
  for (const f of review.findings) {
    const path = fileOf(f.file);
    if (path) add(path, f.id);
    else if (f.step) add(f.step, f.id);
  }
  const fileOrder = files.map((f) => f.path);
  const findingRank = (f: ReviewFinding) => {
    const p = fileOf(f.file);
    return p ? fileOrder.indexOf(p) : Number.MAX_SAFE_INTEGER;
  };
  const findings = [...review.findings].sort((a, b) => findingRank(a) - findingRank(b));

  const into = (id: string) => edges.some(([, b]) => b === id);
  const from = (id: string) => edges.some(([a]) => a === id);
  const testTone = (id: string): TraceNode["tone"] =>
    status.get(id) === "passed" ? "ok" : status.get(id) === "failed" ? "bad" : "";
  return {
    edges,
    columns: [
      tests.map((id) => ({
        id,
        column: "test" as const,
        label: id,
        tone: testTone(id),
        broken: !from(id)
          ? t("ui.review.trace.test_without_criterion")
          : status.get(id) === "failed"
            ? t("ui.review.trace.test_failing")
            : "",
      })),
      criteria.map((id) => ({
        id,
        column: "criterion" as const,
        label: id,
        tone: "" as const,
        broken: !into(id)
          ? t("ui.review.trace.criterion_without_test")
          : !from(id)
            ? t("ui.review.trace.criterion_without_task")
            : "",
      })),
      tasks.map((id) => ({
        id,
        column: "task" as const,
        label: id,
        tone: "" as const,
        broken: !into(id)
          ? t("ui.review.trace.task_without_criterion")
          : !from(id) && review.files.length
            ? t("ui.review.trace.task_without_file")
            : "",
      })),
      files.map((f) => ({
        id: f.path,
        column: "file" as const,
        label: f.path.split("/").pop() ?? f.path,
        tone: "" as const,
        broken: !into(f.path) ? t("ui.review.trace.file_outside_plan") : "",
      })),
      findings.map((f) => ({
        id: f.id,
        column: "finding" as const,
        label: f.id,
        tone: (f.status === "open" ? "you" : f.status === "fixed" ? "ok" : "") as TraceNode["tone"],
        broken: "",
      })),
    ].map((col) => col.map((n) => (n.broken ? { ...n, tone: "bad" as const } : n))),
  };
}

/** The chain through a node: everything it reaches going left and going right, never sideways. */
export function traceChain(graph: TraceGraph, id: string): Set<string> {
  const seen = new Set([id]);
  const walk = (start: string, dir: 0 | 1) => {
    const queue = [start];
    while (queue.length) {
      const here = queue.shift()!;
      for (const e of graph.edges) {
        if (e[dir] === here && !seen.has(e[1 - dir]!)) {
          seen.add(e[1 - dir]!);
          queue.push(e[1 - dir]!);
        }
      }
    }
  };
  walk(id, 0);
  walk(id, 1);
  return seen;
}
