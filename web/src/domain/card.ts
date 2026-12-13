// The card as the developer sees it: a change on its way from refinement to production.
// Pure model and rules, no I/O. The infrastructure maps the API into these types.
import type { I18nKey } from "../ui/i18n/index.ts";
import { t } from "../ui/i18n/index.ts";

export type CardType = "feature" | "bug" | "hotfix";
export type Size = "small" | "medium" | "large";
export type Situation = "you" | "agent" | "ready" | "blocked" | "done";

export const PHASE_KEYS = [
  "specify",
  "analysis",
  "test-design",
  "tasks",
  "prompts",
  "implement",
  "review",
  "verdict",
  "homolog",
  "production",
] as const;
export type PhaseKey = (typeof PHASE_KEYS)[number];
export type PhaseState = "done" | "current" | "next" | "skipped";

export const PHASE_LABEL: Record<PhaseKey, I18nKey> = {
  specify: "ui.refinement",
  analysis: "ui.technical.analysis",
  "test-design": "ui.test.plan",
  tasks: "ui.development.plan",
  prompts: "ui.prompts",
  implement: "ui.implementation",
  review: "ui.code.review.and.tests",
  verdict: "ui.verdict",
  homolog: "ui.staging",
  production: "ui.production",
};

/**
 * The steps a developer sees, the same on the card, on the board and in the review: the gates of the flow plus the
 * implementation. Homologação and produção are one step, the release (the release skill records the whole way to
 * production); inside it, the release screens switch between the two.
 */
export const STEP_KEYS = [
  "specify",
  "analysis",
  "test-design",
  "tasks",
  "prompts",
  "implement",
  "review",
  "verdict",
  "release",
] as const;
export type StepKey = (typeof STEP_KEYS)[number];
export const STEP_LABEL: Record<StepKey, I18nKey> = {
  specify: "ui.refinement",
  analysis: "ui.technical.analysis",
  "test-design": "ui.test.plan",
  tasks: "ui.development.plan",
  prompts: "ui.prompts",
  implement: "ui.implementation",
  review: "ui.code.review.and.tests",
  verdict: "ui.verdict",
  release: "ui.release",
};
const RELEASE: PhaseKey[] = ["homolog", "production"];

export function stepOfPhase(phase: PhaseKey): StepKey {
  return RELEASE.includes(phase) ? "release" : (phase as StepKey);
}

/** 0-based position of a phase in the steps (for the bars of the board). */
export function stepIndex(phase: PhaseKey): number {
  return STEP_KEYS.indexOf(stepOfPhase(phase));
}

export interface JourneyStep {
  key: StepKey;
  state: PhaseState;
  target: PhaseKey;
  phases: { key: PhaseKey; state: PhaseState }[];
}

/** The card's phases folded into the steps: the release is done when production is, current from the moment
 * homologação starts, and opens on produção once homologação is done. */
export function journey(phases: { key: PhaseKey; state: PhaseState }[]): JourneyStep[] {
  return STEP_KEYS.map((key) => {
    if (key !== "release") {
      const p = phases.find((x) => x.key === key) ?? { key: key as PhaseKey, state: "next" as PhaseState };
      return { key, state: p.state, target: p.key, phases: [p] };
    }
    const parts = RELEASE.map((k) => phases.find((x) => x.key === k) ?? { key: k, state: "next" as PhaseState });
    const [h, p] = parts as [{ key: PhaseKey; state: PhaseState }, { key: PhaseKey; state: PhaseState }];
    const state: PhaseState =
      h.state === "skipped" && p.state === "skipped"
        ? "skipped"
        : p.state === "done"
          ? "done"
          : h.state === "current" || p.state === "current" || h.state === "done"
            ? "current"
            : "next";
    return {
      key,
      state,
      target: p.state === "current" || p.state === "done" || h.state === "done" ? "production" : "homolog",
      phases: parts,
    };
  });
}

/** Which screen shows each phase: the three planning documents share one screen, review and verdict another. */
export const PHASE_SCREEN: Record<PhaseKey, Screen> = {
  specify: "specify",
  analysis: "plan",
  "test-design": "plan",
  tasks: "plan",
  prompts: "prompts",
  implement: "implement",
  review: "quality",
  verdict: "quality",
  homolog: "homolog",
  production: "production",
};
export type Screen = "specify" | "plan" | "prompts" | "implement" | "quality" | "homolog" | "production";

export interface Gate {
  name: string | null;
  choice: string | null; // approve, verdict, failing-tests, deploy, validate
  reason: string;
  command: string | null;
  waiting: { target: string; what: string }[];
  openQuestions: string[];
  proposedVerdict: string | null;
}

export interface TestCount {
  total: number;
  passed: number;
  failed: number;
}

/** "unit 3/8 · integration 0/4": the tests of a card by level, in a fixed order. */
export const TEST_LEVELS = ["unit", "integration", "e2e", "contract", "manual", "other"] as const;
export function testLevels(levels: Record<string, TestCount>): { level: string; count: TestCount }[] {
  return TEST_LEVELS.filter((l) => levels[l]?.total).map((l) => ({ level: l, count: levels[l]! }));
}

/** Tokens the agents used on a card: what they read, what they wrote, and the cache. */
export interface Tokens {
  in: number;
  out: number;
  cacheRead: number;
  cacheWrite: number;
}
export const NO_TOKENS: Tokens = { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 };

export interface CardSummary {
  id: string;
  dir: string; // the card folder in the repository: specs/<card>
  title: string;
  owner?: string;
  ownerName?: string;
  initials?: string;
  type: CardType;
  size: Size;
  stage: string;
  phase: PhaseKey;
  phaseIndex: number;
  situation: Situation;
  gate: Gate | null;
  blocked: string | null;
  blockedDetail?: string | null; // what the last failed activity said
  cost: number;
  tokens: Tokens;
  runningBy: string | null;
  updatedAt: string | null;
  facts: CardFacts;
  live: LiveAction | null; // the agent's newest action, only while it works
}

export interface CardFacts {
  criteria: number;
  tests: { total: number; passed: number; failed: number; levels: Record<string, TestCount> };
  findingsOpen: number;
  questions: { total: number; open: number };
  task: { id: string; index: number; total: number } | null;
  tasksDone: number;
  tasksTotal: number;
  activities: number;
  models: string[];
  createdAt: string;
  createdBy: string;
  sprint: string; // the sprint the card belongs to (orch sprint)
  validation: { done: number; total: number; failed: number };
  homolog: string | null;
  production: string | null;
  flag: string | null;
  size: SizeDecision;
  refined: boolean; // the refinement (or diagnosis) agent has run at least once
}

/** Who set the size, when and why; `set: false` while nobody has (the flow uses medium meanwhile). */
export interface SizeDecision {
  set: boolean;
  by: "developer" | "agent" | "document" | null;
  who: string;
  at: string;
  reason: string;
  model?: string;
}

export interface LiveAction {
  event: "tool" | "text" | "start";
  tool?: string | null;
  detail?: string | null;
  text?: string | null;
  skill?: string | null;
  task?: string | null;
  started?: number | null;
}

export const NO_FACTS: CardFacts = {
  criteria: 0,
  tests: { total: 0, passed: 0, failed: 0, levels: {} },
  findingsOpen: 0,
  questions: { total: 0, open: 0 },
  task: null,
  tasksDone: 0,
  tasksTotal: 0,
  activities: 0,
  models: [],
  createdAt: "",
  createdBy: "",
  sprint: "",
  validation: { done: 0, total: 0, failed: 0 },
  homolog: null,
  production: null,
  flag: null,
  size: { set: false, by: null, who: "", at: "", reason: "" },
  refined: false,
};

export interface Document {
  name: string; // feature, analysis, PROMPT-2...
  file: string;
  status: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  skill: string | null;
  words: number;
  body: string;
}

export interface Question {
  id: string;
  target: string;
  document: string;
  status: string;
  question: string;
  options: string[];
  answer: string | null;
}

export interface PlanTask {
  id: string;
  title: string;
  status: string | null;
  dependsOn: string[];
  criteria: string[];
  tests: string[];
  prompt: string | null;
  evidence: boolean;
}

export interface TestCase {
  id: string;
  criteria: string[];
  level: string | null;
  scenario: string;
  automated: boolean;
  result: string | null;
}

export interface Finding {
  id: string;
  severity: string | null;
  status: string | null;
  task: string | null;
  kind: "code" | "config" | "env";
  text: string;
}

export interface Deployment {
  env: "homolog" | "production";
  version: string;
  at: string;
  by: string;
  flag: string;
  rollout: string;
  pipeline: string;
}

export interface ValidationItem {
  item: string; // CRITERION-n or REGRESSION
  text: string;
  state: "pending" | "ok" | "failed";
  evidence: string;
  note: string;
  by: string;
  at: string;
}

export interface Activity {
  ts: string | null;
  key: string | null;
  skill: string | null;
  step: string | null;
  ok: boolean | null;
  cost: number | null;
  model: string | null;
  error: string | null;
}

export interface TimelineEvent {
  ts: string | null;
  type: string | null;
  artifact: string | null;
  skill: string | null;
  actor: string | null;
  note: string | null;
}

export interface CardDetail extends CardSummary {
  adrs: Record<string, string>; // decisions of this card promoted to ADR: DECISION-3 -> ADR-2
  commit: { scope: string; message: string; files: string[] } | null; // what waits for the developer to commit
  phases: { key: PhaseKey; label: string; state: PhaseState }[];
  documents: Document[];
  prompts: Document[];
  criteria: { id: string; text: string }[];
  tasks: PlanTask[];
  tests: TestCase[];
  findings: Finding[];
  questions: Question[];
  rollout: { homolog: Deployment | null; production: Deployment | null; items: ValidationItem[]; missing: string[] };
  workflow: { status: string; message: string; runs: number; activities: Activity[] };
  timeline: TimelineEvent[];
  verdict: string | null;
  running: boolean;
}

// ------------------------------------------------------------------------------------------------- rules

const PHASE_DOCUMENTS: Partial<Record<PhaseKey, string[]>> = {
  specify: ["feature", "bug"],
  analysis: ["analysis"],
  "test-design": ["test-design"],
  tasks: ["tasks"],
  review: ["review", "test-report"],
  verdict: ["signoff"],
  production: ["release", "postmortem"],
};

export function phaseOfTarget(target: string): PhaseKey | null {
  if (/^PROMPT-\d+$/i.test(target)) return "prompts";
  if (target === "spec") return "specify";
  if (target === "plan") return "tasks";
  for (const [phase, docs] of Object.entries(PHASE_DOCUMENTS)) {
    if (docs?.includes(target)) return phase as PhaseKey;
  }
  return null;
}

/** A step opens once the journey reached it; a step still ahead (or skipped) has nothing to show yet. */
export function stepOpen(state: PhaseState): boolean {
  return state === "done" || state === "current";
}

/**
 * Whether a developer can open a step: the journey reached it, or its document already exists
 * (the agents write the analysis and both plans in one go, before the gate moves on).
 */
export function stepReachable(
  card: Pick<CardDetail, "phases"> & { documents?: Document[] },
  phase: { key: PhaseKey; state: PhaseState },
): boolean {
  if (stepOpen(phase.state)) return true;
  const names = PHASE_DOCUMENTS[phase.key] ?? [];
  return !!card.documents?.some((d) => names.includes(d.name));
}

/** The screen to show: the one asked for when the journey reached it, else the one of the card's phase. */
export function resolveScreen(
  card: Pick<CardDetail, "phase" | "phases">,
  asked: Screen | null,
  fallback: Screen,
): Screen {
  if (!asked) return fallback;
  return card.phases.some((p) => PHASE_SCREEN[p.key] === asked && stepOpen(p.state)) ? asked : fallback;
}

/**
 * The step in focus on a screen: the one asked for in the address, else the first current step there
 * (at the spec gate that is the technical analysis, read before the two plans), else the last step reached.
 */
export function focusedStep(
  card: Pick<CardDetail, "phases"> & { documents?: Document[] },
  screen: Screen,
  asked: PhaseKey | null,
): PhaseKey {
  const here = card.phases.filter((p) => PHASE_SCREEN[p.key] === screen);
  const open = here.filter((p) => stepReachable(card, p));
  const pick = (k: PhaseKey | null) => (k && open.some((p) => p.key === k) ? k : null);
  return (
    pick(asked) ??
    open.find((p) => p.state === "current")?.key ??
    open[open.length - 1]?.key ??
    here[0]?.key ??
    PHASE_KEYS.find((k) => PHASE_SCREEN[k] === screen)!
  );
}

export function screenOf(phase: PhaseKey): Screen {
  return PHASE_SCREEN[phase];
}

/** The documents a screen shows, in the order of the journey. */
export function documentsOf(card: CardDetail, screen: Screen): Document[] {
  const phases = PHASE_KEYS.filter((p) => PHASE_SCREEN[p] === screen);
  const names = phases.flatMap((p) => PHASE_DOCUMENTS[p] ?? []);
  return names.map((n) => card.documents.find((d) => d.name === n)).filter((d): d is Document => !!d);
}

export function openQuestions(card: CardDetail, targets?: string[]): Question[] {
  return card.questions.filter((q) => q.status === "open" && (!targets || targets.includes(q.target)));
}

/** What a developer decides now, on which screen. Null when nothing waits for a developer. */
export interface Decision {
  kind:
    | "approve"
    | "commit"
    | "verdict"
    | "failing-tests"
    | "deploy-homolog"
    | "validate"
    | "deploy-production"
    | "blocked";
  screen: Screen;
  targets: string[];
  reason: string;
  vars?: Record<string, string | number>; // for a reason that carries numbers or names
}

/**
 * Why a card stopped, from what a summary carries (the engine's reason and the last failed activity's words): the same
 * text as the card page — the Claude limit, the failures in a row, the developer who stopped it.
 */
export function blockTitle(
  raw: string,
  detail?: string | null,
): { reason: string; vars?: Record<string, string | number> } {
  const notice = blockNotice({
    blocked: raw || null,
    workflow: {
      message: "",
      activities: detail ? [{ ok: false, error: detail }] : [],
    } as unknown as CardDetail["workflow"],
  });
  return notice && notice.kind !== "other" ? { reason: notice.title.id, vars: notice.title.vars } : blockedReason(raw);
}

/** The engine's block reasons, in the developer's words. */
export function blockedReason(raw: string): { reason: string; vars?: Record<string, string | number> } {
  const failed = /^(\S+) failed (\d+) times/i.exec(raw);
  if (failed)
    return {
      reason: "ui.failed.times.in.a.row.see",
      vars: { activity: failed[1]!, n: Number(failed[2]) },
    };
  const budget = /budget of ([\d.]+) USD reached/i.exec(raw);
  if (budget) return { reason: "ui.the.card.s.budget.ran.out", vars: { budget: budget[1]! } };
  if (/cancelled|stopped by/i.test(raw)) return { reason: "ui.stopped.by.the.developer" };
  return { reason: raw };
}

/** What the gate asks, in the developer's language (the engine's own reason stays as the detail). */
export const GATE_TEXT: Record<string, I18nKey> = {
  feature: "ui.check.the.refined.card.criteria.size",
  bug: "ui.check.the.bug.diagnosis.and.the",
  spec: "ui.read.the.technical.analysis.test.plan",
  commit: "ui.read.what.the.agent.changed.and",
  prompts: "ui.approve.prompts",
  review: "ui.check.the.review.open.findings.and",
  "test-report": "ui.check.the.test.report",
  signoff: "ui.pick.the.verdict.the.engine.already",
  homolog: "ui.deploy.to.staging.and.record.the",
  validation: "ui.validate.each.criterion.in.staging.with",
  deploy: "ui.staging.validated.deploy.to.production",
  release: "ui.confirm.the.deploy.and.the.observation",
  postmortem: "ui.approve.the.hotfix.postmortem",
};

export function pendingDecision(card: CardSummary): Decision | null {
  if (card.situation === "blocked") {
    // the same words as the card page: the Claude limit, the failures in a row, a developer who stopped it
    return {
      kind: "blocked",
      screen: screenOf(card.phase),
      targets: [],
      ...blockTitle(card.blocked ?? card.gate?.reason ?? "", card.blockedDetail),
    };
  }
  const gate = card.gate;
  if (card.situation !== "you" || !gate) return null;
  const decision = decide(card, gate);
  const text = gate.name ? GATE_TEXT[gate.name] : undefined;
  return text && decision.kind !== "blocked" ? { ...decision, reason: text } : decision;
}

function decide(card: CardSummary, gate: Gate): Decision {
  const targets = gate.waiting.map((w) => w.target);
  switch (gate.choice) {
    case "commit":
      return { kind: "commit", screen: "implement", targets: [], reason: gate.reason };
    case "verdict":
      return { kind: "verdict", screen: "quality", targets: ["signoff"], reason: gate.reason };
    case "failing-tests":
      return { kind: "failing-tests", screen: "quality", targets, reason: gate.reason };
    case "deploy":
      return gate.name === "homolog"
        ? { kind: "deploy-homolog", screen: "homolog", targets: [], reason: gate.reason }
        : { kind: "deploy-production", screen: "production", targets: [], reason: gate.reason };
    case "validate":
      return { kind: "validate", screen: "homolog", targets: [], reason: gate.reason };
    default: {
      const phase = targets.map(phaseOfTarget).find((p): p is PhaseKey => !!p) ?? card.phase;
      return { kind: "approve", screen: screenOf(phase), targets, reason: gate.reason };
    }
  }
}

export function decisionLabel(decision: Decision): I18nKey {
  switch (decision.kind) {
    case "approve":
      return decision.targets.some((x) => x.startsWith("PROMPT-")) ? "ui.approve.prompts" : "ui.review.and.approve";
    case "commit":
      return "ui.review.and.commit";
    case "verdict":
      return "ui.choose.the.verdict";
    case "failing-tests":
      return "ui.decide.failing.cases";
    case "deploy-homolog":
      return "ui.deploy.to.staging";
    case "validate":
      return "ui.validate.in.staging";
    case "deploy-production":
      return "ui.deploy.to.production";
    case "blocked":
      return "ui.see.the.block";
  }
}

export type BoardColumn = "you" | "agent" | "waiting" | "homolog" | "done";

export function boardColumn(card: CardSummary): BoardColumn {
  if (card.situation === "done") return "done";
  if (card.phase === "homolog") return "homolog"; // waiting to go to production is a decision of a developer: "you"
  if (card.situation === "you" || card.situation === "blocked") return "you";
  if (card.situation === "agent") return "agent";
  return "waiting";
}

export function validationProgress(items: ValidationItem[]): { done: number; total: number; failed: number } {
  return {
    done: items.filter((i) => i.state === "ok").length,
    total: items.length,
    failed: items.filter((i) => i.state === "failed").length,
  };
}

export const VERDICT_LABEL: Record<string, I18nKey> = {
  approved: "ui.approved",
  approved_with_reservations: "ui.approved.with.caveats",
  rejected: "ui.rejected",
};

export function verdictLabel(value: string | null): I18nKey {
  return value ? ((VERDICT_LABEL[value] ?? value) as I18nKey) : "ui.not.yet";
}

/** Markdown of an artifact without the template's guidance comments. */
export function readableBody(body: string): string {
  return body
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The level-2 sections of a document with what is written under each (empty sections keep an empty text). */
export function documentSections(body: string): { title: string; text: string }[] {
  const out: { title: string; text: string }[] = [];
  for (const line of readableBody(body).split("\n")) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) out.push({ title: heading[1]!, text: "" });
    else if (out.length) out[out.length - 1]!.text += `${line}\n`;
  }
  return out.map((s) => ({ title: s.title, text: s.text.trim() }));
}

// ------------------------------------------------------------------------------------------- board tile

export type Tone = "you" | "agent" | "ready" | "bad" | "homolog" | "ok";

/** A message id with its variables, translated by the UI. */
export interface Text {
  id: I18nKey | (string & {});
  vars?: Record<string, string | number>;
}

export interface TileView {
  tone: Tone;
  status: Text; // what happens or has to happen now
  context: Text; // where in the journey, short
  attention: boolean; // asks for a look: waiting for you, working, blocked
}

const LIVE_VERB: Record<string, import("../ui/i18n/index.ts").I18nKey> = {
  Read: "ui.reading.2",
  Edit: "ui.editing",
  MultiEdit: "ui.editing",
  Write: "ui.writing",
  Bash: "ui.running",
  Grep: "ui.searching",
  Glob: "ui.searching",
  WebFetch: "ui.fetching",
  WebSearch: "ui.searching.the.web",
};

const baseName = (path: string) => (path.includes(" ") ? path : (path.split("/").pop() ?? path));

/** What a board tile says: one tone, one line of status, one short context. Pure, so the board stays consistent. */
export function tileView(card: CardSummary): TileView {
  const f = card.facts;
  const phase: Text = { id: PHASE_LABEL[card.phase] };
  const taskContext: Text | null =
    f.task && (card.phase === "implement" || card.phase === "prompts")
      ? { id: "ui.of.2", vars: { task: f.task.id, total: f.task.total } }
      : null;
  if (card.situation === "done") {
    return {
      tone: "ok",
      attention: false,
      status: { id: f.flag ? "ui.in.production.flag.on" : "ui.in.production" },
      context: f.production ? { id: f.production } : phase,
    };
  }
  if (card.situation === "agent") {
    const a = card.live;
    const status: Text =
      a?.event === "tool" && a.detail
        ? {
            id: LIVE_VERB[a.tool ?? ""] ?? "ui.using",
            vars: { x: LIVE_VERB[a.tool ?? ""] ? baseName(a.detail) : String(a.tool ?? "") },
          }
        : a?.event === "text" && a.text
          ? { id: a.text }
          : {
              id: "ui.working.on",
              vars: { skill: a?.skill ?? t(PHASE_LABEL[card.phase]) },
            };
    return { tone: "agent", attention: true, status, context: taskContext ?? phase };
  }
  if (card.situation === "blocked") {
    return {
      tone: "bad",
      attention: true,
      context: taskContext ?? phase,
      status: f.tests.failed
        ? { id: "ui.test.failing.tests.failing", vars: { n: f.tests.failed } }
        : { id: "ui.blocked.3" },
    };
  }
  const homolog = card.phase === "homolog" || card.phase === "production";
  if (card.situation === "you") {
    const d = pendingDecision(card);
    let status: Text = { id: d ? decisionLabel(d) : "ui.review.and.approve" };
    if (f.questions.open && card.gate?.choice === "approve")
      status = { id: "ui.answer.question.answer.questions", vars: { n: f.questions.open } };
    else if (d?.kind === "validate")
      status = {
        id: "ui.validate.of.criteria",
        vars: { done: f.validation.done, total: f.validation.total },
      };
    return {
      tone: homolog ? "homolog" : "you",
      attention: true,
      status,
      context: homolog && f.homolog ? { id: f.homolog } : (taskContext ?? phase),
    };
  }
  return {
    tone: homolog ? "homolog" : "ready",
    attention: false,
    status: { id: "ui.continue.with.agents" },
    context: homolog && f.homolog ? { id: f.homolog } : (taskContext ?? phase),
  };
}

// ------------------------------------------------------------------------------------------- why it stopped

export interface BlockNotice {
  kind: "limit" | "failures" | "other";
  title: Text;
  detail: string; // the raw reason, for who wants it
  resetsAt: string | null; // when a usage limit ends, as the agent wrote it ("12:40pm")
}

const LIMIT = /(hit your [\w-]+ limit|usage limit|rate limit|limit reached|quota)/i;
const RESETS = /resets?\s+(?:at\s+)?([0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?)/i;

/**
 * Why a blocked card stopped, in words a developer acts on: a usage limit (wait, then try again), repeated failures
 * (look at what happened, then try again) or another reason. Reads the reason and the last failed activity.
 */
export function blockNotice(card: Pick<CardDetail, "blocked" | "workflow">, liveText = ""): BlockNotice | null {
  const failed = [...card.workflow.activities].reverse().find((a) => a.ok === false && a.error);
  const reason = card.blocked ?? card.workflow.message ?? "";
  const evidence = [liveText, failed?.error ?? "", reason].join("\n");
  if (!reason && !failed) return null;
  if (LIMIT.test(evidence)) {
    const reset = RESETS.exec(evidence)?.[1]?.trim() ?? null;
    return {
      kind: "limit",
      resetsAt: reset,
      detail: reason,
      title: reset
        ? { id: "ui.claude.usage.limit.reached.it.resets", vars: { time: reset } }
        : { id: "ui.claude.usage.limit.reached" },
    };
  }
  if (/failed \d+ times/i.test(reason)) {
    const times = /failed (\d+) times/i.exec(reason)?.[1] ?? "3";
    return {
      kind: "failures",
      resetsAt: null,
      detail: failed?.error ?? reason,
      title: { id: "ui.the.agent.failed.times.in.a", vars: { n: Number(times) } },
    };
  }
  return { kind: "other", resetsAt: null, detail: reason, title: { id: "ui.the.agents.stopped" } };
}

/** "Idempotente (Ana Souza, 2026-11-30)" → the answer, who and when. */
export function splitAnswer(answer: string): { text: string; by: string; day: string } {
  const m = /^(.*?)\s*\(([^(),]+),\s*(\d{4}-\d{2}-\d{2})\)\s*$/s.exec(answer.trim());
  return m ? { text: m[1]!, by: m[2]!.trim(), day: m[3]! } : { text: answer.trim(), by: "", day: "" };
}

/** A criterion written as given / when / then, split for display; null when it is free text. */
export interface Scenario {
  given: string;
  when: string;
  then: string;
}

export function scenarioOf(text: string): Scenario | null {
  const m =
    /^\s*(?:dad[oa]s?|given)\s+(.+?),?\s+(?:quando|when|cuando)\s+(.+?),?\s+(?:ent[ãa]o|then|entonces)\s+(.+?)\.?\s*$/is.exec(
      text,
    );
  if (!m) return null;
  const cap = (x: string) => x.trim().replace(/^./, (c) => c.toUpperCase());
  return { given: cap(m[1]!), when: cap(m[2]!), then: cap(m[3]!) };
}

/** What a criterion promises, in one line: its "then" when it has one. */
export function criterionGist(text: string): string {
  return scenarioOf(text)?.then ?? text;
}

/** A traced line of a document ("- **DECISION-1** (CRITERION-1) text. Motivo: why. [ADR]"), split for display. */
export interface TraceItem {
  id: string;
  kind: string;
  refs: string[];
  tags: string[];
  text: string;
  why: string;
}

// "- **DECISION-1** ..." or "- RULE-1 ...": any id of capital letters, a dash and a number opens the item.
const TRACE_HEAD = /^[-*]\s+(?:\*\*([A-Z][A-Z0-9]*-\d+)\*\*|([A-Z][A-Z0-9]*-\d+)\b)\s*[:.\u2013\u2014-]?\s*(.*)$/;

/** The items of a section written as traced bullets; null when the section is anything else. */
export function traceItems(section: string): TraceItem[] | null {
  const items: { id: string; rest: string }[] = [];
  for (const raw of section.split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) continue;
    const head = TRACE_HEAD.exec(line.trim());
    if (head && !/^\s{2,}/.test(raw)) items.push({ id: (head[1] ?? head[2])!, rest: head[3]! });
    else if (items.length && /^\s/.test(raw)) items[items.length - 1]!.rest += ` ${line.trim()}`;
    else return null; // prose or a bullet without an id: keep the markdown as written
  }
  if (!items.length) return null;
  return items.map(({ id, rest }) => {
    let body = rest.trim();
    const tags: string[] = [];
    let refs: string[] = [];
    for (;;) {
      // leading [tag] and (REF-1, REF-2) groups, in any order
      const tag = /^\[([^\]]+)\]\s*/.exec(body);
      const ref = /^\(((?:[A-Z]+-\d+)(?:\s*,\s*[A-Z]+-\d+)*)\)\s*/.exec(body);
      if (tag) {
        tags.push(tag[1]!);
        body = body.slice(tag[0].length);
      } else if (ref) {
        refs = refs.concat(ref[1]!.split(/\s*,\s*/));
        body = body.slice(ref[0].length);
      } else break;
    }
    for (let tail = /\s*\[([^\]]+)\]\s*$/.exec(body); tail; tail = /\s*\[([^\]]+)\]\s*$/.exec(body)) {
      tags.push(tail[1]!);
      body = body.slice(0, tail.index);
    }
    const reason = /\s*\b(?:Motivo|Reason|Raz[oó]n|Por qu[eê])\s*:\s*/i.exec(body);
    const text = reason ? body.slice(0, reason.index).trim() : body.trim();
    const why = reason
      ? body
          .slice(reason.index + reason[0].length)
          .trim()
          .replace(/^\p{Ll}/u, (c) => c.toUpperCase())
      : "";
    return { id, kind: id.replace(/-\d+$/, ""), refs, tags, text, why };
  });
}

/** The card folder in the repository, as the server reports it (specs/<card>). */
export function cardDir(card: { id: string; dir?: string }): string {
  return card.dir || `specs/${card.id}`;
}

/** A section made only of bullets (no ids), one string per bullet; null when it has prose or anything else. */
export function bulletItems(section: string): string[] | null {
  const items: string[] = [];
  for (const raw of section.split("\n")) {
    if (!raw.trim()) continue;
    const head = /^[-*]\s+(.*)$/.exec(raw);
    if (head) items.push(head[1]!.trim());
    else if (items.length && /^\s{2,}/.test(raw)) items[items.length - 1] += ` ${raw.trim()}`;
    else return null;
  }
  return items.length ? items : null;
}
