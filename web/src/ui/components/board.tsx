// The board's pieces: a tile per card (same size for every card) and the details panel its ⋯ button opens.
import { Stat } from "./kpi.tsx";
import { locale, money, t as tr } from "../i18n/index.ts";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  decisionLabel,
  pendingDecision,
  STEP_KEYS,
  STEP_LABEL,
  stepIndex,
  stepOfPhase,
  tileView,
  type CardSummary,
  type CardType,
  type Text,
  type Tone,
  testLevels,
  cardDir,
} from "../../domain/card.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { href, Link, navigate } from "../router/index.ts";

/** The four parts of the journey; the nine steps (STEP_KEYS) are drawn in these groups. */
export const STEP_GROUPS: { label: string; size: number }[] = [
  { label: "Definição", size: 1 },
  { label: "Planejamento", size: 3 },
  { label: "Construção", size: 4 },
  { label: "Entrega", size: 1 },
];

const TYPE_ICON: Record<CardType, IconName> = { feature: "sparkle", bug: "bug", hotfix: "bolt" };
const TONE_ICON: Record<Tone, IconName> = {
  you: "question",
  agent: "spinner",
  ready: "play",
  bad: "alert",
  homolog: "flask",
  ok: "check",
};

const say = (t: Text) => tr(t.id, t.vars);

export function relative(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const s = Math.round((then - now) / 1000);
  const fmt = new Intl.RelativeTimeFormat(locale(), { numeric: "auto", style: "short" });
  const abs = Math.abs(s);
  if (abs < 60) return fmt.format(Math.round(s), "second");
  if (abs < 3600) return fmt.format(Math.round(s / 60), "minute");
  if (abs < 86400) return fmt.format(Math.round(s / 3600), "hour");
  return fmt.format(Math.round(s / 86400), "day");
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(s % 60).padStart(2, "0")}s`;
}

function duration(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
  return tr("{n} dia(s)", { n: Math.floor(m / 1440) });
}

function useTicker(on: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

export function StepBar({ card, tone, tall }: { card: CardSummary; tone: Tone; tall?: boolean }) {
  const done = card.situation === "done";
  const at = stepIndex(card.phase);
  let i = 0;
  return (
    <div
      className={`stepbar ${tall ? "tall" : ""}`}
      aria-label={tr("{n} de {total} etapas", { n: at + 1, total: STEP_KEYS.length })}
    >
      {STEP_GROUPS.map((g) => (
        <span key={g.label} className="stepbar-group" style={{ flex: g.size }} title={tr(g.label)}>
          {Array.from({ length: g.size }, () => {
            const k = i++;
            const state = done || k < at ? "done" : k === at ? "now" : "";
            return (
              <span key={k} className={`stepbar-seg ${state} tone-${tone}`} title={tr(STEP_LABEL[STEP_KEYS[k]!])} />
            );
          })}
        </span>
      ))}
    </div>
  );
}

/** A column of a board (the Home's situations, a sprint's parts of the journey): the same head, background and empty line. */
export function BoardColumn({
  icon,
  color,
  title,
  count,
  empty,
  children,
}: {
  icon: IconName;
  color: string;
  title: string;
  count: number;
  empty: string;
  children: ReactNode;
}) {
  return (
    <div className="column">
      <div className="column-head">
        <span style={{ color, display: "grid" }}>
          <Icon name={icon} size={14} stroke={2} />
        </span>
        {title}
        <span className="faint" style={{ fontWeight: 400 }}>
          {count}
        </span>
      </div>
      {children}
      {!count && <span className="column-empty faint">{empty}</span>}
    </div>
  );
}

export function Tile({ pid, card, fresh }: { pid: string; card: CardSummary; fresh?: boolean }) {
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const view = tileView(card);
  useEffect(() => {
    if (fresh) box.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [fresh]);
  const decision = pendingDecision(card);
  const working = card.situation === "agent";
  const now = useTicker(working && !!card.live?.started);
  const to = working
    ? href.live(pid, card.id)
    : decision && decision.kind !== "blocked"
      ? href.card(pid, card.id, decision.screen)
      : href.card(pid, card.id);
  const f = card.facts;
  const when = working && card.live?.started ? clock(now - card.live.started * 1000) : relative(card.updatedAt);

  return (
    <div ref={box} className={`tile2 tone-${view.tone} ${view.attention ? "hot" : ""} ${fresh ? "fresh" : ""}`}>
      <div className="tile2-top">
        <span className={`type-mark ${card.type}`} title={card.type}>
          <Icon name={TYPE_ICON[card.type]} size={12} stroke={2.4} />
        </span>
        <span className="mono tile2-id">{card.id}</span>
        <span className="tile2-when">{when}</span>
        <button
          ref={more}
          type="button"
          className={`tile2-more ${open ? "on" : ""}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={tr("Mais informações de {id}", { id: card.id })}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name="more" size={15} stroke={3} />
        </button>
      </div>
      <Link to={to} className="tile2-title">
        {card.title}
      </Link>
      <StepBar card={card} tone={view.tone} />
      <div className="tile2-status">
        <span className="tile2-status-icon">
          <Icon
            name={TONE_ICON[view.tone]}
            size={13}
            stroke={2.2}
            className={view.tone === "agent" ? "spin" : undefined}
          />
        </span>
        <span className="tile2-status-text">{say(view.status)}</span>
      </div>
      <div className="tile2-metrics">
        <Metric
          icon="target"
          to={href.card(pid, card.id, "specify")}
          tip={
            f.criteria
              ? tr("{n} critério(s) de aceite: o que o card precisa entregar", { n: f.criteria })
              : tr("Critérios de aceite: saem do refinamento")
          }
        >
          {f.criteria || "—"}
        </Metric>
        <Metric
          icon="test"
          to={href.card(pid, card.id, "plan", "test-design")}
          tip={testsHint(f.tests)}
          tone={f.tests.failed ? "bad" : f.tests.total && f.tests.passed === f.tests.total ? "ok" : undefined}
        >
          {f.tests.total ? `${f.tests.passed}/${f.tests.total}` : "—"}
        </Metric>
        {f.findingsOpen > 0 && (
          <Metric icon="alert" tip={tr("achados abertos")} tone="you">
            {f.findingsOpen}
          </Metric>
        )}
        <Metric icon="coin" tip={tr("custo de IA")}>
          {money(card.cost)}
        </Metric>
        <span className="tile2-ctx" title={say(view.context)}>
          {say(view.context)}
        </span>
      </div>
      {open &&
        createPortal(
          <CardDetails pid={pid} card={card} anchor={more.current} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </div>
  );
}

function Metric({
  icon,
  tip,
  tone,
  to,
  children,
}: {
  icon: IconName;
  tip: string;
  tone?: string;
  to?: string;
  children: ReactNode;
}) {
  const body = (
    <>
      <Icon name={icon} size={12} stroke={2} />
      {children}
    </>
  );
  return to ? (
    <Link to={to} className={`metric link ${tone ?? ""}`} title={tip} aria-label={tip}>
      {body}
    </Link>
  ) : (
    <span className={`metric ${tone ?? ""}`} title={tip}>
      {body}
    </span>
  );
}

const LEVEL_NAME: Record<string, string> = {
  unit: "unitários",
  integration: "integração",
  e2e: "e2e",
  contract: "contrato",
  manual: "manuais",
  other: "outros",
};

/** "Tests: 3 of 12 passing · unit 3/8 · integration 0/4" for hints, so the numbers say what they count. */
function testsHint(t: CardSummary["facts"]["tests"]): string {
  if (!t.total) return tr("Testes: saem do plano de testes");
  const parts = testLevels(t.levels).map(
    ({ level, count }) => `${tr(LEVEL_NAME[level] ?? level)} ${count.passed}/${count.total}`,
  );
  return [tr("Testes: {p} de {n} passando", { p: t.passed, n: t.total }), ...parts].join(" · ");
}

/** "unit 3/8 · integration 0/4" */
function levelsLine(t: CardSummary["facts"]["tests"]): string {
  return testLevels(t.levels)
    .map(({ level, count }) => `${tr(LEVEL_NAME[level] ?? level)} ${count.passed}/${count.total}`)
    .join(" · ");
}

// ------------------------------------------------------------------------------------------- details

function situationText(card: CardSummary, now: number): string {
  switch (card.situation) {
    case "you":
      return tr("Espera você {when}", { when: relative(card.updatedAt, now) });
    case "agent":
      return card.live?.started
        ? tr("Agente trabalhando há {t}", { t: clock(now - card.live.started * 1000) })
        : tr("Agente trabalhando");
    case "blocked":
      return tr("Bloqueado");
    case "done":
      return tr("Entregue");
    default:
      return card.phase === "homolog" ? tr("Em homologação") : tr("Pronto para continuar");
  }
}

const SIZE_TEXT = {
  small: "só o card refinado e o plano",
  medium: "análise, plano de testes e prompts",
  large: "documentação completa, com ADR",
};

export function CardDetails({
  pid,
  card,
  anchor,
  onClose,
}: {
  pid: string;
  card: CardSummary;
  anchor: HTMLElement | null;
  onClose: () => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({ visibility: "hidden" });
  const view = tileView(card);
  const decision = pendingDecision(card);
  const f = card.facts;
  const now = useTicker(card.situation === "agent");
  const branch = `${card.type === "feature" ? "feature" : "fix"}/${card.id}`;

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor?.getBoundingClientRect(),
        p = panel.current?.getBoundingClientRect();
      if (!a || !p) return;
      const left = Math.min(Math.max(12, a.right - 30), window.innerWidth - p.width - 12);
      const top = Math.min(a.bottom + 8, window.innerHeight - p.height - 12);
      setPos({ left, top: Math.max(12, top) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor]);

  useEffect(() => {
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      // a dialog opened from the panel (move to another sprint) lives outside it: clicking there keeps the panel
      if (!panel.current?.contains(t) && !anchor?.contains(t) && !(t as Element).closest?.(".overlay")) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".overlay")) onClose();
    };
    const scroll = (e: Event) => {
      if (!panel.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".overlay")) onClose();
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", scroll, true);
    panel.current?.focus();
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [anchor, onClose]);

  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  let primary: { icon: IconName; label: string; act: () => void };
  if (card.situation === "agent")
    primary = { icon: "play", label: tr("Ver ao vivo"), act: () => go(href.live(pid, card.id)) };
  else if (decision && decision.kind !== "blocked")
    primary = {
      icon: TONE_ICON[view.tone],
      label: say(view.status),
      act: () => go(href.card(pid, card.id, decision.screen)),
    };
  else if (card.situation === "ready")
    primary = {
      icon: "play",
      label: tr("Continuar com os agentes"),
      act: () => {
        onClose();
        void studio.run(pid, card.id);
      },
    };
  else primary = { icon: "external", label: tr("Abrir o card"), act: () => go(href.card(pid, card.id)) };

  const first =
    f.questions.open > 0 || (card.phase === "specify" && f.questions.total > 0) ? (
      <Stat
        label={tr("Dúvidas")}
        value={`${f.questions.total - f.questions.open}/${f.questions.total}`}
        sub={tr("respondidas")}
        ring={{ done: f.questions.total - f.questions.open, total: f.questions.total }}
      />
    ) : f.tasksTotal ? (
      <Stat
        label={tr("Tasks")}
        value={`${f.tasksDone}/${f.tasksTotal}`}
        sub={tr("prontas")}
        ring={{ done: f.tasksDone, total: f.tasksTotal }}
      />
    ) : (
      <Stat
        label={tr("Tempo total")}
        value={f.createdAt && !Number.isNaN(Date.parse(f.createdAt)) ? duration(now - Date.parse(f.createdAt)) : "—"}
        sub={tr("desde a criação")}
      />
    );

  return (
    <div
      ref={panel}
      className={`details tone-${view.tone}`}
      role="dialog"
      aria-label={tr("Detalhes de {id}", { id: card.id })}
      tabIndex={-1}
      style={pos}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="details-glow" aria-hidden="true" />
      <div className="details-head">
        <span className={`type-mark big ${card.type}`}>
          <Icon name={TYPE_ICON[card.type]} size={16} stroke={2.2} />
        </span>
        <div className="col" style={{ gap: 6, minWidth: 0, flex: 1 }}>
          <div className="row" style={{ gap: 5 }}>
            <span className="badge mono">{card.id}</span>
            <span className={`badge type ${card.type}`}>
              <Icon name={TYPE_ICON[card.type]} size={10} stroke={2.4} />
              {card.type}
            </span>
            {f.size.set ? (
              <span className="badge size">
                <Icon name="bars" size={10} stroke={2.4} />
                {card.size}
              </span>
            ) : (
              <span className="badge size pending">
                <Icon name="bars" size={10} stroke={2.4} />
                {tr("tamanho a definir")}
              </span>
            )}
          </div>
          <span className="details-title">{card.title}</span>
        </div>
        <button type="button" className="details-x" aria-label={tr("Fechar")} onClick={onClose}>
          <Icon name="close" size={12} stroke={2.4} />
        </button>
      </div>

      <div className="details-situation">
        <div className="row" style={{ gap: 8 }}>
          <span className="pill">
            <span className="dot" />
            {situationText(card, now)}
          </span>
          <span className="faint" style={{ marginLeft: "auto", fontSize: 12 }}>
            {tr(STEP_LABEL[stepOfPhase(card.phase)])} · {stepIndex(card.phase) + 1}/{STEP_KEYS.length}
          </span>
        </div>
        <StepBar card={card} tone={view.tone} tall />
      </div>

      <div className="details-stats">
        {first}
        <Stat
          label={tr("Critérios")}
          value={f.criteria ? String(f.criteria) : "—"}
          sub={f.criteria ? tr("de aceite") : tr("depois do refinamento")}
          hint={tr("Critérios de aceite: o que o card precisa entregar")}
          to={f.criteria ? href.card(pid, card.id, "specify") : undefined}
          onClick={f.criteria ? onClose : undefined}
        />
        <Stat
          label={tr("Testes")}
          value={f.tests.total ? `${f.tests.passed}/${f.tests.total}` : "—"}
          sub={
            f.tests.failed
              ? tr("{n} falhando", { n: f.tests.failed })
              : f.tests.total
                ? levelsLine(f.tests) || tr("passando")
                : tr("ainda não planejados")
          }
          hint={testsHint(f.tests)}
          to={f.tests.total ? href.card(pid, card.id, "plan", "test-design") : undefined}
          onClick={f.tests.total ? onClose : undefined}
          ring={f.tests.total ? { done: f.tests.passed, total: f.tests.total } : undefined}
        />
        <Stat
          label={tr("Custo de IA")}
          value={money(card.cost)}
          sub={[tr("{n} atividade(s)", { n: f.activities }), f.models.join(", ")].filter(Boolean).join(" · ")}
          hint={[tr("{n} atividade(s)", { n: f.activities }), f.models.join(", "), tokensText(card)]
            .filter(Boolean)
            .join(" · ")}
        />
      </div>

      <div className="details-primary">
        <button type="button" className="btn-hero" disabled={busy === "run"} onClick={primary.act}>
          <Icon
            name={primary.icon}
            size={15}
            stroke={2.4}
            className={primary.icon === "spinner" ? "spin" : undefined}
          />
          {primary.label}
        </button>
      </div>

      <div className="details-tools">
        <Tool icon="play" label={tr("Ao vivo")} onClick={() => go(href.live(pid, card.id))} />
        <Tool icon="code" label={tr("Revisão")} onClick={() => go(href.review(pid, card.id))} />
        <Tool icon="read" label={tr("Documentos")} onClick={() => go(href.card(pid, card.id))} />
        <Tool icon="nav-files" label={tr("Arquivos")} onClick={() => go(href.files(pid, cardDir(card)))} />
      </div>

      <div className="details-meta">
        <Meta
          icon="branch"
          label={tr("Branch")}
          value={
            <span className="mono" style={{ fontSize: 11.5 }}>
              {branch}
            </span>
          }
          action={
            <button
              type="button"
              className="details-copy"
              aria-label={tr("Copiar branch")}
              data-hint={tr("Copiar branch")}
              onClick={() => navigator.clipboard?.writeText(branch)}
            >
              <Icon name="copy" size={13} />
            </button>
          }
        />
        <Meta
          icon="user"
          label={tr("Criado")}
          value={
            [
              f.createdAt
                ? new Date(f.createdAt).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })
                : "",
              f.createdBy,
            ]
              .filter(Boolean)
              .join(" · ") || "—"
          }
        />
        {f.createdAt && !Number.isNaN(Date.parse(f.createdAt)) && (
          <Meta
            icon="clock"
            label={tr("Tempo total")}
            value={tr("{t} desde a criação", { t: duration(now - Date.parse(f.createdAt)) })}
          />
        )}
        <Meta
          icon="flag"
          label={tr("Sprint")}
          value={
            f.sprint ? (
              <Link
                className="details-link"
                to={href.sprints(pid, f.sprint)}
                onClick={onClose}
                data-hint={tr("Abrir a sprint")}
              >
                {tr("Sprint {id}", { id: f.sprint })}
              </Link>
            ) : (
              "—"
            )
          }
        />
        <Meta
          icon="bars"
          label={tr("Tamanho")}
          value={f.size.set ? `${card.size} · ${tr(SIZE_TEXT[card.size])}` : tr("o modelo define no refinamento")}
        />
        {(f.homolog || f.production) && (
          <Meta
            icon="flask"
            label={tr("Versões")}
            value={[
              f.homolog ? tr("homologação {v}", { v: f.homolog }) : "",
              f.production ? tr("produção {v}", { v: f.production }) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          />
        )}
      </div>
      <div className="details-foot">
        <button type="button" className="btn sm" onClick={() => navigator.clipboard?.writeText(card.id)}>
          <Icon name="copy" size={13} />
          {tr("Copiar ID")}
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            onClose();
            void studio.openInEditor(pid, cardDir(card));
          }}
        >
          <Icon name="editor" size={13} />
          {tr("Abrir no editor")}
        </button>
        {card.situation === "agent" && (
          <button
            type="button"
            className="btn sm danger"
            disabled={busy === "cancel"}
            onClick={() => studio.cancel(pid, card.id)}
          >
            <Icon name="stop" size={12} />
            {tr("Parar")}
          </button>
        )}
      </div>
      <span className="sr-only">{decision ? tr(decisionLabel(decision)) : ""}</span>
    </div>
  );
}

const compactNumber = (n: number) =>
  new Intl.NumberFormat(locale(), { notation: "compact", maximumFractionDigits: 1 }).format(n);

function tokensText(card: CardSummary): string {
  const t = card.tokens;
  const total = t.in + t.out + t.cacheRead + t.cacheWrite;
  return total ? tr("{n} tokens", { n: compactNumber(total) }) : "";
}

function Tool({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" className="details-tool" onClick={onClick}>
      <Icon name={icon} size={16} />
      {label}
    </button>
  );
}

function Meta({ icon, label, value, action }: { icon: IconName; label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="details-meta-row">
      <span className="details-meta-icon">
        <Icon name={icon} size={13} stroke={2} />
      </span>
      <span className="details-meta-label">{label}</span>
      <span className="details-meta-value" title={typeof value === "string" ? value : undefined}>
        {value}
      </span>
      {action}
    </div>
  );
}
