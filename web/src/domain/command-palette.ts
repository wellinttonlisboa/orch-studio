import type { AttentionItem } from "./attention.ts";
import { decisionsForHome } from "./attention.ts";
import { type CardSummary, PHASE_LABEL, pendingDecision } from "./card.ts";
import type { Project } from "./project.ts";
import type { DsIconName } from "../shared/ui/icons/index.ts";

export type PaletteTone = "you" | "agent" | "neutral";

export type PaletteAction = "settings" | "new-card" | "new-session" | "editor" | "open-projects";

export interface PaletteItem {
  id: string;
  group: string;
  groupTone?: "you";
  label: string;
  hint: string;
  icon: DsIconName;
  href?: string;
  action?: PaletteAction;
  tone?: PaletteTone;
  lock?: string;
  monoHint?: boolean;
}

export interface CommandPaletteSearchItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  icon: string;
  href: string;
  tone: PaletteTone | null;
  pid: string;
}

function matchesQuery(item: PaletteItem, q: string): boolean {
  if (!q) return true;
  const hay = `${item.label} ${item.hint} ${item.group}`.toLowerCase();
  return hay.includes(q);
}

const SEARCH_ICONS = new Set<DsIconName>(["file", "card", "scale", "folder", "gear"]);

export function mapSearchRow(row: CommandPaletteSearchItem): PaletteItem {
  const icon = (SEARCH_ICONS.has(row.icon as DsIconName) ? row.icon : "file") as DsIconName;
  return {
    id: row.id,
    group: row.group,
    label: row.label,
    hint: row.hint,
    icon,
    href: row.href,
    tone: row.tone ?? undefined,
    monoHint: row.hint.length > 0 && !row.hint.includes(" "),
  };
}

export function buildPaletteItems(opts: {
  project: Project | null;
  projects: Project[];
  board: CardSummary[];
  attention: AttentionItem[];
  workBlock: string | null;
  query: string;
  searchRows: CommandPaletteSearchItem[];
  tr: (s: string, vars?: Record<string, string | number>) => string;
}): PaletteItem[] {
  const q = opts.query.trim().toLowerCase();
  const { project, projects, board, attention, workBlock, searchRows, tr } = opts;
  const lock = workBlock ? tr("ui.analyze.the.project.first") : undefined;

  if (q.length > 0) {
    const fromApi = searchRows.map(mapSearchRow);
    const staticRows: PaletteItem[] = [];
    if (project) {
      staticRows.push(
        {
          id: "new-card",
          group: tr("ui.actions"),
          label: tr("ui.new.card"),
          hint: "C",
          icon: "card",
          action: "new-card",
          lock,
          monoHint: true,
        },
        {
          id: "new-session",
          group: tr("ui.actions"),
          label: tr("ui.new.session"),
          hint: "S",
          icon: "chat",
          action: "new-session",
          lock,
          monoHint: true,
        },
      );
    }
    const merged = [...staticRows, ...fromApi].filter((it) => matchesQuery(it, q));
    const seen = new Set<string>();
    return merged.filter((it) => {
      if (seen.has(it.id)) return false;
      seen.add(it.id);
      return true;
    });
  }

  const out: PaletteItem[] = [];
  for (const it of decisionsForHome(attention)) {
    if (project && it.pid !== project.id) continue;
    out.push({
      id: `attn:${it.pid}:${it.card}`,
      group: tr("ui.waiting.on.you.2"),
      groupTone: "you",
      label: `${it.card} · ${it.title}`,
      hint: it.ask,
      icon: "hand",
      href: it.href,
      tone: "you",
    });
  }

  if (project) {
    const pid = project.id;
    out.push(
      {
        id: "new-card",
        group: tr("ui.actions"),
        label: tr("ui.new.card"),
        hint: "C",
        icon: "plus",
        action: "new-card",
        lock,
        monoHint: true,
      },
      {
        id: "new-session",
        group: tr("ui.actions"),
        label: tr("ui.new.session"),
        hint: "S",
        icon: "chat",
        action: "new-session",
        lock,
        monoHint: true,
      },
      {
        id: "editor",
        group: tr("ui.actions"),
        label: tr("ui.open.project.in.editor"),
        hint: "",
        icon: "ext",
        action: "editor",
      },
      {
        id: "nav-files",
        group: tr("ui.go.to"),
        label: tr("ui.project.files"),
        hint: "G A",
        icon: "filecode",
        href: `/p/${encodeURIComponent(pid)}/files`,
        monoHint: true,
      },
      {
        id: "nav-sprints",
        group: tr("ui.go.to"),
        label: tr("ui.sprints"),
        hint: "G S",
        icon: "flag",
        href: `/p/${encodeURIComponent(pid)}/sprints`,
        monoHint: true,
      },
    );

    for (const c of board) {
      const d = pendingDecision(c);
      const agent = c.situation === "agent";
      out.push({
        id: `card-${c.id}`,
        group: tr("ui.cards"),
        label: `${c.id} · ${c.title}`,
        hint: d ? tr("ui.waiting.for.you") : agent ? tr("ui.agents.working.2") : t(PHASE_LABEL[c.phase]),
        icon: "card",
        href: `/p/${encodeURIComponent(pid)}/c/${encodeURIComponent(c.id)}`,
        tone: d ? "you" : agent ? "agent" : undefined,
      });
    }
  }

  for (const p of projects.filter((x) => x.exists && x.git && x.initialized)) {
    out.push({
      id: `p-${p.id}`,
      group: tr("ui.projects"),
      label: tr("ui.project", { name: p.name }),
      hint: p.path,
      icon: "folder",
      href: `/p/${encodeURIComponent(p.id)}`,
    });
  }
  out.push({
    id: "open-projects",
    group: tr("ui.projects"),
    label: tr("ui.open.another.project"),
    hint: "",
    icon: "folder",
    action: "open-projects",
  });
  out.push({
    id: "settings",
    group: tr("ui.studio"),
    label: tr("ui.settings"),
    hint: tr("ui.language.code.theme.flow"),
    icon: "gear",
    action: "settings",
  });

  return out;
}
