// What the project knows beyond a card: ADRs, rules and memories, in the files Claude Code reads by itself.

export type KnowledgeKind = "adr" | "rule" | "memory";

export interface KnowledgeEntry {
  kind: KnowledgeKind;
  id: string;            // ADR-3, a rule's slug, MEMORY-2, or a proposal's "kind/slug"
  title: string;
  body: string;
  status: string;        // adr: proposed | accepted | superseded | deprecated; proposals: proposed
  path: string;          // relative to the repository
  paths: string;         // rule: files it applies to; empty = every session
  source: string;        // "000003 DECISION-3", a developer, "agente"
  reason: string;        // proposal: why the agent suggests it
  date: string;
  extra: Record<string, string>;   // adr: supersedes, superseded_by; proposal: need (high|medium|low), supersedes
}

export interface Knowledge {
  adrs: KnowledgeEntry[];
  rules: KnowledgeEntry[];
  memories: KnowledgeEntry[];
  proposals: KnowledgeEntry[];
  running: boolean;      // the knowledge skill is generating proposals
  log: string;
}

export const NO_KNOWLEDGE: Knowledge = { adrs: [], rules: [], memories: [], proposals: [], running: false, log: "" };

export type KnowledgeAction = "add" | "accept" | "discard" | "remove" | "status" | "generate" | "stop" | "promote";
