import type { SprintCard, SprintNumbers, SprintReport } from "./sprint.ts";

export type SprintTone = "you" | "agent" | "neutral" | "ok" | "bad";
import { PARTS } from "./sprint.ts";
import { blockTitle } from "./card.ts";
import type { PhaseKey } from "./card.ts";
import { PHASE_LABEL } from "./card.ts";
import type { I18nKey } from "../ui/i18n/index.ts";
import { locale, t } from "../ui/i18n/index.ts";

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
    if (s.agents) return { tone: "agent", label: t("ui.in.progress.2"), pulse: true };
    if (s.waiting) return { tone: "you", label: t("ui.in.progress.2") };
    return { tone: "agent", label: t("ui.in.progress.2") };
  }
  if (s.state === "planned") {
    const d = daysFromToday(s.start, today);
    if (d === 0) return { tone: "neutral", label: t("ui.domain.sprint.startsToday") };
    if (d === 1) return { tone: "neutral", label: t("ui.domain.sprint.startsTomorrow") };
    return { tone: "neutral", label: t("ui.domain.sprint.startsInDays", { d }) };
  }
  if (s.state === "closed" || s.state === "ended") return { tone: "ok", label: t("ui.ended.2") };
  return { tone: "ok", label: t("ui.ended.2") };
}

function gateLine(gate: string): string {
  return gate.startsWith("ui.") ? t(gate as I18nKey) : gate;
}

export function cardSituationLine(c: SprintCard): { tone: SprintTone; label: string; pulse?: boolean } {
  switch (c.situation) {
    case "done":
      return { tone: "ok", label: t("ui.shipped.3") };
    case "agent":
      return { tone: "agent", label: t("ui.agents.working"), pulse: true };
    case "blocked": {
      const detail = c.blocked ? blockTitle(c.blocked, c.blockedDetail) : null;
      return { tone: "bad", label: detail ? t(detail.reason, detail.vars) : t("ui.stopped") };
    }
    case "you": {
      const bits = [
        c.gate ? gateLine(c.gate) : t("ui.need.you"),
        c.openQuestions ? t("ui.question.questions", { n: c.openQuestions }) : "",
        c.choice ? gateLine(c.choice) : "",
      ].filter(Boolean);
      return { tone: "you", label: bits.join(" · ") };
    }
    default:
      return { tone: "neutral", label: t("ui.ready.for.the.agents") };
  }
}

export function phaseLabel(phase: string): I18nKey {
  return (PHASE_LABEL[phase as PhaseKey] ?? phase) as I18nKey;
}

export function sprintDateRangeShort(s: Pick<SprintNumbers, "start" | "end">): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    return d.toLocaleDateString(locale(), { day: "numeric", month: "short" }).replace(".", "");
  };
  return `${fmt(s.start)} – ${fmt(s.end)}`;
}

export function sprintDayLabel(s: SprintNumbers): string {
  if (s.state === "current") return t("ui.day.of.working.days", { d: s.day, n: s.workingDays });
  return t("ui.working.days.2", { n: s.workingDays });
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
    { tone: "you", label: t("ui.needs.you"), count: waiting },
    { tone: "agent", label: t("ui.agents.working"), count: agents },
    { tone: "neutral", label: t("ui.ready.for.agents"), count: ready },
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
  return ids.length ? new Intl.ListFormat(locale(), { style: "long", type: "conjunction" }).format(ids) : null;
}

export { PARTS };
