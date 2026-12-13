import type { SprintCard, SprintNumbers, SprintReport } from "./sprint.ts";

export type SprintTone = "you" | "agent" | "neutral" | "ok" | "bad";
import { PARTS } from "./sprint.ts";
import { blockTitle } from "./card.ts";
import type { PhaseKey } from "./card.ts";
import { PHASE_LABEL } from "./card.ts";

export type SprintFilter = "all" | "open" | "closed";

export function filterSprints(report: SprintReport, filter: SprintFilter): SprintNumbers[] {
  return report.sprints.filter((s) => {
    if (filter === "all") return true;
    if (filter === "open") return s.state === "current" || s.state === "planned";
    return s.state === "ended" || s.state === "closed";
  });
}

export function filterCounts(report: SprintReport): Record<SprintFilter, number> {
  const all = report.sprints.length;
  const open = report.sprints.filter((s) => s.state === "current" || s.state === "planned").length;
  const closed = report.sprints.filter((s) => s.state === "ended" || s.state === "closed").length;
  return { all, open, closed };
}

export function sprintById(report: SprintReport, id: string): SprintNumbers | undefined {
  return report.sprints.find((s) => s.id === id) ?? report.sprint;
}

export function currentSprint(report: SprintReport): SprintNumbers | undefined {
  if (!report.current) return undefined;
  return report.sprints.find((s) => s.id === report.current);
}

const DAY = 86400000;

export function daysFromToday(target: string, today: string): number {
  const a = new Date(`${today}T12:00:00`).getTime();
  const b = new Date(`${target}T12:00:00`).getTime();
  return Math.max(0, Math.round((b - a) / DAY));
}

export function sprintStatusChip(
  s: SprintNumbers,
  today: string,
): { tone: SprintTone; label: string; pulse?: boolean } {
  if (s.state === "current") {
    if (s.agents) return { tone: "agent", label: "em andamento", pulse: true };
    if (s.waiting) return { tone: "you", label: "em andamento" };
    return { tone: "neutral", label: "em andamento" };
  }
  if (s.state === "planned") {
    const d = daysFromToday(s.start, today);
    if (d === 0) return { tone: "neutral", label: "começa hoje" };
    if (d === 1) return { tone: "neutral", label: "começa amanhã" };
    return { tone: "neutral", label: `começa em ${d} dias` };
  }
  if (s.state === "closed") return { tone: "neutral", label: "encerrada" };
  return { tone: "neutral", label: "encerrada" };
}

export function cardSituationLine(c: SprintCard): { tone: SprintTone; label: string; pulse?: boolean } {
  switch (c.situation) {
    case "done":
      return { tone: "ok", label: "entregue" };
    case "agent":
      return { tone: "agent", label: "agentes trabalhando", pulse: true };
    case "blocked": {
      const detail = c.blocked ? blockTitle(c.blocked, c.blockedDetail) : null;
      return { tone: "bad", label: detail ? detail.reason : "parado" };
    }
    case "you": {
      const bits = [
        c.gate || "precisa de você",
        c.openQuestions ? `${c.openQuestions} dúvida(s)` : "",
        c.choice || "",
      ].filter(Boolean);
      return { tone: "you", label: bits.join(" · ") };
    }
    default:
      return { tone: "neutral", label: "pronto para os agentes" };
  }
}

export function phaseLabel(phase: string): string {
  return PHASE_LABEL[phase as PhaseKey] ?? phase;
}

export function sprintDateRangeShort(s: Pick<SprintNumbers, "start" | "end">): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");
  };
  return `${fmt(s.start)} – ${fmt(s.end)}`;
}

export function sprintDayLabel(s: SprintNumbers): string {
  if (s.state === "current") return `dia ${s.day} de ${s.workingDays} úteis`;
  return `${s.workingDays} dias úteis`;
}

export function partDistribution(s: SprintNumbers): { tone: SprintTone; label: string; count: number }[] {
  let waiting = s.waiting;
  let agents = s.agents;
  let ready = Math.max(0, s.cards - s.waiting - s.agents - s.shipped);
  if (s.items?.length) {
    waiting = s.items.filter((c) => c.situation === "you" || c.situation === "blocked").length;
    agents = s.items.filter((c) => c.situation === "agent").length;
    ready = s.items.filter((c) => c.situation === "ready").length;
  }
  const rows: { tone: SprintTone; label: string; count: number }[] = [
    { tone: "you", label: "Esperam você", count: waiting },
    { tone: "agent", label: "Agentes trabalhando", count: agents },
    { tone: "neutral", label: "Prontos para os agentes", count: ready },
  ];
  return rows.filter((r) => r.count > 0);
}

export const PART_BAR_COLORS: Record<string, string> = {
  you: "var(--color-you)",
  agent: "var(--color-agent-ink)",
  ready: "var(--color-faint)",
  done: "var(--color-muted)",
};

export function partBarSegments(s: SprintNumbers): { flex: number; color: string }[] {
  const segs: { flex: number; color: string }[] = [];
  if (s.waiting) segs.push({ flex: s.waiting, color: PART_BAR_COLORS.you! });
  if (s.agents) segs.push({ flex: s.agents, color: PART_BAR_COLORS.agent! });
  const ready = Math.max(0, s.cards - s.waiting - s.agents - s.shipped);
  if (ready) segs.push({ flex: ready, color: PART_BAR_COLORS.ready! });
  if (s.shipped) segs.push({ flex: s.shipped, color: PART_BAR_COLORS.done! });
  return segs;
}

export function waitingCardHint(s: SprintNumbers): string | null {
  if (!s.waiting) return null;
  const ids =
    s.items
      ?.filter((c) => c.situation === "you" || c.situation === "blocked")
      .map((c) => c.id)
      .slice(0, 3) ?? [];
  return ids.length ? ids.join(" e ") : null;
}

export { PARTS };
