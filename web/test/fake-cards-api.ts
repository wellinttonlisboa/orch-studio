import { HttpResponse } from "msw";
import type { CardSummary } from "../src/domain/card.ts";
import { kanbanKind } from "../src/domain/kanban.ts";

/** A stand-in for GET /api/projects/{pid}/cards: it answers the way the real API does (the server owns the rules). */
export function fakeCardList(board: CardSummary[], request: Request, me = "dev@test") {
  const url = new URL(request.url);
  const list = (name: string) => (url.searchParams.get(name) ?? "").split(",").filter(Boolean);
  const q = (url.searchParams.get("q") ?? "").toLowerCase();
  const status = list("status");
  const types = list("type");
  const owners = list("owner").map((o) => o.toLowerCase());
  const scope = url.searchParams.get("scope") ?? "all";
  const group = url.searchParams.get("group") ?? "state";
  const column = url.searchParams.get("column") ?? "";
  const page = Number(url.searchParams.get("page") ?? 1);
  const pageSize = Number(url.searchParams.get("pageSize") ?? 30);
  const owner = (c: CardSummary) => {
    const top = (c.owner ?? "").trim().toLowerCase();
    if (top) return top;
    const by = c.facts.createdBy.trim().toLowerCase();
    return by.includes("@") ? by : "";
  };
  const columnOf = (c: CardSummary) => {
    if (group === "type") return c.type;
    if (c.situation === "done") return "done";
    if (c.phase === "homolog") return "homolog";
    if (c.situation === "you" || c.situation === "blocked") return "you";
    return c.situation === "agent" ? "agent" : "waiting";
  };
  const passes = (c: CardSummary, skip: string[] = []) =>
    (!q || `${c.id} ${c.title}`.toLowerCase().includes(q)) &&
    (!types.length || types.includes(c.type)) &&
    (!owners.length || owners.includes(owner(c))) &&
    (skip.includes("scope") || scope !== "mine" || owner(c) === me) &&
    (skip.includes("status") || !status.length || status.includes(kanbanKind(c))) &&
    (skip.includes("column") || !column || columnOf(c) === column);
  const matching = board.filter((c) => passes(c));
  const statusPool = board.filter((c) => passes(c, ["status", "column"]));
  const columns: Record<string, number> = {};
  for (const c of board.filter((c) => passes(c, ["column"]))) columns[columnOf(c)] = (columns[columnOf(c)] ?? 0) + 1;
  const count = (kind: string) => statusPool.filter((c) => kanbanKind(c) === kind).length;
  const scopePool = board.filter((c) => passes(c, ["scope", "status", "column"]));
  const peers = board.filter((c) => owner(c) !== me);
  return HttpResponse.json({
    items: matching.slice((page - 1) * pageSize, page * pageSize),
    total: matching.length,
    page,
    pageSize,
    counts: {
      status: {
        all: statusPool.length,
        you: count("you"),
        bad: count("bad"),
        agent: count("agent"),
        ok: count("ok"),
        idle: count("idle"),
      },
      scope: { mine: scopePool.filter((c) => owner(c) === me).length, all: scopePool.length },
      columns,
      peers: {
        you: peers.filter((c) => kanbanKind(c) === "you").length,
        bad: peers.filter((c) => kanbanKind(c) === "bad").length,
      },
    },
  });
}
