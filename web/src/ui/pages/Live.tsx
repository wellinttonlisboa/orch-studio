import { modelLabel } from "../../domain/models.ts";
// The agent at work, in real time: what it says, every tool it uses, the files it touches, and how long it has run.
import { locale, money, t as tr } from "../i18n/index.ts";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { blockNotice, pendingDecision, decisionLabel, type CardDetail } from "../../domain/card.ts";
import {
  activities,
  agentTodos,
  elapsed,
  toolKind,
  touchedFiles,
  type Activity,
  type LiveEvent,
  type ToolKind,
} from "../../domain/live.ts";
import type { Project } from "../../domain/project.ts";
import { Empty } from "../components/common.tsx";
import { Rail, RailItem, RefChip, RichText } from "../components/blocks.tsx";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { href, Link } from "../router/index.ts";

const NO_LIVE: LiveEvent[] = [];
const KIND_ICON: Record<ToolKind, IconName> = {
  read: "read",
  edit: "edit",
  run: "term",
  search: "search",
  web: "external",
  plan: "inbox",
  other: "bolt",
};
const KIND_LABEL: Record<ToolKind, string> = {
  read: "Leu",
  edit: "Editou",
  run: "Rodou",
  search: "Buscou",
  web: "Consultou",
  plan: "Planejou",
  other: "Usou",
};

function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function LiveView({ project, card }: { project: Project; card: CardDetail }) {
  const studio = useStudio();
  const pid = project.id;
  const items = useStudioState((s) => (s.live[card.id] as LiveEvent[] | undefined) ?? NO_LIVE);
  const busy = useStudioState((s) => s.busy);
  const running = card.running || card.situation === "agent";
  const acts = useMemo(() => activities(items), [items]);
  const [picked, setPicked] = useState<number | null>(null);
  const index = picked ?? acts.length - 1;
  const act = acts[index];
  const live = running && index === acts.length - 1 && !act?.result;
  const now = useNow(live);

  useEffect(() => {
    void studio.loadLive(pid, card.id);
  }, [pid, card.id, studio]);
  useEffect(() => {
    setPicked(null);
  }, [acts.length]); // a new activity takes the focus

  const decision = pendingDecision(card);
  const lastWords =
    act?.events
      .filter((e) => e.event === "result" || e.event === "text")
      .slice(-2)
      .map((e) => String(e.text ?? ""))
      .join("\n") ?? "";
  // the notice belongs to the last run that stopped; once agents start again it goes away
  const notice = running
    ? null
    : blockNotice(
        { blocked: card.blocked ?? (act?.result && !act.result.ok ? lastWords : null), workflow: card.workflow },
        lastWords,
      );
  const limit = notice?.kind === "limit" ? notice : null;
  const tools = act?.events.filter((e) => e.event === "tool").length ?? 0;
  const files = useMemo(() => touchedFiles(act?.events ?? [], project.path), [act, project.path]);
  const todos = useMemo(() => agentTodos(act?.events ?? []), [act]);

  return (
    <div className="live">
      <section className={`card live-hero ${live ? "on" : ""}`}>
        <span className={`live-orb ${live ? "on" : ""}`} aria-hidden="true" />
        <div className="col" style={{ gap: 6, minWidth: 0, flex: 1 }}>
          <h2 style={{ fontSize: 17 }}>
            {live ? tr("Agente trabalhando agora") : running ? tr("Agentes trabalhando") : tr("Nenhum agente rodando")}
          </h2>
          <div className="row faint" style={{ gap: 8, fontSize: 12.5 }}>
            {act?.skill && <span className="chip agent mono">{act.skill}</span>}
            {act?.task && <RefChip id={act.task} />}
            {act?.model && <span className="chip">{act.model}</span>}
            {act?.started && (
              <span>
                {live
                  ? tr("há {t}", { t: elapsed(now - act.started) })
                  : new Date(act.started).toLocaleTimeString(locale())}
              </span>
            )}
            {tools > 0 && <span>· {tr("{n} ação(ões)", { n: tools })}</span>}
            {act?.result?.cost != null && <span>· {money(act.result.cost)}</span>}
            {!act && <span>{tr("Quando os agentes rodarem, cada passo aparece aqui em tempo real.")}</span>}
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {running ? (
            <button className="btn danger" disabled={busy === "cancel"} onClick={() => studio.cancel(pid, card.id)}>
              <Icon name="stop" size={13} />
              {tr("Parar")}
            </button>
          ) : decision && decision.kind !== "blocked" ? (
            <Link className="btn primary" to={href.card(pid, card.id, decision.screen)}>
              {tr(decisionLabel(decision))}
            </Link>
          ) : card.situation === "blocked" ? (
            <button className="btn primary" disabled={busy === "retry"} onClick={() => studio.retry(pid, card.id)}>
              <Icon name="play" size={13} />
              {tr("Tentar de novo")}
            </button>
          ) : card.situation === "ready" ? (
            <button className="btn primary" disabled={busy === "run"} onClick={() => studio.run(pid, card.id)}>
              <Icon name="play" size={13} />
              {tr("Continuar com os agentes")}
            </button>
          ) : null}
        </div>
      </section>

      <div className="live-grid">
        <Transcript act={act} live={live} pid={pid} root={project.path} limit={limit} />
        <aside className="col" style={{ gap: 14 }}>
          {todos.length > 0 && (
            <section className="card pad col" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 8 }}>
                <h3>{tr("Tarefas do agente")}</h3>
                <span className="faint spacer" style={{ fontSize: 12 }}>
                  {tr("{done} de {total} feitas", {
                    done: todos.filter((t) => t.status === "completed").length,
                    total: todos.length,
                  })}
                </span>
              </div>
              <div className="live-todos">
                <Rail>
                  {todos.map((t, i) => (
                    <RailItem
                      key={i}
                      tone={t.status === "completed" ? "done" : t.status === "in_progress" ? "agent" : "unchecked"}
                      marker={
                        t.status === "completed" ? (
                          <Icon name="check" size={11} stroke={3} />
                        ) : t.status === "in_progress" ? (
                          <span className={`live-todo-dot ${live ? "" : "still"}`} />
                        ) : (
                          ""
                        )
                      }
                    >
                      <div className={`tl-title ${t.status === "completed" ? "faint" : ""}`}>
                        <RichText inline text={t.text} />
                      </div>
                    </RailItem>
                  ))}
                </Rail>
              </div>
            </section>
          )}
          <section className="card pad col" style={{ gap: 8 }}>
            <h3>{tr("Arquivos tocados")}</h3>
            {files.map((f) => (
              <Link key={f.path} to={href.files(pid, f.path)} className="row live-file" title={f.path}>
                <span className={`chip ${f.kind === "edit" ? "you" : ""}`}>
                  {f.kind === "edit" ? tr("editou") : tr("leu")}
                </span>
                <span
                  className="mono"
                  style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {f.path}
                </span>
              </Link>
            ))}
            {!files.length && (
              <span className="faint" style={{ fontSize: 12.5 }}>
                {tr("Nenhum arquivo ainda")}
              </span>
            )}
          </section>
          <section className="card pad col" style={{ gap: 4 }}>
            <h3>{tr("Atividades")}</h3>
            {acts.map((a, i) => (
              <button
                key={i}
                className={`tree-row ${i === index ? "on" : ""}`}
                onClick={() => setPicked(i)}
                style={{ height: 30 }}
              >
                <ActivityMark act={a} live={running && i === acts.length - 1 && !a.result} />
                <span className="mono" style={{ fontSize: 12 }}>
                  {a.skill || tr("atividade")}
                </span>
                {a.task && <RefChip id={a.task} />}
                <span className="faint" style={{ marginLeft: "auto", fontSize: 11 }}>
                  {a.result?.cost != null ? money(a.result.cost) : ""}
                </span>
              </button>
            ))}
            {card.workflow.activities.length > 0 && (
              <>
                <span className="label" style={{ marginTop: 8 }}>
                  {tr("Antes desta tela")}
                </span>
                {[...card.workflow.activities]
                  .reverse()
                  .slice(0, 8)
                  .map((a, i) => (
                    <div
                      key={i}
                      className="row"
                      style={{ gap: 8, fontSize: 12, padding: "3px 8px", flexWrap: "nowrap" }}
                    >
                      <span style={{ color: a.ok === false ? "var(--bad)" : "var(--ok)", display: "grid" }}>
                        <Icon name={a.ok === false ? "alert" : "check"} size={12} />
                      </span>
                      <ActivityKey value={a.key ?? ""} />
                      <span className="faint" style={{ marginLeft: "auto" }}>
                        {a.cost != null ? money(a.cost) : ""}
                      </span>
                    </div>
                  ))}
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function ActivityMark({ act, live }: { act: Activity; live: boolean }) {
  if (live) return <Icon name="spinner" size={12} className="spin" />;
  if (!act.result) return <span className="dot" style={{ background: "#52525b" }} />;
  return (
    <span style={{ color: act.result.ok ? "var(--ok)" : "var(--bad)", display: "grid" }}>
      <Icon name={act.result.ok ? "check" : "alert"} size={12} />
    </span>
  );
}

/** The closing result usually repeats the agent's last message: then the card shows only how it ended. */
const LIMIT_TEXT = /usage limit|hit your .*limit|limite de uso/i;

function repeats(blocks: (LiveEvent | LiveEvent[])[], at: number): boolean {
  const result = String((blocks[at] as LiveEvent).text ?? "").trim();
  for (let i = at - 1; i >= 0; i--) {
    const b = blocks[i]!;
    if (Array.isArray(b)) continue;
    if (b.event !== "text") return false;
    const said = String(b.text ?? "").trim();
    return !!said && (said === result || result.startsWith(said) || said.startsWith(result));
  }
  return false;
}

/** Text as messages, consecutive tool calls folded into one block, the result as a closing card. */
/** "implement:TASK-1" as the skill and a chip for the task. */
function ActivityKey({ value }: { value: string }) {
  const [skill, target] = value.split(":");
  return (
    <span className="row" style={{ gap: 6, minWidth: 0, flexWrap: "nowrap" }}>
      <span className="mono" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {skill}
      </span>
      {target &&
        (/^[A-Z][A-Z0-9]*-\d+$/.test(target) ? <RefChip id={target} /> : <span className="faint mono">{target}</span>)}
    </span>
  );
}

/** How the task list stands right after one of its updates: " · 2 de 5 feitas". */
function todoNote(events: LiveEvent[], at: LiveEvent): string {
  const upTo = events.slice(0, events.indexOf(at) + 1);
  const list = agentTodos(upTo);
  return list.length
    ? ` · ${tr("{done} de {total} feitas", { done: list.filter((t) => t.status === "completed").length, total: list.length })}`
    : "";
}

/** The limit of the Claude plan, when the run stopped at it: said once, in the run's last line (the raw message of
 * Claude Code and the generic error both fold into it). */
type Limit = ReturnType<typeof blockNotice>;

function Transcript({
  act,
  live,
  pid,
  root,
  limit,
}: {
  act: Activity | undefined;
  live: boolean;
  pid: string;
  root: string;
  limit: Limit;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const count = act?.events.length ?? 0;

  useEffect(() => {
    const el = box.current;
    if (el && follow) el.scrollTop = el.scrollHeight;
  }, [count, follow, act]);

  if (!act) {
    return (
      <section className="card live-feed">
        <Empty
          fill
          icon="play"
          title={tr("Nenhuma execução ainda")}
          text={tr("Quando os agentes rodarem, cada passo aparece aqui em tempo real.")}
        />
      </section>
    );
  }

  const blocks: (LiveEvent | LiveEvent[])[] = [];
  for (const e of act.events) {
    const last = blocks[blocks.length - 1];
    if (e.event === "tool" || e.event === "tool_error") {
      if (Array.isArray(last)) last.push(e);
      else blocks.push([e]);
    } else blocks.push(e);
  }

  return (
    <section className="card live-feed">
      <div
        className="live-scroll"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
        }}
      >
        {blocks.map((b, i) => (
          <Fragment key={i}>
            {Array.isArray(b) ? (
              <ToolBlock events={b} pid={pid} root={root} open={live && i === blocks.length - 1} />
            ) : b.event === "text" && limit && LIMIT_TEXT.test(String(b.text ?? "")) ? null : b.event === "text" ? (
              <div className="live-msg">
                <span className="live-avatar">C</span>
                <div className="live-bubble">
                  <RichText text={String(b.text ?? "")} />
                </div>
              </div>
            ) : b.event === "todo" ? (
              <div className="live-sys">
                <Icon name="check" size={12} />
                {tr("Atualizou as tarefas")}
                {todoNote(act.events, b)}
              </div>
            ) : b.event === "init" ? (
              <div className="live-sys">
                <Icon name="bolt" size={12} />
                {tr("Sessão do Claude iniciada")}
                {b.model ? ` · ${modelLabel(String(b.model))}` : ""}
              </div>
            ) : b.event === "result" ? (
              <div className={`live-result ${b.ok ? "ok" : "bad"}`}>
                <div className="row" style={{ gap: 8 }}>
                  <Icon name={b.ok ? "check" : limit ? "hourglass" : "alert"} size={14} />
                  <b>
                    {b.ok
                      ? tr("Atividade concluída")
                      : limit
                        ? tr(limit.title.id, limit.title.vars)
                        : tr("Atividade terminou com erro")}
                  </b>
                  <span className="faint spacer" style={{ fontSize: 12 }}>
                    {[
                      typeof b.cost === "number" ? money(b.cost) : "",
                      b.turns ? tr("{n} turnos", { n: String(b.turns) }) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                {!b.ok && limit ? (
                  <span className="faint" style={{ fontSize: 12.5 }}>
                    {tr("Nada se perdeu: quando o limite voltar, tente de novo e o agente continua de onde parou.")}
                  </span>
                ) : (
                  String(b.text ?? "").trim() && !repeats(blocks, i) && <RichText text={String(b.text)} />
                )}
              </div>
            ) : null}
          </Fragment>
        ))}
        {live && (
          <div className="live-typing" aria-label={tr("O agente está pensando")}>
            <span />
            <span />
            <span />
          </div>
        )}
      </div>
      {!follow && (
        <button className="btn sm live-jump" onClick={() => setFollow(true)}>
          <Icon name="down" size={12} />
          {tr("Ir para o agora")}
        </button>
      )}
    </section>
  );
}

export function ToolBlock({
  events,
  pid,
  root,
  open,
}: {
  events: LiveEvent[];
  pid: string;
  root: string;
  open: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const show = expanded || open || events.length <= 4 ? events : events.slice(-3);
  const hidden = events.length - show.length;
  return (
    <div className="live-tools">
      {hidden > 0 && (
        <button className="live-more" onClick={() => setExpanded(true)}>
          {tr("mais {n} ação(ões)", { n: hidden })}
        </button>
      )}
      {show.map((e, i) => {
        if (e.event === "tool_error") {
          const text = String(e.text ?? "");
          const permission = /requires approval|permission|not allowed|denied/i.test(text);
          return (
            <div key={i} className={`live-tool ${permission ? "warn" : "bad"}`} title={text}>
              <Icon name={permission ? "hourglass" : "alert"} size={12} />
              <span className="verb">{permission ? tr("Sem permissão") : tr("Falhou")}</span>
              <span className="detail">
                {permission ? tr("o comando não está liberado para o agente; ele segue por outro caminho") : text}
              </span>
            </div>
          );
        }
        const tool = String(e.tool ?? "");
        const kind = toolKind(tool);
        let detail = String(e.detail ?? "");
        if (root && detail.startsWith(root + "/")) detail = detail.slice(root.length + 1);
        const file = (kind === "read" || kind === "edit") && detail && !detail.includes(" ");
        return (
          <div key={i} className={`live-tool ${kind}`}>
            <Icon name={KIND_ICON[kind]} size={12} />
            <span className="verb">{tr(KIND_LABEL[kind])}</span>
            {file ? (
              <Link to={href.files(pid, detail)} className="mono detail link">
                {detail}
              </Link>
            ) : (
              <span className="mono detail">{detail || tool}</span>
            )}
            <span className="faint tool-name">{tool}</span>
          </div>
        );
      })}
    </div>
  );
}
