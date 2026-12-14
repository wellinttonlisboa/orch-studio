import type { Decision } from "../../../domain/card.ts";

export function reviewDecisionHere(decision: Decision | null): boolean {
  if (!decision) return false;
  return decision.kind === "commit" || decision.kind === "verdict" || decision.kind === "failing-tests";
}
