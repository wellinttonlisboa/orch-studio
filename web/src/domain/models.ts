// Which LLM runs each step (orch models): the team's choice (in git), the developer's own (this machine), one run's.
import type { I18nKey } from "../ui/i18n/index.ts";

export type ModelName = "haiku" | "sonnet" | "opus" | "fable";
export type Scope = "mine" | "team";
export type Mode = "auto" | "fixed" | "custom";

export interface CatalogModel {
  name: ModelName;
  label: string;
  cost: number; // 1 (cheapest) to 4
  for: string;
}

export interface StepStat {
  runs: number;
  cost: number; // average USD of a run
  first: number; // approved the first time
  decided: number;
}

export interface StepModel {
  skill: string;
  part: "Refine" | "Plan" | "Build" | "Ship" | "Learn";
  auto: string; // what the rules give
  team: string; // the team's own choice for this step ("" = none)
  teamEffective: string;
  mine: string; // the developer's own choice ("" = none)
  effective: string; // what runs
  rule: string; // who decided: mine:..., team:..., skill:..., phase:...
  stats: Record<string, StepStat>;
}

export interface ModelSettings {
  team: { mode: Mode; fixed: string };
  mine: { mode: Mode; fixed: string; changes: number };
  steps: StepModel[];
  catalog: CatalogModel[];
  available: { checked_at?: string; models?: Record<string, { ok: boolean; error: string }> };
}

export const PARTS: StepModel["part"][] = ["Refine", "Plan", "Build", "Ship", "Learn"];
export const PART_COLOR: Record<StepModel["part"], string> = {
  Refine: "var(--ok)",
  Plan: "var(--you)",
  Build: "var(--agent)",
  Ship: "var(--adr)",
  Learn: "#22d3ee",
};

/** What each step does (the skill it runs), to choose its model knowing the work. */
export const STEP_INFO: Record<string, I18nKey> = {
  specify: "ui.turns.the.backlog.card.into.spec",
  triage: "ui.diagnoses.a.bug.or.incident.reproduction",
  checklist: "ui.checks.the.spec.against.the.domain",
  plan: "ui.technical.analysis.reading.the.real.code",
  "test-design": "ui.test.plan.one.test.per.criterion",
  tasks: "ui.action.plan.commit.sized.tasks.with",
  prompt: "ui.one.self.contained.prompt.per.task",
  analyze: "ui.reads.all.prompts.together.answers.what",
  implement: "ui.writes.the.tests.and.code.of",
  converge: "ui.after.the.last.task.checks.each",
  review: "ui.code.review.of.the.whole.diff",
  "test-report": "ui.runs.the.suites.records.the.manual",
  signoff: "ui.sign.off.traceability.matrix.coverage.and",
  release: "ui.records.the.path.to.production.staging",
  knowledge: "ui.the.knowledge.skill.reads.the.code",
  retro: "ui.reads.the.flow.s.numbers.and",
};

/** Why the suggestion fits, by model. */
export const WHY: Record<string, I18nKey> = {
  haiku: "ui.mechanical.work.fast.and.cheap.is",
  sonnet: "ui.everyday.code.and.text",
  opus: "ui.hard.reasoning.a.mistake.here.is",
  fable: "ui.the.most.capable.for.what.nothing",
};

export function label(name: string, catalog: CatalogModel[]): string {
  return catalog.find((m) => m.name === name)?.label ?? (name ? name.charAt(0).toUpperCase() + name.slice(1) : "—");
}

/** The mode and fixed model of the layer being edited. */
export function layer(settings: ModelSettings, scope: Scope) {
  return scope === "mine" ? settings.mine : settings.team;
}

/** The step's own choice in the layer being edited ("" = it follows the layer below). */
export function own(step: StepModel, scope: Scope): string {
  return scope === "mine" ? step.mine : step.team;
}

/** Model name shown for cost and first-time stats on the Models step row for the layer being edited. */
export function stepRowModel(settings: ModelSettings, scope: Scope, step: StepModel): string {
  const { mode, fixed } = layer(settings, scope);
  if (mode === "fixed" && fixed) return fixed;
  if (mode === "custom") return own(step, scope) || step.auto;
  return step.auto;
}

/** Value bound to the step model <select> in Settings for the layer being edited. */
export function stepSelectValue(settings: ModelSettings, scope: Scope, step: StepModel): string {
  const { mode, fixed } = layer(settings, scope);
  if (mode === "fixed" && fixed) return fixed;
  if (mode === "custom") return own(step, scope) || "auto";
  return "auto";
}

export function isAvailable(settings: ModelSettings, name: string): boolean | null {
  const found = settings.available.models?.[name];
  return found ? found.ok : null;
}

/** "78%" of first-time approvals, or "" without decisions yet. */
export function firstTime(stat: StepStat | undefined): string {
  return stat?.decided ? `${Math.round((stat.first / stat.decided) * 100)}%` : "";
}

/** A model id as people say it: "claude-opus-4-1-20250805" → "Opus 4.1"; an alias ("opus") → "Opus". Unknown ids stay. */
export function modelLabel(id: string): string {
  const m = /(haiku|sonnet|opus|fable|mythos)(?:[-_ ]?(\d+)(?:[-.](\d{1,2}))?)?/i.exec(id);
  if (!m) return id;
  const name = m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1).toLowerCase();
  return m[2] ? `${name} ${m[2]}${m[3] ? `.${m[3]}` : ""}` : name;
}
