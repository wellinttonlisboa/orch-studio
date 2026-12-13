// Sprints the cards belong to (orch sprint): named date ranges, both ends included.

export type SprintState = "current" | "ended" | "closed" | "planned";

export interface Sprint {
  id: string;
  name: string;
  start: string; // YYYY-MM-DD
  end: string;
  workingDays: number;
  day: number; // working day of the sprint today (0 before it starts)
  state: SprintState;
  cards: string[];
  goal: string;
  off: string[]; // days off inside it (holidays)
}

export type Part = "define" | "plan" | "build" | "deliver";

/** A card as the Sprints screen shows it. */
export interface SprintProjectCount {
  id: string;
  name: string;
  cards: number;
}

export interface SprintCard {
  id: string;
  title: string;
  type: "feature" | "bug" | "hotfix";
  situation: "you" | "agent" | "ready" | "blocked" | "done";
  part: Part;
  phase: string;
  projectId: string;
  projectName: string;
  gate: string;
  choice: string;
  openQuestions: number;
  blocked: string;
  blockedDetail: string;
  owner: string;
  ownerName: string;
  initials: string;
  createdAt: string;
  doneAt: string;
  from: string;
  cost: number;
  tokens: number;
  first: number;
  decided: number;
}

/** A sprint with its numbers (orch's sprint report). */
export interface SprintNumbers {
  id: string;
  name: string;
  start: string;
  end: string;
  goal: string;
  off: string[];
  closed_at: string;
  workingDays: number;
  day: number;
  state: SprintState;
  cardIds: string[];
  cards: number;
  shipped: number;
  waiting: number;
  agents: number;
  carried: number;
  firstTime: number;
  decided: number;
  cycleDays: number | null;
  cost: number;
  tokens: number;
  parts: Record<Part, number>;
  burndown?: { day: string; ideal: number; open: number | null }[];
  developers?: {
    user: string;
    name: string;
    initials: string;
    cards: number;
    shipped: number;
    cost: number;
    decisions: number;
  }[];
  items?: SprintCard[];
  projects?: SprintProjectCount[];
}

export interface SprintReport {
  today: string;
  current: string | null;
  next: { id: string; start: string; days: number };
  sprints: SprintNumbers[];
  sprint?: SprintNumbers;
}

export const PARTS: Part[] = ["define", "plan", "build", "deliver"];
export const PART_COLOR: Record<Part | "done", string> = {
  define: "var(--ok)",
  plan: "var(--you)",
  build: "var(--agent)",
  deliver: "var(--adr)",
  done: "#52525b",
};

export function firstTimeRate(s: Pick<SprintNumbers, "firstTime" | "decided">): string {
  return s.decided ? `${Math.round((100 * s.firstTime) / s.decided)}%` : "—";
}

/** A sprint can be removed only with no card in it. */
export function removable(s: Pick<SprintNumbers, "cards">): boolean {
  return s.cards === 0;
}

/** Dates are kept as days; a sprint is edited until it ends. */
export function editable(s: Pick<SprintNumbers, "state">): boolean {
  return s.state === "current" || s.state === "planned";
}

const WEEK = 86400000;
/** The working days from start for the count, skipping weekends and the days off (mirrors the engine). */
export function endAfter(start: string, days: number, off: string[] = []): string {
  if (!start || days < 1) return "";
  const d = new Date(`${start}T12:00:00`);
  let seen = 0;
  for (let i = 0; i < 400; i += 1) {
    const iso = d.toISOString().slice(0, 10);
    if (d.getDay() !== 0 && d.getDay() !== 6 && !off.includes(iso)) {
      seen += 1;
      if (seen === days) return iso;
    }
    d.setTime(d.getTime() + WEEK);
  }
  return "";
}

/** Every day from start to end (both included), for the days-off picker. */
export function daysBetween(start: string, end: string): string[] {
  if (!start || !end || end < start) return [];
  const out: string[] = [];
  const d = new Date(`${start}T12:00:00`);
  while (out.length < 120) {
    const iso = d.toISOString().slice(0, 10);
    out.push(iso);
    if (iso >= end) break;
    d.setTime(d.getTime() + WEEK);
  }
  return out;
}

export function weekend(iso: string): boolean {
  const day = new Date(`${iso}T12:00:00`).getDay();
  return day === 0 || day === 6;
}

export interface Sprints {
  current: string | null;
  next: { id: string; start: string; days: number }; // what a new sprint defaults to
  sprints: Sprint[];
}

/** Sprints a new card can go to: the current one and those still to come. */
export function openSprints(all: Sprints): Sprint[] {
  return all.sprints.filter((s) => s.state === "current" || s.state === "planned");
}

export function sprintLabel(s: Pick<Sprint, "name" | "start" | "end">): string {
  return `${s.name} · ${s.start.slice(5)} → ${s.end.slice(5)}`;
}
