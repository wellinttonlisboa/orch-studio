/** Fila global do que precisa do desenvolvedor (GET /api/attention). */

export type AttentionKind = "decision" | "failure" | "wait" | "workflow" | "project" | "doctor";

export interface AttentionItem {
  pid: string;
  projectName: string;
  card: string;
  title: string;
  type: string;
  phase: string;
  kind: AttentionKind;
  ask: string;
  since: string;
  ageSeconds: number | null;
  href: string;
}

export interface AttentionResponse {
  projects: { pid: string; projectName: string; count: number }[];
  items: AttentionItem[];
  total: number;
}

export function failuresByProject(items: AttentionItem[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    if (it.kind !== "failure") continue;
    m.set(it.pid, (m.get(it.pid) ?? 0) + 1);
  }
  return m;
}

export function decisionsForHome(items: AttentionItem[]): AttentionItem[] {
  return items.filter((it) => it.kind === "decision");
}

/** Rótulo curto de idade para a fila de decisões. */
export function formatAttentionAge(seconds: number | null): string {
  if (seconds === null || seconds < 0) return "";
  if (seconds < 60) return "agora";
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    return m === 1 ? "há 1 min" : `há ${m} min`;
  }
  if (seconds < 86_400) {
    const h = Math.floor(seconds / 3600);
    return h === 1 ? "há 1 h" : `há ${h} h`;
  }
  const d = Math.floor(seconds / 86_400);
  return d === 1 ? "ontem" : `há ${d} dias`;
}
