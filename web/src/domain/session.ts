// Chat sessions with an agent outside the flow of skills: an adjustment of a task before its commit, or a change
// that needs no card. Pure model, no I/O.
import type { LiveEvent } from "./live.ts";

export interface SessionSummary {
  id: string;
  title: string;
  card: string;          // "" for a session without a card
  task: string;
  status: "open" | "closed";
  createdAt: string;
  createdBy: string;
  cost: number;
  turns: number;
  running: boolean;
  commits: string[];     // shas of the commits made for this session
}

export interface ChatItem extends LiveEvent {
  role?: "developer" | "agent";
  ts?: string;
  by?: string;
  text?: string;
}

export interface SessionView extends SessionSummary {
  tokensIn: number;
  tokensOut: number;
  chat: ChatItem[];
  live: ChatItem[];      // what the agent is doing in the turn that is running now
  changed: string[];     // files not committed yet
}

/** The pending commit of a card: what an agent changed for a task (or a fix round) that a developer has not committed. */
export interface PendingCommit { scope: string; message: string; files: string[] }

/** One turn of the chat: what the developer asked and everything the agent did for it. */
export interface Turn { ask: ChatItem | null; agent: ChatItem[]; end: ChatItem | null }

export function turns(items: ChatItem[]): Turn[] {
  const out: Turn[] = [];
  for (const item of items) {
    if (item.role === "developer" && item.event === "message") {
      out.push({ ask: item, agent: [], end: null });
      continue;
    }
    if (item.role === "developer") continue;     // commit and close show elsewhere
    if (!out.length) out.push({ ask: null, agent: [], end: null });
    const current = out[out.length - 1]!;
    if (item.event === "turn_end") current.end = item;
    else current.agent.push(item);
  }
  return out;
}

/** "SESSION-3" -> 3, to sort and to show a short label. */
export const sessionNumber = (id: string) => Number(/-(\d+)$/.exec(id)?.[1] ?? 0);
