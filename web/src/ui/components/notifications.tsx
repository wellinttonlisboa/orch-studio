import { useEffect, useMemo, useRef, useState } from "react";
import { t as tr } from "../i18n/index.ts";
import { pendingDecision } from "../../domain/card.ts";
import type { Project } from "../../domain/project.ts";
import { useBoard, useProjects, useSummariesMap } from "../context.tsx";
import { useChromeStore } from "../chrome-store.ts";
import { Icon } from "../icons.tsx";
import { href, navigate } from "../router/index.ts";

const CLEARED_KEY = "orch:notifications:cleared";

interface Notice {
  key: string;
  title: string;
  code?: string;
  text: string;
  tone: "you" | "bad";
  to: string;
}

function readCleared(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CLEARED_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/**
 * The bell: what waits for the developer — the decisions of this project's cards or, on Projects, of every project.
 * "Limpar tudo" hides what is there now; a new decision (another card or another step) shows up again.
 */
export function Notifications({ project }: { project: Project | null }) {
  const projects = useProjects();
  const summaries = useSummariesMap(projects.map((p) => p.id));
  const { board } = useBoard(project?.id);
  const routeOpen = useChromeStore((s) => s.notificationsOpen);
  const setRouteOpen = useChromeStore((s) => s.setNotificationsOpen);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (routeOpen) setOpen(true);
  }, [routeOpen]);
  const close = () => {
    setOpen(false);
    setRouteOpen(false);
  };
  const [cleared, setCleared] = useState<string[]>(readCleared);
  const box = useRef<HTMLDivElement>(null);

  const notices = useMemo<Notice[]>(() => {
    if (project) {
      return board.flatMap((c) => {
        const d = pendingDecision(c);
        if (!d) return [];
        return [
          {
            key: `${project.id}/${c.id}/${c.phase}/${d.kind}`,
            title: c.title,
            code: c.id,
            text: tr(d.reason, d.vars),
            tone: d.kind === "blocked" ? ("bad" as const) : ("you" as const),
            to: href.card(project.id, c.id),
          },
        ];
      });
    }
    return projects.flatMap((p) => {
      const n = summaries[p.id]?.waiting ?? 0;
      return n
        ? [
            {
              key: `${p.id}/waiting/${n}`,
              title: p.name,
              text: tr("{n} decisão(ões) esperando você", { n }),
              tone: "you" as const,
              to: href.home(p.id),
            },
          ]
        : [];
    });
  }, [project, board, projects, summaries]);
  const visible = notices.filter((n) => !cleared.includes(n.key));

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const clearAll = () => {
    // keep only the keys that still exist, so the list does not grow forever
    const next = [
      ...new Set([...cleared.filter((k) => notices.some((n) => n.key === k)), ...visible.map((n) => n.key)]),
    ];
    setCleared(next);
    try {
      localStorage.setItem(CLEARED_KEY, JSON.stringify(next));
    } catch {
      /* per browser only */
    }
  };
  const sub = visible.length ? tr("{n} decisão(ões) esperando você", { n: visible.length }) : tr("Nada esperando você");

  return (
    <div className="notif" ref={box}>
      <button
        type="button"
        className={`top-round ${open ? "on" : ""}`}
        aria-label={tr("Notificações")}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-hint={open ? undefined : tr("Notificações")}
        data-hint-sub={open ? undefined : sub}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Icon name="bell" size={18} />
        {visible.length > 0 && <span className="top-dot" />}
      </button>
      {open && (
        <div className="notif-pop" role="dialog" aria-label={tr("Notificações")}>
          <div className="notif-head">
            <span>{tr("Notificações")}</span>
            <button
              type="button"
              className="notif-clear"
              disabled={!visible.length}
              onClick={clearAll}
              data-hint={tr("Limpar tudo")}
              data-hint-sub={tr("Esconde as de agora; uma decisão nova aparece de novo")}
            >
              {tr("Limpar tudo")}
            </button>
          </div>
          {visible.length ? (
            <ul className="notif-list">
              {visible.map((n) => (
                <li key={n.key}>
                  <button
                    type="button"
                    className="notif-item"
                    onClick={() => {
                      close();
                      navigate(n.to);
                    }}
                  >
                    <span className={`notif-mark ${n.tone}`}>
                      <Icon name={n.tone === "bad" ? "alert" : "bell"} size={14} />
                    </span>
                    <span className="notif-body">
                      <span className="notif-title">
                        {n.code && <span className="mono">{n.code}</span>}
                        {n.title}
                      </span>
                      <span className="notif-text">{n.text}</span>
                    </span>
                    <Icon name="chevron" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="notif-empty">
              <span className="notif-empty-icon">
                <Icon name="bell" size={18} />
              </span>
              <strong>{tr("Tudo tranquilo")}</strong>
              <span>{tr("Nenhuma decisão esperando você.")}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
