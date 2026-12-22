import type { InitStatus } from "../../../application/ports.ts";
import { workBlock, type Health } from "../../../domain/health.ts";

/** Current onboarding stage index (0–3); 4 means all four stages are complete. */
export function projectSetupStep(status: InitStatus | null, health: Health | undefined): number {
  if (!status?.claude) return 0;
  if (status.running) return 1;
  if (!status.analyzed && status.needed) return 1;
  if (!status.analyzed) return 1;
  const pending = health?.pending.length ?? 0;
  if (pending > 0) return 2;
  if (!health || !health.ok) return 2;
  if (workBlock(health)?.key === "context") return 2;
  return 4;
}

export function needsProjectSetup(
  status: InitStatus | null,
  health: Health | undefined,
  blocked: string | null,
): boolean {
  if (!status?.prepared) return true;
  if (!status.claude || status.running || status.needed) return true;
  if (workBlock(health)?.key === "context") return true;
  if (blocked) return true;
  if ((health?.pending.length ?? 0) > 0) return true;
  return false;
}
