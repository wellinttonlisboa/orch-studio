// "New": the two ways to start work in a project, a card (the whole flow) or a session (a change without a card).
// On Home it is a split button (Novo repeats the last choice; the arrow opens the menu); the side bar's + opens the
// same menu. C and S start one from anywhere in the project when no text field has the focus.
import { t as tr } from "../i18n/index.ts";
import { useEffect, useRef, useState } from "react";
import { RailTip } from "./rail-tip.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { workBlock } from "../../domain/health.ts";
import { useStudioState } from "../context.tsx";
import { href, navigate } from "../router.tsx";
import { SplitButton } from "./split-button.tsx";

export type NewKind = "card" | "session";
const LAST = "orch-studio-new";

function lastKind(): NewKind {
  try {
    return localStorage.getItem(LAST) === "session" ? "session" : "card";
  } catch {
    return "card";
  }
}

export function startNew(pid: string, kind: NewKind): void {
  try {
    localStorage.setItem(LAST, kind);
  } catch {
    /* storage may be off: only the default is lost */
  }
  navigate(kind === "card" ? href.newCard(pid) : href.sessions(pid, "new"));
}

const OPTIONS: { kind: NewKind; icon: IconName; title: string; short: string; text: string; key: string }[] = [
  {
    kind: "card",
    icon: "card",
    title: "Card",
    short: "Feature, bug ou hotfix",
    key: "C",
    text: "Feature, bug ou hotfix. Passa pelo fluxo: refinamento, planejamento, implementação, revisão e release, com as suas aprovações.",
  },
  {
    kind: "session",
    icon: "chat",
    title: "Sessão",
    short: "Ajuste ou refatoração sem card",
    key: "S",
    text: "Mudança pontual ou refatoração conversando com o agente. Sem card, com rastreio e commit aprovado por você.",
  },
];

/** Why nothing new may start in the project now (a pending item, or the project's context), or null. */
export function useWorkBlock(pid: string | null): string | null {
  const health = useStudioState((s) => (pid ? s.health[pid] : undefined));
  const check = workBlock(health);
  if (!check) return null;
  return check.key === "context"
    ? tr("Analise o projeto antes: sem o contexto, cards e sessões não começam")
    : tr("Resolva as pendências da saúde do projeto antes");
}

function useClose(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open, close]);
  return box;
}

function Options({ pid, compact, done }: { pid: string; compact?: boolean; done: () => void }) {
  const blocked = useWorkBlock(pid);
  return (
    <>
      {compact && <span className="menu-label">{tr("Novo")}</span>}
      {blocked && (
        <span className="menu-block">
          <Icon name="lock" size={12} />
          {blocked}
        </span>
      )}
      {OPTIONS.map((o) => (
        <button
          key={o.kind}
          type="button"
          role="menuitem"
          className={`new-option ${compact ? "compact" : ""}`}
          disabled={!!blocked}
          onClick={() => {
            done();
            startNew(pid, o.kind);
          }}
        >
          <span className={`new-icon ${o.kind}`} aria-hidden="true">
            <Icon name={o.icon} size={compact ? 14 : 15} />
          </span>
          <span className="col" style={{ gap: compact ? 1 : 3, flex: 1, minWidth: 0 }}>
            <span className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
              <b>{tr(o.title)}</b>
              {!compact && <kbd className="new-key">{o.key}</kbd>}
            </span>
            <span className="muted new-text">{tr(compact ? o.short : o.text)}</span>
          </span>
          {compact && <kbd className="new-key">{o.key}</kbd>}
        </button>
      ))}
    </>
  );
}

/** Home's split button: Novo starts what was started last; the arrow lets you choose. */
export function NewButton({ pid }: { pid: string }) {
  const last = lastKind();
  const blocked = useWorkBlock(pid);
  return (
    <SplitButton
      icon="plus"
      label={tr("Novo")}
      onClick={() => startNew(pid, last)}
      disabled={!!blocked}
      hint={last === "card" ? tr("Novo card") : tr("Nova sessão")}
      hintSub={blocked ?? undefined}
      menuLabel={tr("Escolher o que criar")}
      menuClassName="new-menu"
      menuStyle={{ right: 0, left: "auto", width: 380 }}
      menu={(close) => (
        <>
          <Options pid={pid} done={close} />
          <div className="menu-sep" />
          <span className="faint" style={{ padding: "4px 10px 6px", fontSize: 12 }}>
            {tr("Clicar em Novo cria o mesmo que da última vez ({kind}).", {
              kind: tr(last === "card" ? "card" : "sessão"),
            })}
          </span>
        </>
      )}
    />
  );
}

/** The side bar's +: the same menu, beside the icon. */
export function NewRailButton({ pid, on }: { pid: string; on: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useClose(open, () => setOpen(false));
  return (
    <div className="menu-anchor" ref={box}>
      <button
        type="button"
        className={`rail-btn ${on || open ? "on" : ""}`}
        aria-label={tr("Novo")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="nav-new" size={21} stroke={1.6} />
        <RailTip label={tr("Novo")} sub={tr("Card ou sessão com o agente")} />
      </button>
      {open && (
        <div className="menu new-menu rail-menu" role="menu">
          <Options pid={pid} compact done={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

/** C and S start a card or a session from anywhere in the project, unless the developer is typing. */
export function useNewShortcuts(pid: string | null): void {
  const blocked = useWorkBlock(pid);
  useEffect(() => {
    if (!pid || blocked) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (document.querySelector("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "c" || k === "s") {
        e.preventDefault();
        startNew(pid, k === "c" ? "card" : "session");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pid, blocked]);
}
