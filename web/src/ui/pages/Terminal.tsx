import { money, t } from "../i18n/index.ts";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  JOURNAL_PAGE_SIZE,
  JOURNAL_SORTS,
  activeJournalFilters,
  cardsInProjects,
  keyBytes,
  type JournalActor,
  type JournalOptions,
  type JournalPage,
  type JournalQuery,
  type JournalRow,
  type JournalSort,
  type Line,
  type TerminalInfo,
} from "../../domain/terminal.ts";
import type { CardSummary } from "../../domain/card.ts";
import { cn } from "../../shared/lib/cn.ts";
import type { OpenTerminal as OpenTerminalBody } from "../../application/terminals.ts";
import { useProjects, useStudio } from "../context.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { inlineChipClassName } from "../../shared/ui/ds/inline-chip.tsx";
import { Dialog, DialogFooter } from "../../shared/ui/ds/dialog.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { ClearFiltersButton } from "../../shared/ui/ds/clear-filters-button.tsx";
import { Count } from "../../shared/ui/ds/count.tsx";
import { EmptyState } from "../../shared/ui/ds/empty-state.tsx";
import { IconButton } from "../../shared/ui/ds/icon-button.tsx";
import { MultiCombobox, type ComboOption } from "../../shared/ui/ds/multi-combobox.tsx";
import { SegGroup } from "../../shared/ui/ds/seg-group.tsx";
import { SortMenu } from "../../shared/ui/ds/sort-menu.tsx";
import { Kbd } from "../../shared/ui/ds/kbd.tsx";
import {
  TERM_CURSOR_ATTR,
  jdActionsClassName,
  jdDotClassName,
  jdErrorClassName,
  jdFactClassName,
  jdFactsClassName,
  jdHeadClassName,
  jdKindClassName,
  jdNoteClassName,
  jdTitleClassName,
  journalBackClassName,
  journalBodyClassName,
  journalDetailClassName,
  journalFootClassName,
  journalMainClassName,
  journalPanelClassName,
  journalPanelFieldClassName,
  journalPanelHeadClassName,
  journalResultClassName,
  journalRootClassName,
  journalRowClassName,
  journalRowHeadClassName,
  journalSearchClassName,
  journalTableClassName,
  journalTermChipClassName,
  journalToolbarClassName,
  journalWhoClassName,
  termBtnClassName,
  termLineClassName,
  termPickIconClassName,
  termProbeClassName,
  termScreenClassName,
  termSepClassName,
  TERM_PAD_X,
  TERM_PAD_Y,
} from "../../shared/ui/ds/terminal-ui.tsx";
import { Sheet } from "../../shared/ui/primitives/sheet.tsx";
import { href, Link, navigate } from "../router/index.ts";
import { TerminalDesktopLayout } from "./terminal/TerminalDesktopLayout.tsx";
import { TerminalMobileLayout } from "./terminal/TerminalMobileLayout.tsx";
import { useViewportTier } from "../shell/viewport.ts";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

const JOURNAL_FILTERS_PANEL_KEY = "orch.journal.filters-panel";

function readJournalFiltersPanelOpen(): boolean {
  try {
    return globalThis.localStorage?.getItem(JOURNAL_FILTERS_PANEL_KEY) !== "0";
  } catch {
    return true;
  }
}

/** Redraws when the terminals change (new output, opened, closed), at most once a frame. */
export function useTerminals() {
  const studio = useStudio();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let frame = 0;
    const off = studio.terminals.subscribe(() => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          bump();
        });
    });
    return () => {
      off();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [studio]);
  return studio.terminals;
}

/** The terminals in tabs; the journal is a view of its own, in their place (as in CompozyOS), with the address
 * keeping it (?view=journal, and &term= when it shows one terminal's lines). */
export function TerminalPage({ journal, term }: { journal: boolean; term: string | null }) {
  const studio = useStudio();
  const hub = useTerminals();
  const projects = useProjects();
  const list = hub.list();
  const [active, setActive] = useState<string>(() => {
    try {
      return sessionStorage.getItem("orch:term") || "";
    } catch {
      return "";
    }
  });
  const [split, setSplit] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [closing, setClosing] = useState<TerminalInfo | null>(null);
  const size = useRef({ cols: 120, rows: 32 });

  useEffect(() => {
    void hub.load();
  }, [hub]);
  useEffect(() => {
    try {
      sessionStorage.setItem("orch:term", active);
    } catch {
      /* per tab only */
    }
  }, [active]);
  const current = list.find((t) => t.id === active) ?? list[0] ?? null;
  const showing = current?.id ?? "";
  const toJournal = (t?: string) => navigate(href.terminal({ journal: true, term: t }));
  const toTerminals = (id?: string) => {
    if (id) setActive(id);
    navigate(href.terminal());
  };
  const nameOf = (pid: string) => (pid ? (projects.find((p) => p.id === pid)?.name ?? pid) : t("ui.home.folder"));

  const open = async (body: OpenTerminalBody) => {
    setPicking(false);
    try {
      const info = await hub.open(body, size.current);
      setActive(info.id);
      if (journal) navigate(href.terminal());
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
    }
  };
  const close = async (t: TerminalInfo) => {
    setClosing(null);
    if (split === t.id) setSplit(null);
    await hub.close(t.id);
    if (active === t.id) setActive(hub.list()[0]?.id ?? "");
  };
  const ask = (t: TerminalInfo) => {
    if (hub.running(t.id)) setClosing(t);
    else void close(t);
  };
  const again = (t: TerminalInfo) =>
    open({
      project: t.project || undefined,
      where: t.kind === "home" ? "home" : t.kind === "card" ? "card" : "project",
      card: t.card || undefined,
    });

  const workspace = {
    hub,
    journal,
    term,
    list,
    showing,
    current,
    split,
    setActive,
    setSplit,
    setPicking,
    nameOf,
    toJournal,
    toTerminals,
    onFilterTerm: (tid: string | null) => navigate(href.terminal({ journal: true, term: tid ?? undefined }), true),
    ask,
    again,
    open: (b: OpenTerminalBody) => void open(b),
    onSize: (sz: { cols: number; rows: number }) => {
      size.current = sz;
    },
  };

  return (
    <>
      <TerminalMobileLayout {...workspace} />
      <TerminalDesktopLayout {...workspace} />
      {picking && <OpenTerminal onPick={open} onClose={() => setPicking(false)} />}
      {closing && (
        <CloseTerminalConfirmDialog
          terminal={closing}
          onCancel={() => setClosing(null)}
          onConfirm={() => void close(closing)}
        />
      )}
    </>
  );
}

export function BarButton({
  icon,
  label,
  onClick,
  disabled,
  on,
}: {
  icon: DsIconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  on?: boolean;
}) {
  return (
    <button
      type="button"
      className={termBtnClassName(on)}
      aria-label={label}
      data-hint={label}
      disabled={disabled}
      onClick={onClick}
    >
      <DsIcon name={icon} size={16} />
    </button>
  );
}

export function kindIcon(t: TerminalInfo): DsIconName {
  if (t.title.startsWith("Claude")) return "sparkle";
  if (t.kind === "home") return "home";
  if (t.kind === "card") return "card";
  return "term";
}

/** Confirmation when closing a shell that is still running. */
export function CloseTerminalConfirmDialog({
  terminal,
  onCancel,
  onConfirm,
}: {
  terminal: TerminalInfo;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      title={t("ui.close.the.terminal")}
      icon={<DsIcon name="term" />}
      onClose={onCancel}
      footer={
        <DialogFooter>
          <Button type="button" variant="neutral" size={36} onClick={onCancel}>
            {t("ui.cancel")}
          </Button>
          <Button type="button" variant="destructive" size={36} icon="trash" onClick={onConfirm}>
            {t("ui.terminate.and.close")}
          </Button>
        </DialogFooter>
      }
    >
      <p className="text-muted" style={{ margin: 0 }}>
        {t("ui.closing.ends.the.shell.and.whatever")}
      </p>
      <span className="font-mono text-faint" style={{ fontSize: 12.5 }}>
        {shortPath(terminal.cwd)} · {terminal.title}
      </span>
    </Dialog>
  );
}

export function shortPath(path: string) {
  const home = path.match(/^\/(Users|home)\/[^/]+/)?.[0];
  return home ? `~${path.slice(home.length)}` : path;
}

/** One terminal: the screen, the keyboard and the size (in characters) of the space it has. */
export function TerminalView({
  id,
  focus = false,
  onSize,
  readOnly = false,
}: {
  id: string;
  focus?: boolean;
  onSize?: (s: { cols: number; rows: number }) => void;
  readOnly?: boolean;
}) {
  const hub = useTerminals();
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const stick = useRef(true);
  const screen = hub.screen(id);

  useEffect(() => {
    if (focus && !readOnly) box.current?.focus();
  }, [focus, id, readOnly]);
  useLayoutEffect(() => {
    const el = box.current,
      ch = probe.current;
    if (!el || !ch) return;
    const syncGrid = () => {
      // A view that is not rendered (the layout of the other viewport, display: none) has no size: sizing the shell
      // from it would shrink the terminal to the minimum grid and fight the visible view on every resize.
      if (el.clientWidth === 0 || el.clientHeight === 0) return;
      const w = ch.getBoundingClientRect().width / 10 || 7.8,
        h = ch.getBoundingClientRect().height || 20;
      const cols = Math.max(20, Math.floor((el.clientWidth - TERM_PAD_X) / w)),
        rows = Math.max(5, Math.floor((el.clientHeight - TERM_PAD_Y) / h));
      hub.resize(id, cols, rows);
      onSize?.({ cols, rows });
    };
    syncGrid();
    const ro = new ResizeObserver(syncGrid);
    ro.observe(el);
    return () => ro.disconnect();
  }, [id, hub]);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  });

  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey && e.key.toLowerCase() === "c") || (e.metaKey && e.key.toLowerCase() === "v")) return; // copy, paste
    const bytes = keyBytes(e);
    if (bytes === null) return;
    e.preventDefault();
    stick.current = true;
    hub.send(id, bytes);
  };

  if (!screen)
    return (
      <div className={termScreenClassName()} ref={box}>
        <span ref={probe} className={termProbeClassName()}>
          MMMMMMMMMM
        </span>
      </div>
    );
  const lines = screen.lines.slice(-1500);
  const first = screen.lines.length - lines.length;
  const cursorAt = screen.offset + screen.row - first;
  return (
    <div
      className={termScreenClassName()}
      ref={box}
      tabIndex={readOnly ? -1 : 0}
      role={readOnly ? "region" : "textbox"}
      aria-label={t("ui.terminal")}
      aria-readonly={readOnly || undefined}
      aria-multiline={readOnly ? undefined : "true"}
      data-terminal-readonly={readOnly ? "" : undefined}
      onKeyDown={readOnly ? undefined : key}
      onPaste={
        readOnly
          ? undefined
          : (e) => {
              e.preventDefault();
              hub.send(id, e.clipboardData.getData("text").replace(/\r?\n/g, "\r"));
            }
      }
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
    >
      <span ref={probe} className={termProbeClassName()} aria-hidden="true">
        MMMMMMMMMM
      </span>
      {lines.map((line, i) => (
        <TermLine key={first + i} line={line} cursor={i === cursorAt && hub.running(id) ? screen.col : -1} />
      ))}
    </div>
  );
}

function styleOf(c: Line[number]["style"]): CSSProperties {
  const fg = c.inverse ? (c.bg ?? "#070a16") : (c.fg ?? undefined);
  const bg = c.inverse ? (c.fg ?? "#d3d7e6") : (c.bg ?? undefined);
  return {
    color: fg,
    background: bg,
    fontWeight: c.bold ? 700 : undefined,
    opacity: c.dim ? 0.65 : undefined,
    fontStyle: c.italic ? "italic" : undefined,
    textDecoration: c.underline ? "underline" : undefined,
  };
}

function TermLine({ line, cursor }: { line: Line; cursor: number }) {
  const parts: { text: string; style: Line[number]["style"]; cursor?: boolean }[] = [];
  const cells =
    cursor >= 0 && cursor >= line.length
      ? [
          ...line,
          ...Array.from({ length: cursor - line.length + 1 }, () => ({
            ch: " ",
            style: line[line.length - 1]?.style ?? PLAIN_STYLE,
          })),
        ]
      : line;
  cells.forEach((c, i) => {
    const isCursor = i === cursor;
    const last = parts[parts.length - 1];
    if (last && !isCursor && !last.cursor && last.style === c.style) last.text += c.ch;
    else parts.push({ text: c.ch, style: c.style, cursor: isCursor });
  });
  return (
    <div className={termLineClassName()}>
      {parts.map((p, i) => (
        <span key={i} {...(p.cursor ? { [TERM_CURSOR_ATTR]: "" } : {})} style={styleOf(p.style)}>
          {p.text}
        </span>
      ))}
      {!parts.length && " "}
    </div>
  );
}
const PLAIN_STYLE = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false };

type Stage =
  | { kind: "project"; then: "root" | "folder" | "claude" | "claude-card" | "doctor" | "status" }
  | { kind: "card"; pid: string; then: "folder" | "claude" };

/** Where the new terminal opens (as in a command palette): home, a project, a card's folder, or a command in a
 * project. With no project open the palette asks which one; inside a project it offers that one first. */
export function OpenTerminal({ onPick, onClose }: { onPick: (b: OpenTerminalBody) => void; onClose: () => void }) {
  const studio = useStudio();
  // A shell or Claude Code opens in any project of the studio; a card's folder and the orch commands need it started.
  const all = useProjects().filter((p) => p.exists !== false);
  const projects = all.filter((p) => p.initialized);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<Stage | null>(null);
  const [cards, setCards] = useState<CardSummary[] | null>(null);
  const [at, setAt] = useState(0);
  const go = (next: Stage | null) => {
    setStage(next);
    setQuery("");
    setAt(0);
  };

  useEffect(() => {
    if (stage?.kind !== "card") return;
    let live = true;
    setCards(null);
    studio.api
      .board(stage.pid)
      .then((b) => {
        if (live) setCards(b);
      })
      .catch(() => {
        if (live) setCards([]);
      });
    return () => {
      live = false;
    };
  }, [stage, studio]);

  const inProject = (pid: string, then: Extract<Stage, { kind: "project" }>["then"]) => {
    if (then === "root") onPick({ project: pid, where: "project" });
    else if (then === "doctor" || then === "status") onPick({ project: pid, where: "project", run: then });
    else if (then === "claude") onPick({ project: pid, where: "project", run: "claude" });
    else go({ kind: "card", pid, then: then === "folder" ? "folder" : "claude" });
  };
  const choices = (then: Extract<Stage, { kind: "project" }>["then"]) => (then === "claude" ? all : projects);
  const askProject = (then: Extract<Stage, { kind: "project" }>["then"]) => {
    const list = choices(then);
    if (list.length === 1) inProject(list[0]!.id, then);
    else go({ kind: "project", then });
  };

  type Item = { icon: DsIconName; title: string; hint: string; group: string; pick: () => void };
  let items: Item[];
  if (stage?.kind === "card") {
    items = (cards ?? [])
      .filter((c) => c.situation !== "done")
      .map((c) => ({
        icon: "card" as DsIconName,
        title: `#${c.id} ${c.title}`,
        hint: stage.then === "folder" ? c.dir : t("ui.claude.code.at.the.root.with"),
        group: t("ui.pick.the.card"),
        pick: () =>
          onPick(
            stage.then === "folder"
              ? { project: stage.pid, where: "card", card: c.id }
              : { project: stage.pid, where: "project", card: c.id, run: "claude" },
          ),
      }));
  } else if (stage?.kind === "project") {
    items = choices(stage.then).map((p) => ({
      icon: "folder" as DsIconName,
      title: p.name,
      hint: shortPath(p.path),
      group: t("ui.choose.the.project"),
      pick: () => inProject(p.id, stage.then),
    }));
  } else {
    items = [
      {
        icon: "home",
        title: t("ui.home.folder"),
        hint: "~",
        group: t("ui.new.terminal"),
        pick: () => onPick({ where: "home" }),
      },
      ...all.map((p) => ({
        icon: "folder" as DsIconName,
        title: p.name,
        hint: shortPath(p.path) + (p.initialized ? "" : ` · ${t("ui.not.started.yet.2")}`),
        group: t("ui.projects"),
        pick: () => onPick({ project: p.id, where: "project" }),
      })),
      ...(projects.length
        ? [
            {
              icon: "card" as DsIconName,
              title: t("ui.a.card.s.folder"),
              hint: t("ui.the.card.s.folder.in.specs"),
              group: t("ui.projects"),
              pick: () => askProject("folder"),
            },
          ]
        : []),
      ...(all.length
        ? [
            {
              icon: "sparkle" as DsIconName,
              title: t("ui.claude.code.in.a.project"),
              hint: t("ui.claude.at.the.project.root"),
              group: t("ui.with.the.agent"),
              pick: () => askProject("claude"),
            },
          ]
        : []),
      ...(projects.length
        ? [
            {
              icon: "sparkle" as DsIconName,
              title: t("ui.claude.code.with.a.card"),
              hint: t("ui.claude.at.the.root.tagged.with"),
              group: t("ui.with.the.agent"),
              pick: () => askProject("claude-card"),
            },
            {
              icon: "pulse" as DsIconName,
              title: "orch doctor",
              hint: t("ui.checks.the.machine.and.the.project"),
              group: t("ui.orch.commands"),
              pick: () => askProject("doctor"),
            },
            {
              icon: "refresh" as DsIconName,
              title: "orch status",
              hint: t("ui.where.each.card.is.and.what"),
              group: t("ui.orch.commands"),
              pick: () => askProject("status"),
            },
          ]
        : []),
    ];
  }
  const shown = items.filter((i) => !query || `${i.title} ${i.hint}`.toLowerCase().includes(query.toLowerCase()));
  const back = () =>
    go(
      stage?.kind === "card" && projects.length > 1
        ? { kind: "project", then: stage.then === "folder" ? "folder" : "claude-card" }
        : null,
    );
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAt((a) => Math.min(shown.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAt((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      shown[at]?.pick();
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (stage) back();
      else onClose();
    } else if (e.key === "Backspace" && !query && stage) back();
  };
  const placeholder =
    stage?.kind === "card" ? t("ui.search.card") : stage ? t("ui.search.project.2") : t("ui.open.a.terminal.in");
  let group = "";
  return (
    <div
      className="cmd-pal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-pal-dialog term-palette" role="dialog" aria-label={t("ui.open.a.terminal.in")}>
        <div className="cmd-pal-head">
          <DsIcon name="search" size={16} />
          <input
            className="cmd-pal-input"
            autoFocus
            value={query}
            placeholder={placeholder}
            onChange={(e) => {
              setQuery(e.target.value);
              setAt(0);
            }}
            onKeyDown={key}
          />
        </div>
        <div className="cmd-pal-list" role="listbox">
          {shown.map((item, i) => {
            let head: string | null = null;
            if (item.group !== group) {
              group = item.group;
              head = item.group;
            }
            return (
              <div key={item.title + i}>
                {head && <div className="cmd-pal-group">{head}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === at}
                  className={`cmd-pal-row ${i === at ? "cmd-pal-row-on" : ""}`}
                  style={{ gridTemplateColumns: "32px minmax(0,1fr)" }}
                  onMouseEnter={() => setAt(i)}
                  onClick={item.pick}
                >
                  <span className={termPickIconClassName()}>
                    <DsIcon name={item.icon} size={16} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left leading-snug">
                    <b className="truncate text-[13.5px] font-semibold">{item.title}</b>
                    <span className="truncate text-xs text-faint">{item.hint}</span>
                  </span>
                </button>
              </div>
            );
          })}
          {stage?.kind === "card" && cards === null && (
            <div className="text-faint" style={{ padding: 14 }}>
              <DsIcon name="spinner" size={16} className="animate-spin" /> {t("ui.loading")}
            </div>
          )}
          {!shown.length && !(stage?.kind === "card" && cards === null) && (
            <div className="text-faint" style={{ padding: 14 }}>
              {stage?.kind === "card" ? t("ui.no.open.card") : t("ui.nothing.found")}
            </div>
          )}
        </div>
        <div className="cmd-pal-foot">
          <Kbd>↑↓</Kbd> {t("ui.move")} <Kbd>↵</Kbd> {t("ui.open.2")} <Kbd>esc</Kbd>{" "}
          {stage ? t("ui.back.2") : t("ui.close.3")}
        </div>
      </div>
    </div>
  );
}

/** Everything developers ran in the terminals and what the agents ran for the cards, of every project, newest first. */
export function JournalView({
  term,
  onClose,
  onFilterTerm,
  onTerminal,
  onNew,
  mobileDetail = false,
  hideToolbar = false,
}: {
  term: string | null;
  onClose: () => void;
  onFilterTerm: (term: string | null) => void;
  onTerminal: (id: string) => void;
  onNew: (b: OpenTerminalBody) => void;
  mobileDetail?: boolean;
  hideToolbar?: boolean;
}) {
  const studio = useStudio();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<string[]>([]);
  const [cards, setCards] = useState<string[]>([]);
  const [actor, setActor] = useState<ActorFilter>("all");
  const [sort, setSort] = useState<JournalSort>("recent");
  const [page, setPage] = useState<JournalPage | null>(null);
  const [rows, setRows] = useState<JournalRow[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [options, setOptions] = useState<JournalOptions>({ projects: [], cards: [] });
  const [picked, setPicked] = useState<string | null>(null);
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  const [filtersAsideOpen, setFiltersAsideOpen] = useState(readJournalFiltersPanelOpen);
  const morePages = useRef(false);
  const tier = useViewportTier();
  const narrow = tier !== "desktop";

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text), 250);
    return () => clearTimeout(timer);
  }, [text]);

  const query = useMemo<JournalQuery>(
    () => ({
      projects,
      cards,
      actor: actor === "all" ? null : actor,
      terminal: term,
      q: search,
      sort,
      offset: 0,
      limit: JOURNAL_PAGE_SIZE,
    }),
    [projects, cards, actor, term, search, sort],
  );
  const current = useRef(query);
  current.current = query;

  // The server filters, searches, sorts, counts and pages. The first page refreshes every 5 s; once "Load more"
  // brought more pages the refresh pauses until a filter or the sort changes, so new rows never shift the offsets.
  useEffect(() => {
    let live = true;
    morePages.current = false;
    const load = () =>
      studio.api
        .journal(query)
        .then((p) => {
          if (!live || morePages.current) return;
          setPage(p);
          setRows(p.rows);
        })
        .catch(() => {
          if (live && !morePages.current) {
            setPage({ rows: [], total: 0, offset: 0, limit: query.limit, nextOffset: null });
            setRows([]);
          }
        });
    void load();
    const timer = setInterval(() => {
      if (!morePages.current) void load();
    }, 5000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [query, studio]);

  const loadOptions = useCallback(() => {
    studio.api
      .journalOptions(projects)
      .then(setOptions)
      .catch(() => undefined);
  }, [studio, projects]);
  useEffect(() => loadOptions(), [loadOptions]);

  const loadMore = () => {
    if (!page || page.nextOffset === null || loadingMore) return;
    const asked = query;
    morePages.current = true;
    setLoadingMore(true);
    studio.api
      .journal({ ...asked, offset: page.nextOffset })
      .then((p) => {
        if (current.current !== asked) return;
        setPage(p);
        setRows((prev) => {
          const seen = new Set(prev.map((r) => r.id));
          return [...prev, ...p.rows.filter((r) => !seen.has(r.id))];
        });
      })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  };

  const chooseProjects = (next: string[]) => {
    setProjects(next);
    setCards((c) => cardsInProjects(c, next));
  };
  const clearFilters = () => {
    setText("");
    setSearch("");
    setProjects([]);
    setCards([]);
    setActor("all");
  };
  const active = activeJournalFilters({ projects, cards, actor: actor === "all" ? null : actor, q: search });
  const filtersEnabled = !hideToolbar || mobileDetail;
  const filtersVisible = narrow ? filtersSheetOpen : filtersAsideOpen;
  const setFiltersVisible = (open: boolean) => {
    if (narrow) setFiltersSheetOpen(open);
    else {
      setFiltersAsideOpen(open);
      try {
        globalThis.localStorage?.setItem(JOURNAL_FILTERS_PANEL_KEY, open ? "1" : "0");
      } catch {
        /* ignore */
      }
    }
  };
  const toggleFilters = () => setFiltersVisible(!filtersVisible);
  const cardsScopeNote =
    projects.length === 1
      ? t("ui.journal.cards.scope.one")
      : projects.length > 1
        ? t("ui.journal.cards.scope.many", { count: projects.length })
        : undefined;
  const filtersToggleLabel = filtersVisible
    ? t("ui.journal.hide.filters")
    : active > 0
      ? t("ui.filters.active", { n: active })
      : t("ui.journal.show.filters");

  const projectName = (id: string) =>
    id ? options.projects.find((p) => p.id === id)?.name || id : t("ui.home.folder");
  const projectOptions: ComboOption[] = options.projects.map((p) => ({
    value: p.id,
    label: projectName(p.id),
    count: p.count,
  }));
  const cardLabel = (key: string) => {
    const c = options.cards.find((o) => o.key === key);
    const id = key.slice(key.lastIndexOf("/") + 1);
    return c?.title ? `#${id} · ${c.title}` : `#${id}`;
  };
  const cardOptions: ComboOption[] = options.cards.map((c) => ({
    value: c.key,
    label: cardLabel(c.key),
    group: c.project ? c.projectName || c.project : t("ui.home.folder"),
    count: c.count,
  }));
  const actorLabel = (a: ActorFilter) =>
    a === "developer" ? t("ui.developers") : a === "agent" ? t("ui.agents.2") : t("ui.all");
  const sortLabel = (s: JournalSort) => t(SORT_LABEL[s]);

  useEffect(() => {
    // Esc closes the detail, then the journal
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".cmd-pal-overlay")) return;
      const typing = (e.target as HTMLElement | null)?.closest?.("input, select, textarea, [role=dialog], [role=menu]");
      if (typing) return;
      if (picked) setPicked(null);
      else onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [picked, onClose]);
  const when = (ts: string) => {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return ts;
    const today = new Date().toDateString() === d.toDateString();
    return d.toLocaleString(
      undefined,
      today
        ? { hour: "2-digit", minute: "2-digit" }
        : { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" },
    );
  };
  const detailRow = picked ? rows.find((r) => r.id === picked) : null;
  const emptyClear = <ClearFiltersButton count={active} onClear={clearFilters} />;

  const renderFilterFields = (showTitle: boolean) => (
    <div className="flex flex-col gap-4">
      {(showTitle || active > 0) && (
        <div className={cn(journalPanelHeadClassName(), !showTitle && active > 0 && "justify-end")}>
          {showTitle ? <span className="text-xs font-semibold text-muted">{t("ui.filters")}</span> : <span />}
          {active > 0 && (
            <IconButton
              icon="refresh"
              size={32}
              label={t("ui.journal.reset.filters")}
              title={t("ui.journal.reset.filters")}
              onClick={clearFilters}
            />
          )}
        </div>
      )}
      <label className={journalSearchClassName()}>
        <DsIcon name="search" size={16} />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("ui.journal.search.command")}
          aria-label={t("ui.journal.search.command")}
        />
      </label>
      <div className={journalPanelFieldClassName()}>
        <span>{t("ui.projects")}</span>
        <MultiCombobox
          block
          icon="folder"
          label={t("ui.projects")}
          placeholder={t("ui.all.projects")}
          searchPlaceholder={t("ui.journal.search.project")}
          options={projectOptions}
          selected={projects}
          onChange={chooseProjects}
          recentKey="journal.projects"
          onOpenChange={(open) => open && loadOptions()}
        />
      </div>
      <div className={journalPanelFieldClassName()}>
        <span>{t("ui.cards")}</span>
        <MultiCombobox
          block
          icon="card"
          label={t("ui.cards")}
          placeholder={t("ui.all.cards")}
          searchPlaceholder={t("ui.journal.search.card")}
          options={cardOptions}
          selected={cards}
          onChange={setCards}
          recentKey="journal.cards"
          note={cardsScopeNote}
          onOpenChange={(open) => open && loadOptions()}
        />
      </div>
      <div className={journalPanelFieldClassName()}>
        <span>{t("ui.who")}</span>
        <SegGroup<ActorFilter>
          label={t("ui.who")}
          value={actor}
          onChange={setActor}
          items={ACTORS.map((k) => ({ k, label: actorLabel(k) }))}
        />
      </div>
    </div>
  );

  const showToolbar = !hideToolbar || mobileDetail;

  return (
    <>
      <div className={journalRootClassName()}>
        {showToolbar && (
          <div className={journalToolbarClassName()}>
            {!hideToolbar && (
              <>
                <button
                  type="button"
                  className={journalBackClassName()}
                  onClick={onClose}
                  data-hint={t("ui.back.to.the.terminals")}
                  data-hint-sub="Esc"
                >
                  <DsIcon name="chevleft" size={16} />
                  {t("ui.terminals.2")}
                </button>
                <span className="text-faint">/</span>
              </>
            )}
            <b>{t("ui.journal")}</b>
            {!hideToolbar && term && (
              <span className={journalTermChipClassName(inlineChipClassName())}>
                {`term-${term}`}
                <button
                  type="button"
                  aria-label={t("ui.show.every.terminal")}
                  data-hint={t("ui.show.every.terminal")}
                  onClick={() => onFilterTerm(null)}
                >
                  <DsIcon name="x" size={16} />
                </button>
              </span>
            )}
            <span className="ml-auto" />
            {filtersEnabled && (
              <span className="relative inline-flex">
                <BarButton icon="filter" label={filtersToggleLabel} on={filtersVisible} onClick={toggleFilters} />
                {!filtersVisible && active > 0 && (
                  <span className="pointer-events-none absolute -right-1 -top-1">
                    <Count n={active} filled className="min-w-4 px-1 text-[10px] leading-4" />
                  </span>
                )}
              </span>
            )}
            <SortMenu<JournalSort>
              label={t("ui.journal.sort", { label: sortLabel(sort) })}
              value={sort}
              options={JOURNAL_SORTS.map((k) => ({ k, label: sortLabel(k) }))}
              onChange={setSort}
            />
            {!hideToolbar && (
              <>
                <span className={termSepClassName()} />
                <BarButton icon="x" label={t("ui.close.the.journal")} onClick={onClose} />
              </>
            )}
          </div>
        )}
        <div className={journalBodyClassName()}>
          {filtersEnabled && !narrow && filtersAsideOpen && (
            <aside className={journalPanelClassName()} aria-label={t("ui.filters")}>
              {renderFilterFields(true)}
            </aside>
          )}
          <div className={journalMainClassName()}>
            <div className={journalTableClassName()} role="table" aria-label={t("ui.journal")}>
              <div className={journalRowHeadClassName()} role="row">
                <span role="columnheader">{t("ui.when")}</span>
                <span role="columnheader">{t("ui.who")}</span>
                <span role="columnheader">{t("ui.command")}</span>
                <span role="columnheader">{t("ui.result")}</span>
                <span role="columnheader">{t("ui.card.and.project")}</span>
                <span role="columnheader">{t("ui.origin")}</span>
              </div>
              {page === null ? (
                <div className="text-faint" style={{ padding: 16 }}>
                  <DsIcon name="spinner" size={16} className="animate-spin" /> {t("ui.loading")}
                </div>
              ) : !rows.length ? (
                <div className="p-4">
                  {active > 0 ? (
                    <EmptyState
                      compact
                      icon="filter"
                      title={t("ui.journal.empty.filtered.title")}
                      text={t("ui.journal.empty.filtered.text")}
                    >
                      {emptyClear}
                    </EmptyState>
                  ) : (
                    <EmptyState
                      compact
                      icon="journal"
                      title={t("ui.journal.empty.title")}
                      text={t("ui.nothing.in.the.journal.yet.commands")}
                    />
                  )}
                </div>
              ) : (
                rows.map((r) => (
                  <div
                    key={r.id}
                    className={journalRowClassName(picked === r.id)}
                    role="row"
                    tabIndex={0}
                    aria-selected={picked === r.id}
                    onClick={() => setPicked(picked === r.id ? null : r.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPicked(picked === r.id ? null : r.id);
                      } else if (e.key === "Escape") setPicked(null);
                    }}
                  >
                    <span role="cell" className="font-mono">
                      {when(r.ts)}
                    </span>
                    <span role="cell" className="flex min-w-0 flex-nowrap items-center gap-2">
                      <span className={journalWhoClassName(r.who)}>
                        {r.who === "agent" ? "AG" : initialsOf(r.name)}
                      </span>
                      <span className="truncate">
                        {r.who === "agent" ? t("ui.agent", { model: r.name || "—" }) : r.name || t("ui.you")}
                      </span>
                    </span>
                    <span role="cell" className="flex min-w-0 flex-col gap-0.5">
                      <b className="truncate font-mono text-[12.5px]">{r.command}</b>
                      <span className="truncate font-mono text-xs text-faint">
                        {[shortPath(r.where), r.terminal && `term-${r.terminal}`].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span role="cell" className="flex flex-col items-start gap-0.5">
                      <span className={journalResultClassName(r.result)}>{resultLabel(r)}</span>
                      {r.seconds !== null && (
                        <span className="font-mono text-xs text-faint">
                          {r.seconds} s{r.cost ? ` · ${money(r.cost)}` : ""}
                        </span>
                      )}
                    </span>
                    <span role="cell" className="flex min-w-0 flex-col gap-0.5">
                      {r.card && r.project ? (
                        <Link
                          to={href.card(r.project, r.card)}
                          className="truncate text-you"
                          onClick={(e) => e.stopPropagation()}
                          title={r.cardTitle || undefined}
                        >
                          {r.cardTitle ? `#${r.card} · ${r.cardTitle}` : `#${r.card}`}
                        </Link>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                      <span className="truncate text-xs text-faint">
                        {r.projectName || (r.project ? "" : t("ui.home.folder.2"))}
                      </span>
                    </span>
                    <span role="cell" className="text-muted" style={{ fontSize: 12.5 }}>
                      {origin(r)}
                    </span>
                  </div>
                ))
              )}
            </div>
            {page !== null && rows.length > 0 && (
              <div className={journalFootClassName()}>
                <span>{t("ui.journal.showing", { from: 1, to: rows.length, total: page.total })}</span>
                {page.nextOffset !== null && (
                  <Button variant="neutral" onClick={loadMore} disabled={loadingMore} className="ml-auto">
                    {t("ui.journal.load.more")}
                  </Button>
                )}
              </div>
            )}
          </div>
          {detailRow && !mobileDetail ? (
            <JournalDetail row={detailRow} onClose={() => setPicked(null)} onTerminal={onTerminal} onNew={onNew} />
          ) : null}
        </div>
      </div>
      {filtersEnabled && narrow && (
        <Sheet open={filtersSheetOpen} onOpenChange={setFiltersSheetOpen} title={t("ui.filters")} fullScreen>
          {renderFilterFields(false)}
        </Sheet>
      )}
      {mobileDetail && detailRow ? (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open) setPicked(null);
          }}
          title={t("ui.detail")}
          subtitle={detailRow.command}
          fullScreen
        >
          <JournalDetail
            row={detailRow}
            onClose={() => setPicked(null)}
            onTerminal={onTerminal}
            onNew={onNew}
            embedded
          />
        </Sheet>
      ) : null}
    </>
  );
}

type ActorFilter = "all" | JournalActor;
const ACTORS: ActorFilter[] = ["all", "developer", "agent"];
const SORT_LABEL: Record<JournalSort, string> = {
  recent: "ui.journal.sort.recent",
  oldest: "ui.journal.sort.oldest",
  duration: "ui.journal.sort.duration",
  cost: "ui.journal.sort.cost",
};

function resultLabel(r: JournalRow) {
  if (r.origin === "decision") return t("ui.decided");
  return r.result === "ok" ? t("ui.done.6") : r.result === "failed" ? t("ui.failed.3") : t("ui.sent");
}

function fullTime(ts: string) {
  const d = new Date(ts);
  return Number.isNaN(d.getTime())
    ? ts || "—"
    : d.toLocaleString(undefined, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
}

function duration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds.toLocaleString(undefined, { maximumFractionDigits: 1 })} s`;
  const m = Math.floor(seconds / 60),
    s = Math.round(seconds % 60);
  return m < 60 ? `${m} min ${s} s` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** How the model was chosen, from the rule the run recorded (domain/models.py). */
function ruleLabel(rule: string) {
  if (!rule) return "";
  if (rule === "run") return t("ui.chosen.for.this.run");
  if (rule.endsWith(":fixed")) return t("ui.fixed.4");
  if (rule.startsWith("mine:skill") || rule.startsWith("team:skill")) return t("ui.per.step.2");
  return t("ui.automatic.4");
}

const thousand = (n: number) =>
  n >= 1000 ? t("ui.k", { n: (n / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 }) }) : String(n);

function Fact({ label, value, mono, tone }: { label: string; value: ReactNode; mono?: boolean; tone?: string }) {
  return (
    <div className={jdFactClassName()}>
      <span>{label}</span>
      <b
        className={`${mono ? "font-mono" : ""} ${
          tone === "ok"
            ? "text-ok-ink"
            : tone === "bad"
              ? "text-bad-ink"
              : tone === "you"
                ? "text-you-ink"
                : tone === "agent"
                  ? "text-agent-ink"
                  : (tone ?? "")
        }`}
      >
        {value}
      </b>
    </div>
  );
}

/** The detail of one line of the journal: an agent's step, a command of a developer, or a decision. */
function JournalDetail({
  row,
  onClose,
  onTerminal,
  onNew,
  embedded = false,
}: {
  row: JournalRow;
  onClose: () => void;
  onTerminal: (id: string) => void;
  onNew: (b: OpenTerminalBody) => void;
  embedded?: boolean;
}) {
  const studio = useStudio();
  const hub = useTerminals();
  const d = (row.detail ?? {}) as Record<string, string | number>;
  const str = (k: string) => String(d[k] ?? "");
  const num = (k: string) => Number(d[k] ?? 0);
  const open = row.terminal ? hub.list().some((t) => t.id === row.terminal) : false;
  const copy = () => {
    void navigator.clipboard?.writeText(row.command).then(
      () => studio.toast("ok", t("ui.command.copied")),
      () => studio.toast("error", t("ui.could.not.copy")),
    );
  };
  const place = row.projectName || (row.project ? "" : t("ui.home.folder.2"));
  let kind: string,
    title: string,
    facts: ReactNode,
    note: ReactNode = null,
    actions: ReactNode;
  if (row.who === "agent") {
    const failed = row.result === "failed";
    kind = row.origin === "suite" ? t("ui.agent.tests") : t("ui.agent.step.2");
    title = row.command;
    const rule = ruleLabel(str("rule"));
    facts = (
      <>
        <Fact
          label={t("ui.result")}
          value={
            <>
              <i className={jdDotClassName(failed ? "text-bad-ink" : "text-ok-ink")} />
              {failed ? t("ui.failed.3") : t("ui.done.6")}
            </>
          }
          tone={failed ? "bad" : "ok"}
        />
        <Fact label={t("ui.started.2")} value={fullTime(str("started"))} mono />
        <Fact label={t("ui.took")} value={duration(row.seconds)} mono />
        {row.name && (
          <Fact
            label={t("ui.model")}
            value={`${row.name.charAt(0).toUpperCase()}${row.name.slice(1)}${rule ? ` · ${rule}` : ""}`}
          />
        )}
        {row.cost ? <Fact label={t("ui.cost.2")} value={money(row.cost)} mono /> : null}
        {num("tokensIn") + num("tokensOut") > 0 && (
          <Fact
            label={t("ui.tokens.2")}
            value={t("ui.in.out.2", { in: thousand(num("tokensIn")), out: thousand(num("tokensOut")) })}
            mono
          />
        )}
        {num("cacheRead") > 0 && <Fact label={t("ui.cache.read")} value={thousand(num("cacheRead"))} mono />}
        {num("attempt") > 1 && <Fact label={t("ui.attempt")} value={String(num("attempt"))} mono />}
        {num("repairs") > 0 && <Fact label={t("ui.fix.rounds")} value={String(num("repairs"))} mono />}
      </>
    );
    if (failed && str("error")) note = <pre className={jdErrorClassName()}>{str("error")}</pre>;
    actions =
      row.card && row.project ? (
        <>
          <Link to={href.card(row.project, row.card)} className={actionButtonClassName({ variant: "primary" })}>
            {t("ui.open.card")}
          </Link>
          <Link to={href.live(row.project, row.card)} className={actionButtonClassName()}>
            {t("ui.see.the.run")}
          </Link>
        </>
      ) : null;
  } else if (row.origin === "decision") {
    kind = t("ui.decision");
    title = row.command;
    facts = (
      <>
        <Fact label={t("ui.who")} value={row.name || "—"} />
        <Fact label={t("ui.when")} value={fullTime(row.ts)} mono />
        {str("artifact") && <Fact label={t("ui.artifact")} value={str("artifact")} mono />}
        {str("verdict") && <Fact label={t("ui.verdict")} value={str("verdict")} />}
        {str("environment") && <Fact label={t("ui.environment")} value={str("environment")} />}
      </>
    );
    if (str("note")) note = <p className={jdNoteClassName()}>{str("note")}</p>;
    actions =
      row.card && row.project ? (
        <Link to={href.card(row.project, row.card)} className={actionButtonClassName({ variant: "primary" })}>
          {t("ui.open.card")}
        </Link>
      ) : null;
  } else {
    kind = t("ui.your.command");
    title = row.command;
    facts = (
      <>
        <Fact label={t("ui.when")} value={fullTime(row.ts)} mono />
        <Fact label={t("ui.who")} value={row.name || t("ui.you")} />
        <Fact label={t("ui.where")} value={<span title={row.where}>{shortPath(row.where)}</span>} mono />
        {row.terminal && (
          <Fact
            label={t("ui.terminal")}
            value={`term-${row.terminal} · ${open ? t("ui.open.4") : t("ui.ended.3")}`}
            tone={open ? "ok" : undefined}
          />
        )}
        {row.card && <Fact label={t("ui.card.2")} value={`#${row.card}`} />}
      </>
    );
    note = <p className={jdNoteClassName()}>{t("ui.the.journal.keeps.what.you.typed")}</p>;
    const again: OpenTerminalBody = row.project
      ? row.card
        ? { project: row.project, where: "card", card: row.card }
        : { project: row.project, where: "project" }
      : { where: "home" };
    actions = (
      <>
        {open ? (
          <button
            type="button"
            className={actionButtonClassName({ variant: "primary" })}
            onClick={() => onTerminal(row.terminal)}
          >
            <DsIcon name="term" size={16} />
            {t("ui.go.to.the.terminal")}
          </button>
        ) : (
          <button
            type="button"
            className={actionButtonClassName({ variant: "primary" })}
            onClick={() => onNew(again)}
            data-hint={t("ui.new.terminal")}
            data-hint-sub={t("ui.in.the.same.folder.as.this")}
          >
            <DsIcon name="plus" size={16} />
            {t("ui.new.terminal")}
          </button>
        )}
        <button type="button" className={actionButtonClassName()} onClick={copy}>
          <DsIcon name="copy" size={16} />
          {t("ui.copy.command")}
        </button>
      </>
    );
  }
  const body = (
    <>
      {!embedded && (
        <div className={jdHeadClassName()}>
          <b>{t("ui.detail")}</b>
          <span className="ml-auto" />
          <BarButton icon="x" label={t("ui.close.the.detail")} onClick={onClose} />
        </div>
      )}
      <div className={jdTitleClassName()}>
        <span
          className={jdKindClassName(
            row.who === "agent" ? "agent" : row.origin === "decision" ? "decision" : "developer",
          )}
        >
          {kind}
        </span>
        <b className="font-mono">{title}</b>
        <span className="text-faint">{[row.card && `#${row.card}`, place].filter(Boolean).join(" · ")}</span>
      </div>
      <div className={jdFactsClassName()}>{facts}</div>
      {note}
      <span className="ml-auto" />
      {actions && <div className={jdActionsClassName()}>{actions}</div>}
    </>
  );
  if (embedded) return <div className="journal-detail-embedded flex flex-col gap-3 px-1 pb-2">{body}</div>;
  return (
    <aside className={journalDetailClassName()} aria-label={t("ui.detail")}>
      {body}
    </aside>
  );
}

function origin(r: JournalRow) {
  if (r.origin === "terminal") return t("ui.you.in.the.terminal");
  if (r.origin === "decision") return t("ui.decision.2");
  if (r.origin === "skill") return t("ui.agent.step");
  if (r.origin === "suite") return t("ui.tests.2");
  return r.origin;
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1]![0] : "")).toUpperCase();
}
