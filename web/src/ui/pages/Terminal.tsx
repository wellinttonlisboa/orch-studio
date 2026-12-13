import { money, t } from "../i18n/index.ts";
import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { keyBytes, type JournalRow, type Line, type TerminalInfo } from "../../domain/terminal.ts";
import type { CardSummary } from "../../domain/card.ts";
import type { OpenTerminal as OpenTerminalBody } from "../../application/terminals.ts";
import { useProjects, useStudio } from "../context.tsx";
import { Empty } from "../components/common.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { href, Link, navigate } from "../router/index.ts";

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

  return (
    <div className="page term-page">
      <div className="term-head">
        <div className="col" style={{ gap: 2, flex: 1 }}>
          <h1>{t("ui.terminal")}</h1>
          <span className="muted">
            {t(
              "ui.shells.in.your.home.folder.projects",
            )}
          </span>
        </div>
        {journal ? (
          <button
            type="button"
            className="btn"
            onClick={() => toTerminals()}
            data-hint={t("ui.terminals.2")}
            data-hint-sub={t("ui.back.to.the.open.terminals")}
          >
            <Icon name="terminal" size={15} />
            {t("ui.terminals.2")}
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() => toJournal()}
            data-hint={t("ui.journal")}
            data-hint-sub={t("ui.what.you.ran.in.the.terminals")}
          >
            <Icon name="journal" size={15} />
            {t("ui.journal")}
          </button>
        )}
        <button
          type="button"
          className="btn primary glow"
          onClick={() => setPicking(true)}
          data-hint={t("ui.new.terminal")}
          data-hint-sub={t("ui.in.your.home.folder.a.project")}
        >
          <Icon name="plus" size={16} stroke={2.2} />
          {t("ui.new.terminal")}
        </button>
      </div>

      {!hub.available ? (
        <div className="card">
          <Empty
            icon="terminal"
            title={t("ui.the.terminal.needs.macos.or.linux")}
            text={t("ui.on.windows.use.the.system.terminal")}
          />
        </div>
      ) : journal ? (
        <section className="term-area journal-area" aria-label={t("ui.journal")}>
          <div className="term-panel">
            <JournalView
              term={term}
              onClose={() => toTerminals()}
              onFilterTerm={(t) => navigate(href.terminal({ journal: true, term: t ?? undefined }), true)}
              onTerminal={(id) => toTerminals(id)}
              onNew={(b) => void open(b)}
            />
          </div>
        </section>
      ) : (
        <section className="term-area" aria-label={t("ui.terminals.2")}>
          <div className="term-tabs" role="tablist" aria-label={t("ui.open.terminals")}>
            {list.map((term) => (
              <div
                key={term.id}
                role="tab"
                aria-selected={showing === term.id}
                className={`term-tab ${showing === term.id ? "on" : ""}`}
                onClick={() => setActive(term.id)}
                onAuxClick={(e) => {
                  if (e.button === 1) ask(term);
                }}
              >
                {hub.running(term.id) && term.title.startsWith("Claude") && <span className="term-live" />}
                <Icon name={kindIcon(term)} size={13} />
                <span className="term-tab-title" title={term.cwd}>
                  {term.title}
                </span>
                {!hub.running(term.id) && <span className="term-ended">{t("ui.ended.3")}</span>}
                <button
                  type="button"
                  className="term-x"
                  aria-label={t("ui.close.4", { name: term.title })}
                  onClick={(e) => {
                    e.stopPropagation();
                    ask(term);
                  }}
                >
                  <Icon name="close" size={11} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="term-plus"
              aria-label={t("ui.new.terminal")}
              data-hint={t("ui.new.terminal")}
              data-hint-sub={t("ui.in.your.home.folder.a.project")}
              onClick={() => setPicking(true)}
            >
              <Icon name="plus" size={15} />
            </button>
          </div>
          <div className="term-panel">
            {current ? (
              <>
                <div className="term-bar">
                  <span className="faint">{nameOf(current.project)}</span>
                  <span className="term-kind">
                    <Icon name={kindIcon(current)} size={13} />
                  </span>
                  <b className="term-cwd" title={current.cwd}>
                    {shortPath(current.cwd)}
                  </b>
                  {current.card && current.project && (
                    <Link to={href.card(current.project, current.card)} className="chip">
                      #{current.card}
                    </Link>
                  )}
                  <span className="spacer" />
                  <BarButton
                    icon="stop"
                    label={t("ui.stop.the.command.ctrl.c")}
                    onClick={() => hub.interrupt(current.id)}
                    disabled={!hub.running(current.id)}
                  />
                  <BarButton icon="plus" label={t("ui.new.terminal.in.this.folder")} onClick={() => void again(current)} />
                  <BarButton
                    icon="split"
                    label={split ? t("ui.unsplit") : t("ui.split.side.by.side")}
                    on={!!split}
                    onClick={() => setSplit(split ? null : (list.find((t) => t.id !== current.id)?.id ?? null))}
                    disabled={!split && list.length < 2}
                  />
                  <BarButton
                    icon="journal"
                    label={t("ui.this.terminal.s.journal")}
                    onClick={() => toJournal(current.id)}
                  />
                  <span className="term-sep" />
                  <BarButton icon="close" label={t("ui.close.the.terminal.2")} onClick={() => ask(current)} />
                </div>
                <div className={`term-body ${split ? "split" : ""}`}>
                  <TerminalView
                    key={current.id}
                    id={current.id}
                    focus
                    onSize={(sz) => {
                      size.current = sz;
                    }}
                  />
                  {split && split !== current.id && list.some((t) => t.id === split) && (
                    <div className="term-second">
                      <div className="term-second-bar">
                        <select
                          className="select"
                          value={split}
                          aria-label={t("ui.terminal.beside")}
                          onChange={(e) => setSplit(e.target.value)}
                        >
                          {list
                            .filter((t) => t.id !== current.id)
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.title}
                              </option>
                            ))}
                        </select>
                      </div>
                      <TerminalView key={split} id={split} />
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="term-empty">
                <Empty
                  icon="terminal"
                  title={t("ui.no.terminal.open")}
                  text={t("ui.open.a.shell.in.your.home")}
                  action={
                    <button className="btn primary" onClick={() => setPicking(true)}>
                      <Icon name="plus" size={16} stroke={2.2} />
                      {t("ui.new.terminal")}
                    </button>
                  }
                />
              </div>
            )}
          </div>
        </section>
      )}
      {picking && <OpenTerminal onPick={open} onClose={() => setPicking(false)} />}
      {closing && (
        <Dialog
          title={t("ui.close.the.terminal")}
          icon={<Icon name="terminal" />}
          onClose={() => setClosing(null)}
          footer={
            <>
              <button className="btn ghost spacer" onClick={() => setClosing(null)}>
                {t("ui.cancel")}
              </button>
              <button className="btn danger" onClick={() => void close(closing)}>
                {t("ui.terminate.and.close")}
              </button>
            </>
          }
        >
          <p className="muted" style={{ margin: 0 }}>
            {t("ui.closing.ends.the.shell.and.whatever")}
          </p>
          <span className="mono faint" style={{ fontSize: 12.5 }}>
            {shortPath(closing.cwd)} · {closing.title}
          </span>
        </Dialog>
      )}
    </div>
  );
}

function BarButton({
  icon,
  label,
  onClick,
  disabled,
  on,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  on?: boolean;
}) {
  return (
    <button
      type="button"
      className={`term-btn ${on ? "on" : ""}`}
      aria-label={label}
      data-hint={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={15} />
    </button>
  );
}

function kindIcon(t: TerminalInfo): IconName {
  if (t.title.startsWith("Claude")) return "sparkle";
  if (t.kind === "home") return "home";
  if (t.kind === "card") return "card";
  return "terminal";
}

function shortPath(path: string) {
  const home = path.match(/^\/(Users|home)\/[^/]+/)?.[0];
  return home ? `~${path.slice(home.length)}` : path;
}

/** One terminal: the screen, the keyboard and the size (in characters) of the space it has. */
function TerminalView({
  id,
  focus = false,
  onSize,
}: {
  id: string;
  focus?: boolean;
  onSize?: (s: { cols: number; rows: number }) => void;
}) {
  const hub = useTerminals();
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const stick = useRef(true);
  const screen = hub.screen(id);

  useEffect(() => {
    if (focus) box.current?.focus();
  }, [focus, id]);
  useLayoutEffect(() => {
    const el = box.current,
      ch = probe.current;
    if (!el || !ch) return;
    const fit = () => {
      const w = ch.getBoundingClientRect().width / 10 || 7.8,
        h = ch.getBoundingClientRect().height || 18;
      const cols = Math.max(20, Math.floor((el.clientWidth - 28) / w)),
        rows = Math.max(5, Math.floor((el.clientHeight - 20) / h));
      hub.resize(id, cols, rows);
      onSize?.({ cols, rows });
    };
    fit();
    const ro = new ResizeObserver(fit);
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
      <div className="term-screen" ref={box}>
        <span ref={probe} className="term-probe">
          MMMMMMMMMM
        </span>
      </div>
    );
  const lines = screen.lines.slice(-1500);
  const first = screen.lines.length - lines.length;
  const cursorAt = screen.offset + screen.row - first;
  return (
    <div
      className="term-screen"
      ref={box}
      tabIndex={0}
      role="textbox"
      aria-label={t("ui.terminal")}
      aria-multiline="true"
      onKeyDown={key}
      onPaste={(e) => {
        e.preventDefault();
        hub.send(id, e.clipboardData.getData("text").replace(/\r?\n/g, "\r"));
      }}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
    >
      <span ref={probe} className="term-probe" aria-hidden="true">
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
    <div className="term-line">
      {parts.map((p, i) => (
        <span key={i} className={p.cursor ? "term-cursor" : undefined} style={styleOf(p.style)}>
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
function OpenTerminal({ onPick, onClose }: { onPick: (b: OpenTerminalBody) => void; onClose: () => void }) {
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

  type Item = { icon: IconName; title: string; hint: string; group: string; pick: () => void };
  let items: Item[];
  if (stage?.kind === "card") {
    items = (cards ?? [])
      .filter((c) => c.situation !== "done")
      .map((c) => ({
        icon: "card" as IconName,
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
      icon: "folder" as IconName,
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
        icon: "folder" as IconName,
        title: p.name,
        hint: shortPath(p.path) + (p.initialized ? "" : ` · ${t("ui.not.started.yet.2")}`),
        group: t("ui.projects"),
        pick: () => onPick({ project: p.id, where: "project" }),
      })),
      ...(projects.length
        ? [
            {
              icon: "card" as IconName,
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
              icon: "sparkle" as IconName,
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
              icon: "sparkle" as IconName,
              title: t("ui.claude.code.with.a.card"),
              hint: t("ui.claude.at.the.root.tagged.with"),
              group: t("ui.with.the.agent"),
              pick: () => askProject("claude-card"),
            },
            {
              icon: "pulse" as IconName,
              title: "orch doctor",
              hint: t("ui.checks.the.machine.and.the.project"),
              group: t("ui.orch.commands"),
              pick: () => askProject("doctor"),
            },
            {
              icon: "refresh" as IconName,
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
          <Icon name="search" size={15} />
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
                  <span className="term-pick-icon">
                    <Icon name={item.icon} size={14} />
                  </span>
                  <span className="col" style={{ minWidth: 0, flex: 1, lineHeight: 1.35, textAlign: "left" }}>
                    <b>{item.title}</b>
                    <span className="faint" style={{ fontSize: 12 }}>
                      {item.hint}
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
          {stage?.kind === "card" && cards === null && (
            <div className="faint" style={{ padding: 14 }}>
              <Icon name="spinner" size={13} className="spin" /> {t("ui.loading")}
            </div>
          )}
          {!shown.length && !(stage?.kind === "card" && cards === null) && (
            <div className="faint" style={{ padding: 14 }}>
              {stage?.kind === "card" ? t("ui.no.open.card") : t("ui.nothing.found")}
            </div>
          )}
        </div>
        <div className="cmd-pal-foot">
          <span className="kbd">↑↓</span> {t("ui.move")} <span className="kbd">↵</span> {t("ui.open.2")}{" "}
          <span className="kbd">esc</span> {stage ? t("ui.back.2") : t("ui.close.3")}
        </div>
      </div>
    </div>
  );
}

/** Everything developers ran in the terminals and what the agents ran for the cards, of every project, newest first. */
function JournalView({
  term,
  onClose,
  onFilterTerm,
  onTerminal,
  onNew,
}: {
  term: string | null;
  onClose: () => void;
  onFilterTerm: (term: string | null) => void;
  onTerminal: (id: string) => void;
  onNew: (b: OpenTerminalBody) => void;
}) {
  const studio = useStudio();
  const [rows, setRows] = useState<JournalRow[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [project, setProject] = useState("");
  const [card, setCard] = useState("");
  const [who, setWho] = useState("");
  useEffect(() => {
    let live = true;
    const load = () =>
      studio.api
        .journal(project || null)
        .then((r) => {
          if (live) setRows(r.rows);
        })
        .catch(() => {
          if (live) setRows([]);
        });
    void load();
    const timer = setInterval(load, 5000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [project, studio]);
  const projectsIn = useProjects();
  const cards = [...new Set((rows ?? []).map((r) => r.card).filter(Boolean))];
  const shown = (rows ?? []).filter(
    (r) => (!card || r.card === card) && (!who || r.who === who) && (!term || r.terminal === term),
  );
  useEffect(() => {
    // Esc closes the detail, then the journal
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".cmd-pal-overlay")) return;
      const typing = (e.target as HTMLElement | null)?.closest?.("input, select, textarea");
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
  return (
    <div className="journal">
      <div className="term-bar journal-bar">
        <button
          type="button"
          className="journal-back"
          onClick={onClose}
          data-hint={t("ui.back.to.the.terminals")}
          data-hint-sub="Esc"
        >
          <Icon name="back" size={14} />
          {t("ui.terminals.2")}
        </button>
        <span className="faint">/</span>
        <b>{t("ui.journal")}</b>
        {term && (
          <span className="chip journal-term">
            {`term-${term}`}
            <button
              type="button"
              aria-label={t("ui.show.every.terminal")}
              data-hint={t("ui.show.every.terminal")}
              onClick={() => onFilterTerm(null)}
            >
              <Icon name="close" size={11} />
            </button>
          </span>
        )}
        <span className="spacer" />
        <label className="pill-select sm">
          <span className="sr-only">{t("ui.project.3")}</span>
          <select
            value={project}
            onChange={(e) => {
              setProject(e.target.value);
              setCard("");
              setRows(null);
            }}
          >
            <option value="">{t("ui.all.projects")}</option>
            {projectsIn.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Icon name="down" size={13} />
        </label>
        <label className="pill-select sm">
          <span className="sr-only">{t("ui.card.2")}</span>
          <select value={card} onChange={(e) => setCard(e.target.value)}>
            <option value="">{t("ui.all.cards")}</option>
            {cards.map((c) => (
              <option key={c} value={c}>
                #{c}
              </option>
            ))}
          </select>
          <Icon name="down" size={13} />
        </label>
        <label className="pill-select sm">
          <span className="sr-only">{t("ui.who")}</span>
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">{t("ui.developers.and.agents")}</option>
            <option value="developer">{t("ui.developers")}</option>
            <option value="agent">{t("ui.agents.2")}</option>
          </select>
          <Icon name="down" size={13} />
        </label>
        <span className="faint" style={{ fontSize: 12 }}>
          {t("ui.newest.first")}
        </span>
        <span className="term-sep" />
        <BarButton icon="close" label={t("ui.close.the.journal")} onClick={onClose} />
      </div>
      <div className="journal-body">
        <div className="journal-table" role="table" aria-label={t("ui.journal")}>
          <div className="journal-row head" role="row">
            <span role="columnheader">{t("ui.when")}</span>
            <span role="columnheader">{t("ui.who")}</span>
            <span role="columnheader">{t("ui.command")}</span>
            <span role="columnheader">{t("ui.result")}</span>
            <span role="columnheader">{t("ui.card.and.project")}</span>
            <span role="columnheader">{t("ui.origin")}</span>
          </div>
          {rows === null ? (
            <div className="faint" style={{ padding: 16 }}>
              <Icon name="spinner" size={13} className="spin" /> {t("ui.loading")}
            </div>
          ) : !shown.length ? (
            <div className="faint" style={{ padding: 16 }}>
              {t(
                "ui.nothing.in.the.journal.yet.commands",
              )}
            </div>
          ) : (
            shown.map((r, i) => (
              <div
                key={i}
                className={`journal-row jrow-pick ${picked === rowKey(r) ? "on" : ""}`}
                role="row"
                tabIndex={0}
                aria-selected={picked === rowKey(r)}
                onClick={() => setPicked(picked === rowKey(r) ? null : rowKey(r))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setPicked(picked === rowKey(r) ? null : rowKey(r));
                  } else if (e.key === "Escape") setPicked(null);
                }}
              >
                <span role="cell" className="mono">
                  {when(r.ts)}
                </span>
                <span role="cell" className="row" style={{ gap: 8, flexWrap: "nowrap", minWidth: 0 }}>
                  <span className={`journal-who ${r.who}`}>{r.who === "agent" ? "AG" : initialsOf(r.name)}</span>
                  <span className="ellipsis">
                    {r.who === "agent" ? t("ui.agent", { model: r.name || "—" }) : r.name || t("ui.you")}
                  </span>
                </span>
                <span role="cell" className="col" style={{ minWidth: 0 }}>
                  <b className="mono ellipsis" style={{ fontSize: 12.5 }}>
                    {r.command}
                  </b>
                  <span className="mono faint ellipsis" style={{ fontSize: 11.5 }}>
                    {[shortPath(r.where), r.terminal && `term-${r.terminal}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span role="cell" className="col" style={{ gap: 2 }}>
                  <span className={`journal-result ${r.result}`}>{resultLabel(r)}</span>
                  {r.seconds !== null && (
                    <span className="mono faint" style={{ fontSize: 11.5 }}>
                      {r.seconds} s{r.cost ? ` · ${money(r.cost)}` : ""}
                    </span>
                  )}
                </span>
                <span role="cell" className="col" style={{ minWidth: 0 }}>
                  {r.card && r.project ? (
                    <Link to={href.card(r.project, r.card)} className="you-ink" onClick={(e) => e.stopPropagation()}>
                      #{r.card}
                    </Link>
                  ) : (
                    <span className="faint">—</span>
                  )}
                  <span className="faint ellipsis" style={{ fontSize: 11.5 }}>
                    {r.projectName || (r.project ? "" : t("ui.home.folder.2"))}
                  </span>
                </span>
                <span role="cell" className="muted" style={{ fontSize: 12.5 }}>
                  {origin(r)}
                </span>
              </div>
            ))
          )}
        </div>
        {(() => {
          const row = picked ? shown.find((r) => rowKey(r) === picked) : null;
          return row ? (
            <JournalDetail row={row} onClose={() => setPicked(null)} onTerminal={onTerminal} onNew={onNew} />
          ) : null;
        })()}
      </div>
      <div className="journal-foot faint">
        {t("ui.row.s.click.a.row.to", { n: shown.length })}
      </div>
    </div>
  );
}

const rowKey = (r: JournalRow) => `${r.ts}|${r.origin}|${r.terminal}|${r.card}|${r.command}`;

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
    <div className="jd-fact">
      <span>{label}</span>
      <b className={`${mono ? "mono" : ""} ${tone ?? ""}`}>{value}</b>
    </div>
  );
}

/** The detail of one line of the journal: an agent's step, a command of a developer, or a decision. */
function JournalDetail({
  row,
  onClose,
  onTerminal,
  onNew,
}: {
  row: JournalRow;
  onClose: () => void;
  onTerminal: (id: string) => void;
  onNew: (b: OpenTerminalBody) => void;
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
              <i className={`jd-dot ${failed ? "bad" : "ok"}`} />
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
    if (failed && str("error")) note = <pre className="jd-error">{str("error")}</pre>;
    actions =
      row.card && row.project ? (
        <>
          <Link to={href.card(row.project, row.card)} className="btn primary">
            {t("ui.open.card")}
          </Link>
          <Link to={href.live(row.project, row.card)} className="btn">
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
    if (str("note")) note = <p className="jd-note">{str("note")}</p>;
    actions =
      row.card && row.project ? (
        <Link to={href.card(row.project, row.card)} className="btn primary">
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
    note = (
      <p className="jd-note">
        {t(
          "ui.the.journal.keeps.what.you.typed",
        )}
      </p>
    );
    const again: OpenTerminalBody = row.project
      ? row.card
        ? { project: row.project, where: "card", card: row.card }
        : { project: row.project, where: "project" }
      : { where: "home" };
    actions = (
      <>
        {open ? (
          <button type="button" className="btn primary" onClick={() => onTerminal(row.terminal)}>
            <Icon name="terminal" size={14} />
            {t("ui.go.to.the.terminal")}
          </button>
        ) : (
          <button
            type="button"
            className="btn primary"
            onClick={() => onNew(again)}
            data-hint={t("ui.new.terminal")}
            data-hint-sub={t("ui.in.the.same.folder.as.this")}
          >
            <Icon name="plus" size={14} stroke={2.2} />
            {t("ui.new.terminal")}
          </button>
        )}
        <button type="button" className="btn" onClick={copy}>
          <Icon name="copy" size={14} />
          {t("ui.copy.command")}
        </button>
      </>
    );
  }
  return (
    <aside className="journal-detail" aria-label={t("ui.detail")}>
      <div className="jd-head">
        <b>{t("ui.detail")}</b>
        <span className="spacer" />
        <BarButton icon="close" label={t("ui.close.the.detail")} onClick={onClose} />
      </div>
      <div className="jd-title">
        <span
          className={`jd-kind ${row.who === "agent" ? "agent" : row.origin === "decision" ? "decision" : "developer"}`}
        >
          {kind}
        </span>
        <b className="mono">{title}</b>
        <span className="faint">{[row.card && `#${row.card}`, place].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="jd-facts">{facts}</div>
      {note}
      <span className="spacer" />
      {actions && <div className="jd-actions">{actions}</div>}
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
