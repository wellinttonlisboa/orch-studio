import type { KnowledgeEntry, KnowledgeKind } from "../../../domain/knowledge.ts";
import type { KnowledgePageTab } from "../../../domain/rag.ts";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { t } from "../../i18n/index.ts";
import type { DsIconName } from "../../../shared/ui/icons/index.ts";

export const RAG_TABS: {
  key: Extract<KnowledgePageTab, "rag" | "sources" | "gaps">;
  label: string;
  icon: DsIconName;
}[] = [
  { key: "rag", label: "rag.tab.rag", icon: "search" },
  { key: "sources", label: "rag.tab.sources", icon: "folder" },
  { key: "gaps", label: "rag.tab.gaps", icon: "chat" },
];

export const KNOWLEDGE_TABS: {
  key: KnowledgeKind;
  label: string;
  icon: DsIconName;
  what: string;
  where: string;
}[] = [
  {
    key: "adr",
    label: "ui.adrs",
    icon: "scale",
    where: "docs/adr/",
    what: "ui.architecture.decisions.for.the.whole.project",
  },
  {
    key: "rule",
    label: "ui.rules",
    icon: "check",
    where: ".claude/rules/",
    what: "ui.conventions.every.agent.follows.without.files",
  },
  {
    key: "memory",
    label: "ui.memories",
    icon: "brain",
    where: ".claude/rules/project-memory.md",
    what: "ui.short.facts.about.the.project.that",
  },
];

export const ADR_STATUS_TONE: Record<string, StatusTone> = {
  accepted: "ok",
  proposed: "you",
  rejected: "bad",
  superseded: "neutral",
  deprecated: "neutral",
};

export const ADR_STATUS_LABEL: Record<string, string> = {
  proposed: "ui.proposed",
  accepted: "ui.accepted.2",
  rejected: "ui.rejected.2",
  superseded: "ui.superseded",
  deprecated: "ui.deprecated",
};

export function parseTab(tab: string | null): KnowledgePageTab {
  if (tab === "rag" || tab === "sources" || tab === "gaps") return tab;
  return (KNOWLEDGE_TABS.find((x) => x.key === tab) ?? KNOWLEDGE_TABS[0])!.key;
}

export function isKnowledgeKind(tab: KnowledgePageTab): tab is KnowledgeKind {
  return tab === "adr" || tab === "rule" || tab === "memory";
}

export function tabMeta(kind: KnowledgeKind) {
  return KNOWLEDGE_TABS.find((x) => x.key === kind) ?? KNOWLEDGE_TABS[0]!;
}

export function listForKind(
  k: { adrs: KnowledgeEntry[]; rules: KnowledgeEntry[]; memories: KnowledgeEntry[] },
  kind: KnowledgeKind,
): KnowledgeEntry[] {
  return kind === "adr" ? k.adrs : kind === "rule" ? k.rules : k.memories;
}

export function pendingForKind(k: { proposals: KnowledgeEntry[] }, kind: KnowledgeKind): number {
  return k.proposals.filter((p) => p.kind === kind).length;
}

export function scopeLabel(entry: KnowledgeEntry): string {
  if (entry.paths?.trim()) return entry.paths;
  if (entry.kind === "rule") return t("ui.every.session");
  return "—";
}

export function kindShort(kind: KnowledgeKind): string {
  if (kind === "adr") return "ADR";
  if (kind === "rule") return t("ui.rule");
  return t("ui.memory");
}

export function knowledgeIsEmpty(k: {
  adrs: KnowledgeEntry[];
  rules: KnowledgeEntry[];
  memories: KnowledgeEntry[];
  proposals: KnowledgeEntry[];
  running: boolean;
}): boolean {
  return !k.running && !k.adrs.length && !k.rules.length && !k.memories.length && !k.proposals.length;
}
