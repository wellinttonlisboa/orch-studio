// Which LLM runs each step (orch models): the team's choice (in git), the developer's own (this machine), one run's.

export type ModelName = "haiku" | "sonnet" | "opus" | "fable";
export type Scope = "mine" | "team";
export type Mode = "auto" | "fixed" | "custom";

export interface CatalogModel {
  name: ModelName;
  label: string;
  cost: number;        // 1 (cheapest) to 4
  for: string;
}

export interface StepStat {
  runs: number;
  cost: number;        // average USD of a run
  first: number;       // approved the first time
  decided: number;
}

export interface StepModel {
  skill: string;
  part: "Refine" | "Plan" | "Build" | "Ship" | "Learn";
  auto: string;        // what the rules give
  team: string;        // the team's own choice for this step ("" = none)
  teamEffective: string;
  mine: string;        // the developer's own choice ("" = none)
  effective: string;   // what runs
  rule: string;        // who decided: mine:..., team:..., skill:..., phase:...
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
export const PART_COLOR: Record<StepModel["part"], string> = { Refine: "var(--ok)", Plan: "var(--you)", Build: "var(--agent)", Ship: "var(--adr)", Learn: "#22d3ee" };

/** What each step does (the skill of the kit it runs), to choose its model knowing the work. */
export const STEP_INFO: Record<string, string> = {
  specify: "Transforma o card do backlog no spec.md: critérios Dado/Quando/Então e requisitos não funcionais.",
  triage: "Diagnostica bug ou incidente: reprodução, impacto, severidade e causa raiz; também o postmortem.",
  checklist: "Confere o spec contra os checklists de domínio (segurança, dados pessoais) e vira lacunas em dúvidas.",
  plan: "Análise técnica lendo o código real: decisões ligadas aos critérios, impactos e riscos.",
  "test-design": "Plano de testes: um TEST por critério, com nível, cenário e ambiente.",
  tasks: "Plano de ação: tasks do tamanho de um commit, com dependências, flag e rollback.",
  prompt: "Um prompt autocontido por task: contexto mínimo, testes a passar e critério de pronto.",
  analyze: "Lê todos os prompts juntos, responde o que o código já responde e leva só decisões ao desenvolvedor.",
  implement: "Escreve testes e código de uma task e roda a verificação; também corrige achados e defeitos.",
  converge: "Depois da última task, confere cada critério contra o código e acrescenta o que falta.",
  review: "Code review do diff completo em sessão nova: desenho, segurança, testes e convenções.",
  "test-report": "Roda as suítes, registra os casos manuais e abre os defeitos.",
  signoff: "Parecer de finalização: matriz de rastreabilidade, cobertura e veredito.",
  release: "Registra o caminho até produção: homologação, validação, deploy e rollback.",
  knowledge: "Lê o código e os cards entregues e propõe ADRs, regras e memórias do projeto.",
  retro: "Lê os números do fluxo e propõe mudanças nas skills e templates.",
};

/** Why the suggestion fits, by model. */
export const WHY: Record<string, string> = {
  haiku: "trabalho mecânico: rápido e barato basta",
  sonnet: "escrever código e texto do dia a dia",
  opus: "raciocínio difícil: errar aqui custa caro",
  fable: "o mais capaz, para o que nada mais resolve",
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

export function isAvailable(settings: ModelSettings, name: string): boolean | null {
  const found = settings.available.models?.[name];
  return found ? found.ok : null;
}

/** "78%" of first-time approvals, or "" without decisions yet. */
export function firstTime(stat: StepStat | undefined): string {
  return stat && stat.decided ? Math.round(stat.first / stat.decided * 100) + "%" : "";
}

/** A model id as people say it: "claude-opus-4-1-20250805" → "Opus 4.1"; an alias ("opus") → "Opus". Unknown ids stay. */
export function modelLabel(id: string): string {
  const m = /(haiku|sonnet|opus|fable|mythos)(?:[-_ ]?(\d+)(?:[-.](\d{1,2}))?)?/i.exec(id);
  if (!m) return id;
  const name = m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1).toLowerCase();
  return m[2] ? `${name} ${m[2]}${m[3] ? `.${m[3]}` : ""}` : name;
}
