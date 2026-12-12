// orch doctor as the studio sees it: what is checked on this machine and in this repository, what is pending
// (orch runs nothing while a required check fails) and how each item gets fixed.
export type Scope = "machine" | "repo";
export type How = "auto" | "partial" | "manual" | "";

export interface HealthCheck {
  key: string;
  name: string;
  ok: boolean;
  required: boolean;
  detail: string;
  fix: string;
  how: How;
  fixed: string;
  scope: Scope;
}

export interface Health {
  ok: boolean;
  reasons: ("never" | "stale" | "pending")[];
  pending: HealthCheck[];
  warnings: HealthCheck[];
  checks: HealthCheck[];
  checked: string;
  version: string;
  sprint: { id: string; name: string; start: string; end: string; days: number };
}

export const SCOPES: Scope[] = ["machine", "repo"];

/** Pending first, then warnings, then the rest, as the screen lists them. */
export function ordered(checks: HealthCheck[], scope: Scope): HealthCheck[] {
  const rank = (c: HealthCheck) => (c.ok ? 2 : c.required ? 0 : 1);
  return checks.filter((c) => c.scope === scope).sort((a, b) => rank(a) - rank(b));
}

/** What "Resolver as automáticas" fixes: the failing checks orch fixes alone (partial ones need a confirmation). */
export function automatic(health: Health): string[] {
  return health.checks.filter((c) => !c.ok && c.how === "auto").map((c) => c.key);
}

export function state(check: HealthCheck): "ok" | "fail" | "warn" {
  return check.ok ? "ok" : check.required || WORK_CHECKS.includes(check.key) ? "fail" : "warn";
}

/** Checks that do not stop orch but stop new work: while one fails, no new card and no new session starts. */
export const WORK_CHECKS = ["context"];

/** What keeps a new card or session from starting: a pending item, or the project's context for the agents. */
export function workBlock(health: Health | undefined | null): HealthCheck | null {
  if (!health) return null;
  return health.pending[0] ?? health.checks.find((c) => !c.ok && WORK_CHECKS.includes(c.key)) ?? null;
}

/** The project's health in one tone: bad (orch or new work stopped), warn (something to look at), ok. */
export function healthTone(health: Health | undefined | null): "ok" | "warn" | "bad" | "unknown" {
  if (!health) return "unknown";
  if (!health.ok && !health.pending.length) return "unknown";   // not checked yet (or orch/Python changed): nothing failed
  if (!health.ok || workBlock(health)) return "bad";
  return health.checks.some((c) => !c.ok) ? "warn" : "ok";
}
