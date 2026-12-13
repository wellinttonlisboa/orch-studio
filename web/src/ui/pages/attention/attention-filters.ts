import type { AttentionItem } from "../../../domain/attention.ts";

export type AttentionTabKey = "all" | "approve" | "questions";

export function attentionTabItems(items: AttentionItem[], tab: AttentionTabKey): AttentionItem[] {
  if (tab === "approve") return items.filter((it) => it.kind === "decision");
  if (tab === "questions") return items.filter((it) => it.kind === "wait" || it.kind === "workflow");
  return items;
}

export function itemKey(it: AttentionItem): string {
  return `${it.pid}:${it.card}:${it.kind}:${it.ask.slice(0, 32)}`;
}
