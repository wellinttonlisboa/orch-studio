// One screen per part of the journey. Each shows the work of the agents and the decision of the developer.
import { money, t as tr, when } from "../i18n/index.ts";
import { NextStep } from "../components/next-step.tsx";
import { Kpi } from "../components/kpi.tsx";
import { Segmented } from "../components/segmented.tsx";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  documentsOf,
  openQuestions,
  validationProgress,
  verdictLabel,
  type CardDetail,
  type Document,
  type Finding,
  type PhaseKey,
  criterionGist,
  cardDir,
} from "../../domain/card.ts";
import type { LiveItem } from "../../application/ports.ts";
import { Empty, Field, Markdown, QuestionCard } from "../components/common.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon, type IconName } from "../icons.tsx";
import type { ScreenProps } from "./card/screen-props.ts";
import { QuestionWizard } from "./Refine.tsx";
import { CriterionGist, DocSections, DocumentReader, RefChip, TestRail } from "../components/blocks.tsx";
import { href, Link, navigate } from "../router/index.ts";
import { CommitPanel } from "../components/commit.tsx";

// ------------------------------------------------------------------------------------------- shared pieces

function DocumentView({
  doc,
  empty,
  card,
  pid,
}: {
  doc: Document | undefined;
  empty: string;
  card: CardDetail;
  pid: string;
}) {
  if (!doc)
    return <Empty icon="read" title={empty} text={tr("O agente escreve este documento quando a etapa começar.")} />;
  return (
    <article className="col doc" style={{ gap: 14 }}>
      <div className="row faint doc-meta" style={{ fontSize: 12.5 }}>
        <span className="mono" style={{ color: "var(--text-2)" }}>
          {doc.file}
        </span>
        {doc.skill && <span>{tr("escrito pelo agente {skill}", { skill: doc.skill })}</span>}
        <span>{tr("{n} palavras", { n: doc.words })}</span>
        <span className={`chip ${doc.status === "approved" ? "ok" : "you"}`}>
          {doc.status === "approved" ? tr("aprovado por {who}", { who: doc.approvedBy ?? "?" }) : tr("rascunho")}
        </span>
      </div>
      <div className="card pad">
        <DocumentReader doc={doc} card={card} pid={pid} />
      </div>
    </article>
  );
}

function QuestionsPanel({
  pid,
  card,
  targets,
  title = tr("Sua decisão"),
}: {
  pid: string;
  card: CardDetail;
  targets: string[];
  title?: string;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const all = card.questions.filter((q) => targets.includes(q.target));
  const open = openQuestions(card, targets);
  if (!all.length) return null;
  return (
    <section className="card pad you col" style={{ gap: 12 }}>
      <div className="row">
        <span className="dot" style={{ background: "var(--you)" }} />
        <h2>{title}</h2>
        <span className="spacer" style={{ fontSize: 12, color: "#b9a67f" }}>
          {all.length - open.length} de {all.length} dúvidas respondidas
        </span>
      </div>
      {all.map((q) => (
        <QuestionCard
          key={`${q.target}-${q.id}`}
          question={q}
          busy={busy === "answer"}
          onAnswer={(text) => studio.answer(pid, card.id, q.id, q.target, text)}
        />
      ))}
    </section>
  );
}

function Panel({ title, children, icon }: { title: string; children: ReactNode; icon?: IconName }) {
  return (
    <section className="card pad col" style={{ gap: 12 }}>
      <h3 className="row" style={{ gap: 8 }}>
        {icon && <Icon name={icon} size={14} />}
        {title}
      </h3>
      {children}
    </section>
  );
}

// ------------------------------------------------------------------------------------------- refine

// ------------------------------------------------------------------------------------------- planning

export function PlanningScreen({ pid, card, step, decision, here }: ScreenProps) {
  const studio = useStudio();
  const busy = useStudioState((st) => st.busy);
  const docs = documentsOf(card, "plan");
  // the document is the step chosen in the stepper above (Technical analysis, Test plan, Development plan)
  const tab: string = step === "test-design" || step === "tasks" ? step : "analysis";
  const labels: Record<string, string> = {
    analysis: tr("Análise técnica"),
    "test-design": tr("Plano de testes"),
    tasks: tr("Plano de desenvolvimento"),
  };
  const doc = docs.find((d) => d.name === tab);
  const [reading, setReading] = useState<string | null>(null);
  // a bug has no analysis nor test plan: they do not appear rather than sit there disabled
  const planDocs = ["analysis", "test-design", "tasks"].filter(
    (k) => card.phases.find((p) => p.key === k)?.state !== "skipped",
  );
  const names = docs.map((d) => d.name);
  const questions = card.questions.filter((q) => names.includes(q.target));
  const open = questions.filter((q) => q.status === "open");
  const running = card.running || card.situation === "agent";
  const reader = docs.find((d) => d.name === reading);

  let next: { icon: IconName; tone: string; title: string; text: string; action?: ReactNode };
  if (running)
    next = {
      icon: "spinner",
      tone: "agent",
      title: tr("Os agentes estão planejando"),
      text: tr("A análise, o plano de testes e o plano de desenvolvimento aparecem aqui quando ficarem prontos."),
      action: (
        <Link className="btn" to={href.live(pid, card.id)}>
          <Icon name="play" size={13} />
          {tr("Ver ao vivo")}
        </Link>
      ),
    };
  else if (open.length)
    next = {
      icon: "question",
      tone: "you",
      title: tr("Responda {n} dúvida(s) do planejamento", { n: open.length }),
      text: tr("As respostas valem para a análise e para os dois planos; depois você confere e aprova."),
    };
  else if (decision && here)
    next = {
      icon: "check",
      tone: "you",
      title: tr("Confira os três documentos e aprove"),
      text: tr("Abra cada um pelas etapas acima; o documento inteiro abre em Ler."),
    };
  else if (docs.length && docs.every((d) => d.status === "approved"))
    next = {
      icon: "check",
      tone: "ok",
      title: tr("Planejamento aprovado"),
      text: tr("Os prompts e a implementação seguem a partir daqui."),
    };
  else if (docs.length)
    next = {
      icon: "play",
      tone: "ready",
      title: tr("Planejamento em andamento"),
      text: tr("Os rascunhos já estão aqui; os agentes terminam o resto quando você continuar."),
    };
  else
    next = {
      icon: "hourglass",
      tone: "",
      title: tr("O planejamento ainda não começou"),
      text: tr("Ele começa depois que o refinamento for aprovado."),
    };

  return (
    <div className="col" style={{ gap: 18 }}>
      <NextStep pid={pid} card={card} next={next} />
      <div className="split">
        <div className="wide col" style={{ gap: 14 }}>
          {open.length > 0 && (
            <QuestionWizard
              pid={pid}
              card={card}
              questions={questions}
              approved={docs.every((d) => d.status === "approved")}
              docLabel={(t) => labels[t] ?? t}
            />
          )}
          {doc ? (
            <DocSections
              doc={doc}
              card={card}
              pid={pid}
              title={labels[tab] ?? tab}
              onRead={() => setReading(doc.name)}
            />
          ) : (
            <Empty
              icon="read"
              title={tr("{doc} ainda não escrito", { doc: labels[tab] ?? tab })}
              text={tr("O agente escreve este documento quando a etapa começar.")}
            />
          )}
        </div>
        <aside className="narrow col" style={{ gap: 14 }}>
          <section className="card pad col" style={{ gap: 10 }}>
            <h3 className="row" style={{ gap: 8 }}>
              <Icon name="read" size={14} />
              {tr("Documentos")}
            </h3>
            {planDocs.map((name) => {
              const d = docs.find((x) => x.name === name);
              return (
                <div key={name} className={`doc-row ${name === tab ? "on" : ""}`}>
                  <span
                    className="dot"
                    style={{ background: !d ? "var(--line-2)" : d.status === "approved" ? "var(--ok)" : "var(--you)" }}
                  />
                  <Link className="doc-row-link" to={href.card(pid, card.id, "plan", name as PhaseKey)}>
                    {labels[name]}
                  </Link>
                  {d ? (
                    <>
                      <button
                        className="icon-btn"
                        title={tr("Ler documento")}
                        aria-label={tr("Ler documento")}
                        onClick={() => setReading(d.name)}
                      >
                        <Icon name="read" size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        title={tr("Abrir no editor")}
                        aria-label={tr("Abrir no editor")}
                        onClick={() => studio.openInEditor(pid, `${cardDir(card)}/${d.file}`)}
                        disabled={busy === "editor"}
                      >
                        <Icon name="editor" size={14} />
                      </button>
                    </>
                  ) : (
                    <span className="faint" style={{ fontSize: 11.5 }}>
                      {tr("ainda não")}
                    </span>
                  )}
                </div>
              );
            })}
          </section>
          <Coverage card={card} />
        </aside>
      </div>
      {reader && (
        <Dialog
          wide
          title={labels[reader.name] ?? reader.name}
          subtitle={tr("{n} palavras", { n: reader.words })}
          icon={<Icon name="read" />}
          onClose={() => setReading(null)}
        >
          <DocumentReader doc={reader} card={card} pid={pid} />
        </Dialog>
      )}
    </div>
  );
}

/**
 * Is every acceptance criterion going to be built and proven? One row per criterion: the tasks that build it and the
 * tests that prove it. A criterion with no task or no test is a gap to fix before approving.
 */
function Coverage({ card }: { card: CardDetail }) {
  if (!card.criteria.length) return null;
  const rows = card.criteria.map((c) => ({
    c,
    tasks: card.tasks.filter((t) => t.criteria.includes(c.id)).map((t) => t.id),
    tests: card.tests.filter((t) => t.criteria.includes(c.id)).map((t) => t.id),
  }));
  const gaps = rows.filter((r) => (card.tasks.length && !r.tasks.length) || (card.tests.length && !r.tests.length));
  return (
    <section className="card pad col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8 }}>
        <Icon name="check" size={14} />
        <h3>{tr("Cobertura dos critérios")}</h3>
        <span className={`chip ${gaps.length ? "you" : "ok"}`} style={{ marginLeft: "auto" }}>
          {gaps.length ? tr("{n} lacuna(s)", { n: gaps.length }) : tr("completa")}
        </span>
      </div>
      <span className="faint" style={{ fontSize: 12 }}>
        {tr("Cada critério de aceite precisa de uma task que o construa e de um teste que o prove.")}
      </span>
      {rows.map(({ c, tasks, tests }) => (
        <div key={c.id} className="cov-row">
          <div className="row" style={{ gap: 8, alignItems: "flex-start", flexWrap: "nowrap" }}>
            <RefChip id={c.id} />
            <CriterionGist id={c.id} text={c.text} gist={criterionGist(c.text)} />
          </div>
          <div className="cov-groups">
            <span className="cov-group">
              <span className="ref-label">{tr("tasks")}</span>
              {tasks.length ? (
                tasks.map((t) => <RefChip key={t} id={t} />)
              ) : (
                <span className="chip cov you">{tr("sem task")}</span>
              )}
            </span>
            <span className="cov-group">
              <span className="ref-label">{tr("testes")}</span>
              {tests.length ? (
                tests.map((t) => <RefChip key={t} id={t} />)
              ) : (
                <span className="chip cov you">{tr("sem teste")}</span>
              )}
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}

// ------------------------------------------------------------------------------------------- prompts

export function PromptsScreen({ pid, card, decision, selected, setSelected }: ScreenProps) {
  const waiting = new Set(decision?.kind === "approve" ? decision.targets.filter((t) => t.startsWith("PROMPT-")) : []);
  const [open, setOpen] = useState(card.prompts[0]?.name ?? "");
  useEffect(() => {
    setSelected([...waiting]);
  }, [decision?.targets.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const doc = card.prompts.find((p) => p.name === open);
  if (!card.prompts.length) {
    return (
      <Empty
        icon="read"
        title={card.size === "small" ? tr("Card small: sem prompts") : tr("Os prompts ainda não foram escritos")}
        text={
          card.size === "small"
            ? tr("Cada task do plano já é executável sem prompt.")
            : tr("Eles saem do plano de desenvolvimento, um por task.")
        }
      />
    );
  }
  return (
    <div className="split">
      <div className="narrow col" style={{ gap: 6, maxWidth: 420 }}>
        <div className="row">
          <h2>{tr("Prompts")}</h2>
          <span className="faint" style={{ fontSize: 12 }}>
            um por task · {selected.length} marcado(s)
          </span>
        </div>
        {card.prompts.map((p) => {
          const task = card.tasks.find((t) => t.prompt === p.name);
          const canPick = waiting.has(p.name);
          const on = selected.includes(p.name);
          return (
            <div
              key={p.name}
              className="row"
              style={{
                flexWrap: "nowrap",
                alignItems: "flex-start",
                gap: 10,
                padding: 12,
                borderRadius: 12,
                background: open === p.name ? "var(--raised)" : "transparent",
                border: `1px solid ${open === p.name ? "#2e2e36" : "transparent"}`,
              }}
            >
              <button
                className={`check ${on ? "on" : ""}`}
                disabled={!canPick}
                aria-label={`Marcar ${p.name}`}
                onClick={() => setSelected(on ? selected.filter((s) => s !== p.name) : [...selected, p.name])}
              >
                {on && <Icon name="check" size={11} stroke={3.5} />}
              </button>
              <button
                className="col"
                style={{ gap: 3, flex: 1, textAlign: "left", background: "none", border: 0, padding: 0 }}
                onClick={() => setOpen(p.name)}
              >
                <span className="faint" style={{ fontSize: 11.5 }}>
                  <span className="mono" style={{ color: "var(--text-2)" }}>
                    {p.name}
                  </span>
                  {task ? ` · ${task.id}` : ""}
                </span>
                <span style={{ fontSize: 13.5, fontWeight: 500 }}>{task?.title.slice(0, 90) ?? p.file}</span>
                <span style={{ fontSize: 11.5 }} className={p.status === "approved" ? "ok" : canPick ? "you" : "faint"}>
                  {p.status === "approved" ? tr("aprovado") : canPick ? tr("espera sua aprovação") : tr("rascunho")}
                </span>
              </button>
            </div>
          );
        })}
        <QuestionsPanel pid={pid} card={card} targets={card.prompts.map((p) => p.name)} />
      </div>
      <div className="wide">
        <DocumentView doc={doc} card={card} pid={pid} empty={tr("Escolha um prompt")} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- build

const NO_LIVE: LiveItem[] = [];
const EVENT_ICON: Record<string, IconName> = {
  start: "play",
  init: "dot",
  text: "read",
  tool: "term",
  tool_error: "alert",
  result: "check",
};

export function BuildScreen({ pid, card, root }: ScreenProps) {
  const studio = useStudio();
  const live = useStudioState((s) => s.live[card.id] ?? NO_LIVE);
  const [log, setLog] = useState("");
  useEffect(() => {
    studio.api
      .runLog(pid, card.id)
      .then(setLog)
      .catch(() => setLog(""));
  }, [pid, card.id, card.workflow.runs, studio]);
  const activities = useMemo(() => [...card.workflow.activities].reverse().slice(0, 14), [card.workflow.activities]);
  if (card.commit && !card.running) return <CommitPanel pid={pid} root={root} card={card} />;
  return (
    <div className="split">
      <div className="narrow col" style={{ gap: 6, maxWidth: 360 }}>
        <h2>
          {tr("Tasks")}{" "}
          <span className="faint" style={{ fontWeight: 400 }}>
            {card.tasks.filter((t) => t.status === "done").length} de {card.tasks.length} prontas
          </span>
        </h2>
        {card.tasks.map((t) => {
          const now = card.running && t.status !== "done" && card.tasks.find((x) => x.status !== "done")?.id === t.id;
          return (
            <div
              key={t.id}
              className="row"
              style={{
                flexWrap: "nowrap",
                alignItems: "flex-start",
                gap: 10,
                padding: "10px 10px",
                borderRadius: 11,
                background: now ? "var(--agent-bg)" : "transparent",
              }}
            >
              <span
                className="ring"
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  flex: "none",
                  display: "grid",
                  placeItems: "center",
                  marginTop: 1,
                  border: `1.5px solid ${t.status === "done" ? "var(--text-2)" : now ? "var(--agent)" : "#3f3f46"}`,
                  background: t.status === "done" ? "var(--text-2)" : undefined,
                  color: "var(--bg)",
                }}
              >
                {t.status === "done" && <Icon name="check" size={10} stroke={3.5} />}
              </span>
              <div className="col" style={{ gap: 2 }}>
                <span className="faint" style={{ fontSize: 11.5 }}>
                  <span className="mono" style={{ color: "var(--text-2)" }}>
                    {t.id}
                  </span>
                  {t.evidence ? " · verificada" : now ? " · agora" : ""}
                </span>
                <span style={{ fontSize: 13 }}>
                  {/^\(converge\)/i.test(t.title) && (
                    <span
                      className="chip agent"
                      title={tr("Lacuna encontrada pela converge: um critério ainda sem código ou teste")}
                      style={{ marginRight: 6 }}
                    >
                      converge
                    </span>
                  )}
                  {t.title.replace(/^\(converge\)\s*/i, "").slice(0, 120)}
                </span>
              </div>
            </div>
          );
        })}
        {!card.tasks.length && (
          <span className="faint" style={{ fontSize: 13 }}>
            {tr("O plano ainda não tem tasks.")}
          </span>
        )}
      </div>
      <div className="wide col" style={{ gap: 14 }}>
        <section className="card col" style={{ gap: 0 }}>
          <div className="row" style={{ padding: "12px 18px", borderBottom: "1px solid var(--line)" }}>
            <span
              className={`dot ${card.running ? "pulse" : ""}`}
              style={{ background: card.running ? "var(--agent)" : "#52525b" }}
            />
            <h3>{card.running ? tr("Agente trabalhando agora") : tr("Última execução")}</h3>
            <span className="faint spacer" style={{ fontSize: 12 }}>
              {card.workflow.runs} execução(ões) · {money(card.cost)}
            </span>
          </div>
          <div className="col" style={{ gap: 4, padding: "10px 12px", maxHeight: 460, overflow: "auto" }}>
            {live.map((e, i) => (
              <div key={i} className={`event ${i === live.length - 1 && card.running ? "now" : ""}`}>
                <span className="ico">
                  <Icon name={EVENT_ICON[String(e.event)] ?? "dot"} size={13} />
                </span>
                <div className="col" style={{ gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 13.5 }}>{describe(e)}</span>
                  {detail(e) && (
                    <span className="mono faint" style={{ fontSize: 12, overflowWrap: "anywhere" }}>
                      {detail(e)}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {!live.length &&
              (activities.length ? (
                activities.map((a, i) => (
                  <div key={i} className="event">
                    <span
                      className="ico"
                      style={{ color: a.ok ? "var(--ok)" : a.ok === false ? "var(--bad)" : undefined }}
                    >
                      <Icon name={a.ok === false ? "alert" : "check"} size={13} />
                    </span>
                    <div className="col" style={{ gap: 2 }}>
                      <span className="mono" style={{ fontSize: 12.5 }}>
                        {a.key}
                      </span>
                      <span className="faint" style={{ fontSize: 12 }}>
                        {[
                          a.model,
                          a.cost != null ? money(a.cost) : null,
                          a.ts?.slice(0, 16).replace("T", " "),
                          a.error?.slice(0, 160),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <Empty
                  icon="play"
                  title={tr("Nenhuma execução ainda")}
                  text={tr("Quando os agentes rodarem, cada passo aparece aqui em tempo real.")}
                />
              ))}
          </div>
        </section>
        {log && (
          <details>
            <summary className="faint" style={{ cursor: "pointer", fontSize: 12.5 }}>
              {tr("Saída do orch run")}
            </summary>
            <pre className="log">{log}</pre>
          </details>
        )}
      </div>
    </div>
  );
}

function describe(e: LiveItem): string {
  switch (e.event) {
    case "start":
      return (
        tr("Começou {skill}", { skill: String(e.skill ?? "") }) +
        (e.task ? ` · ${String(e.task)}` : "") +
        (e.model ? ` · ${String(e.model)}` : "")
      );
    case "init":
      return tr("Sessão do Claude iniciada") + (e.model ? ` (${String(e.model)})` : "");
    case "text":
      return String(e.text ?? "");
    case "tool":
      return tr("Usou {tool}", { tool: String(e.tool ?? "") });
    case "tool_error":
      return tr("Uma ferramenta falhou");
    case "result":
      return e.ok ? tr("Atividade concluída") : tr("Atividade terminou com erro");
    default:
      return String(e.event ?? "");
  }
}

function detail(e: LiveItem): string {
  if (e.event === "tool") return String(e.detail ?? "");
  if (e.event === "tool_error") return String(e.text ?? "");
  if (e.event === "result")
    return [e.cost != null ? money(Number(e.cost)) : "", e.turns ? tr("{n} turnos", { n: String(e.turns) }) : ""]
      .filter(Boolean)
      .join(" · ");
  return "";
}

// ------------------------------------------------------------------------------------------- quality

export function QualityScreen({ pid, card, decision, step }: ScreenProps) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const verdictStep = step === "verdict";
  const docs = documentsOf(card, "quality").filter((d) => (verdictStep ? d.name === "signoff" : d.name !== "signoff"));
  const [doc, setDoc] = useState(docs[0]?.name ?? "review");
  const open = card.findings.filter((f) => f.status === "open");
  const passed = card.tests.filter((t) => t.result === "passed").length;
  const covered = card.criteria.filter((c) =>
    card.tests.some((t) => t.criteria.includes(c.id) && t.result === "passed"),
  ).length;
  const kpis = (
    <div className="grid-4">
      <Kpi
        compact
        label={tr("Code review")}
        value={tr("{done} de {total} resolvidos", {
          done: card.findings.length - open.length,
          total: card.findings.length,
        })}
        sub={open.length ? tr("{n} aberto(s)", { n: open.length }) : tr("nada aberto")}
        tone={open.length ? "you" : "ok"}
      />
      <Kpi
        compact
        label={tr("Testes")}
        value={tr("{done} de {total}", { done: passed, total: card.tests.length })}
        sub={card.tests.some((t) => t.result === "failed") ? tr("há casos falhando") : tr("unit e integration")}
        tone={passed === card.tests.length && passed ? "ok" : "you"}
      />
      <Kpi
        compact
        label={tr("Rastreio")}
        value={tr("{done} de {total} critérios", { done: covered, total: card.criteria.length })}
        sub={tr("com teste aprovado")}
        tone={covered === card.criteria.length && covered ? "ok" : "you"}
      />
      <Kpi
        compact
        label={tr("Veredito")}
        value={tr(verdictLabel(card.verdict))}
        sub={decision?.kind === "verdict" ? tr("o motor propôs; você escolhe") : tr("do signoff")}
        tone={card.verdict === "approved" ? "ok" : "you"}
      />
    </div>
  );

  if (verdictStep) {
    // the verdict is the developer's decision after the code review: what the review found, then the choice
    return (
      <>
        <section className={`verdict-hero ${card.verdict ?? "none"}`}>
          <span className="verdict-icon">
            <Icon name={card.verdict === "approved" ? "check" : card.verdict ? "alert" : "question"} size={18} />
          </span>
          <div className="col" style={{ gap: 4, flex: 1 }}>
            <span className="label">{tr("Veredito")}</span>
            <h2 style={{ fontSize: 20 }}>{card.verdict ? tr(verdictLabel(card.verdict)) : tr("Ainda sem veredito")}</h2>
            <span className="muted" style={{ fontSize: 13 }}>
              {tr("O code review aponta os achados; o veredito é a sua decisão sobre o card ir para homologação.")}
            </span>
          </div>
          <Link className="btn" to={href.card(pid, card.id, "quality", "review")}>
            <Icon name="code" size={13} />
            {tr("Ver o code review")}
          </Link>
        </section>
        {kpis}
        <div className="split">
          <div className="wide col" style={{ gap: 14 }}>
            {docs.length > 0 ? (
              <DocumentView doc={docs[0]} card={card} pid={pid} empty="" />
            ) : (
              <Empty
                icon="read"
                title={tr("O signoff ainda não foi escrito")}
                text={tr("O agente escreve o signoff depois do code review, com o veredito proposto.")}
              />
            )}
          </div>
          <div className="narrow col" style={{ gap: 14 }}>
            {decision?.kind === "verdict" && (
              <VerdictPanel pid={pid} card={card} proposed={card.gate?.proposedVerdict ?? null} />
            )}
            <QuestionsPanel pid={pid} card={card} targets={docs.map((d) => d.name)} />
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {kpis}
      <div className="split">
        <div className="wide col" style={{ gap: 14 }}>
          <h2>{tr("Achados do code review")}</h2>
          {card.findings.map((f) => (
            <FindingCard key={f.id} pid={pid} card={card} finding={f} busy={busy} />
          ))}
          {!card.findings.length && (
            <Empty
              icon="check"
              title={tr("Sem achados")}
              text={tr("O review ainda não rodou ou não encontrou nada.")}
            />
          )}
          {card.tests.length > 0 && (
            <>
              <h2>{tr("Critérios e testes")}</h2>
              <TestRail card={card} />
            </>
          )}
          {docs.length > 0 && (
            <>
              <Segmented
                tabs
                label={tr("Documentos")}
                value={doc}
                onChange={setDoc}
                options={docs.map((d) => ({
                  value: d.name,
                  icon: d.name === "review" ? ("code" as const) : ("flask" as const),
                  label: d.name === "review" ? tr("Code review") : tr("Relatório de testes"),
                }))}
              />
              <DocumentView doc={docs.find((d) => d.name === doc)} card={card} pid={pid} empty="" />
            </>
          )}
        </div>
        <div className="narrow col" style={{ gap: 14 }}>
          {decision?.kind === "verdict" && (
            <Link className="card pad col verdict-cta" to={href.card(pid, card.id, "quality", "verdict")}>
              <b>{tr("Escolher o veredito")}</b>
              <span className="faint" style={{ fontSize: 12.5 }}>
                {tr("O code review terminou; o motor já propôs um veredito.")}
              </span>
            </Link>
          )}
          <QuestionsPanel pid={pid} card={card} targets={docs.map((d) => d.name)} />
        </div>
      </div>
    </>
  );
}

function FindingCard({
  pid,
  card,
  finding,
  busy,
}: {
  pid: string;
  card: CardDetail;
  finding: Finding;
  busy: string | null;
}) {
  const studio = useStudio();
  const [reason, setReason] = useState("");
  const open = finding.status === "open";
  return (
    <div className={`card pad col ${open ? "you" : ""}`} style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8 }}>
        <span className="mono" style={{ fontSize: 12 }}>
          {finding.id}
        </span>
        {finding.severity && (
          <span className={`chip ${finding.severity === "blocker" || finding.severity === "major" ? "bad" : ""}`}>
            {finding.severity}
          </span>
        )}
        {finding.kind !== "code" && <span className="chip adr">{finding.kind}</span>}
        {finding.task && (
          <span className="mono faint" style={{ fontSize: 11.5 }}>
            {finding.task}
          </span>
        )}
        <span className={`spacer ${open ? "you" : "ok"}`} style={{ fontSize: 12 }}>
          {finding.status}
        </span>
      </div>
      <span style={{ fontSize: 14 }}>{finding.text}</span>
      {open && (
        <div className="row" style={{ gap: 6 }}>
          <input
            className="input"
            style={{ flex: "1 1 240px", height: 32 }}
            placeholder={tr("Motivo (opcional)")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label={`Motivo para ${finding.id}`}
          />
          <button
            className="btn sm"
            disabled={busy === "fix"}
            onClick={() => studio.decideFinding(pid, card.id, finding.id, "fix", reason)}
          >
            {tr("Corrigir no código")}
          </button>
          <button
            className="btn sm"
            disabled={busy === "accept"}
            onClick={() =>
              studio.decideFinding(pid, card.id, finding.id, "accept", reason || "aceito pelo desenvolvedor")
            }
          >
            {tr("Aceitar")}
          </button>
        </div>
      )}
    </div>
  );
}

function VerdictPanel({ pid, card, proposed }: { pid: string; card: CardDetail; proposed: string | null }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [choice, setChoice] = useState(proposed ?? "approved");
  const [reason, setReason] = useState("");
  const options = [
    ["approved", tr("Aprovado"), tr("Tudo provado, sem ressalvas")],
    ["approved_with_reservations", tr("Aprovado com ressalvas"), tr("Fica registrado o que foi aceito")],
    ["rejected", tr("Reprovado"), tr("Volta para o build com o que falta")],
  ];
  return (
    <section className="card pad you col" style={{ gap: 10 }}>
      <div className="row">
        <span className="dot" style={{ background: "var(--you)" }} />
        <h2>{tr("Veredito")}</h2>
      </div>
      {options.map(([key, label, text]) => (
        <button
          key={key}
          className={`option ${choice === key ? "on" : ""}`}
          onClick={() => setChoice(key!)}
          style={{ alignItems: "flex-start" }}
        >
          <span className="radio" style={{ marginTop: 3 }} />
          <span className="col" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600 }}>
              {label}
              {key === proposed && (
                <span style={{ fontWeight: 400, fontSize: 11, color: "#b9a67f", marginLeft: 8 }}>
                  {tr("proposto pelo motor")}
                </span>
              )}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {text}
            </span>
          </span>
        </button>
      ))}
      <textarea
        className="input"
        placeholder={tr("Por quê (vai para o signoff)")}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        aria-label={tr("Motivo do veredito")}
      />
      <button
        className="btn primary lg"
        disabled={busy === "verdict" || busy === "approve" || (choice !== "approved" && !reason.trim())}
        onClick={() => studio.verdict(pid, card.id, choice, reason.trim() || "conferido")}
      >
        {tr("Registrar veredito")}
      </button>
    </section>
  );
}

// ------------------------------------------------------------------------------------------- homologação

export function HomologScreen({ pid, card, decision }: ScreenProps) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const { homolog } = card.rollout;
  const progress = validationProgress(card.rollout.items);
  const [version, setVersion] = useState("");
  const [flag, setFlag] = useState("");
  const [pipeline, setPipeline] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [evidence, setEvidence] = useState("");
  const [note, setNote] = useState("");
  const pending = card.rollout.items.filter((i) => i.state !== "ok");
  const canDeploy = decision?.kind === "deploy-homolog" || (!!homolog && decision?.kind === "validate");
  return (
    <div className="split">
      <div className="narrow col" style={{ gap: 14 }}>
        <section className={`card pad col ${decision?.kind === "deploy-homolog" ? "you" : ""}`} style={{ gap: 12 }}>
          <div className="row">
            <span className="faint" style={{ fontSize: 12 }}>
              1
            </span>
            <h2>{tr("Publicar em homologação")}</h2>
            <span
              className={`spacer ${homolog ? "ok" : decision?.kind === "deploy-homolog" ? "you" : "faint"}`}
              style={{ fontSize: 12 }}
            >
              {homolog
                ? tr("publicado")
                : decision?.kind === "deploy-homolog"
                  ? tr("espera você")
                  : tr("depois do veredito")}
            </span>
          </div>
          {homolog && (
            <div className="grid-3" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))", fontSize: 12.5 }}>
              <Info label={tr("Versão")} value={homolog.version} mono />
              <Info label={tr("Quando")} value={homolog.at.slice(0, 16).replace("T", " ")} />
              <Info label={tr("Por")} value={homolog.by} />
              <Info label={tr("Flag")} value={homolog.flag || "sem flag"} mono />
            </div>
          )}
          {canDeploy && (
            <>
              <Field
                label={homolog ? tr("Publicou de novo? Nova versão") : tr("Versão publicada (tag, build ou commit)")}
              >
                <input
                  className="input mono"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder={tr("v1.3.0-rc.1")}
                />
              </Field>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <Field label={tr("Flag ligada")}>
                  <input
                    className="input mono"
                    value={flag}
                    onChange={(e) => setFlag(e.target.value)}
                    placeholder={tr("opcional")}
                  />
                </Field>
                <Field label={tr("Pipeline")}>
                  <input
                    className="input"
                    value={pipeline}
                    onChange={(e) => setPipeline(e.target.value)}
                    placeholder={tr("link, opcional")}
                  />
                </Field>
              </div>
              <button
                className="btn primary"
                disabled={!version.trim() || busy === "deploy"}
                onClick={async () => {
                  if (await studio.deploy(pid, card.id, { env: "homolog", version: version.trim(), flag, pipeline }))
                    setVersion("");
                }}
              >
                <Icon name="rocket" size={14} />
                {tr("Registrar publicação em homologação")}
              </button>
            </>
          )}
          <span className="faint" style={{ fontSize: 12 }}>
            {tr("Publique pelo seu pipeline ou à mão; aqui você registra o que foi publicado.")}
          </span>
        </section>
      </div>
      <div className="wide col" style={{ gap: 14 }}>
        <section className={`card pad col ${decision?.kind === "validate" ? "you" : ""}`} style={{ gap: 12 }}>
          <div className="row">
            <span className="faint" style={{ fontSize: 12 }}>
              2
            </span>
            <h2>{tr("Sua validação em homologação")}</h2>
            <span className="spacer you" style={{ fontSize: 12 }}>
              {tr("{done} de {total} validados", { done: progress.done, total: progress.total })}
              {progress.failed ? ` · ${tr("{n} falhou", { n: progress.failed })}` : ""}
            </span>
          </div>
          <span className="muted" style={{ fontSize: 13 }}>
            {tr("Não há QA separado: quem implementou confere cada critério em homologação e registra a evidência.")}
          </span>
          {card.rollout.items.map((i) => {
            const on = picked.includes(i.item);
            const editable = !!homolog && i.state !== "ok";
            return (
              <div
                key={i.item}
                className="row"
                style={{
                  flexWrap: "nowrap",
                  alignItems: "flex-start",
                  gap: 12,
                  padding: 12,
                  borderRadius: 12,
                  border: `1px solid ${i.state === "failed" ? "var(--bad-line)" : i.state === "ok" ? "#173026" : "#3a2f18"}`,
                  background: i.state === "ok" ? "#0c1410" : "#16140f",
                }}
              >
                <button
                  className={`check ${on || i.state === "ok" ? "on" : ""}`}
                  disabled={!editable}
                  aria-label={`Marcar ${i.item}`}
                  onClick={() => setPicked(on ? picked.filter((p) => p !== i.item) : [...picked, i.item])}
                >
                  {(on || i.state === "ok") && <Icon name="check" size={11} stroke={3.5} />}
                </button>
                <div className="col" style={{ gap: 3, flex: 1 }}>
                  <span className="mono" style={{ fontSize: 11.5, color: "#b9a67f" }}>
                    {i.item === "REGRESSION" ? tr("Regressão") : i.item}
                  </span>
                  <span style={{ fontSize: 13.5 }}>{i.text}</span>
                  {(i.evidence || i.note) && (
                    <span className="faint" style={{ fontSize: 12 }}>
                      {[i.evidence, i.note, i.by && `${i.by}, ${i.at.slice(0, 16).replace("T", " ")}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </div>
                <span
                  className={i.state === "ok" ? "ok" : i.state === "failed" ? "bad" : "faint"}
                  style={{ fontSize: 12 }}
                >
                  {i.state === "ok" ? tr("validado") : i.state === "failed" ? tr("falhou") : tr("pendente")}
                </span>
              </div>
            );
          })}
          {!homolog && (
            <span className="faint" style={{ fontSize: 12.5 }}>
              {tr("Publique em homologação para validar.")}
            </span>
          )}
          {homolog && pending.length > 0 && (
            <div className="col" style={{ gap: 8 }}>
              <Field label={tr("Evidência (arquivo no projeto ou link)")}>
                <input
                  className="input"
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder={tr("evidencias/tela-confirmacao.png")}
                />
              </Field>
              <Field label={tr("O que você conferiu")}>
                <input
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={tr("o fluxo completo com um pagamento de teste")}
                />
              </Field>
              <div className="row">
                <button className="btn" onClick={() => setPicked(pending.map((p) => p.item))}>
                  {tr("Marcar todos")}
                </button>
                <button
                  className="btn danger spacer"
                  disabled={picked.length !== 1 || !note.trim() || busy === "validate"}
                  onClick={async () => {
                    if (await studio.validate(pid, card.id, picked, false, evidence, note)) setPicked([]);
                  }}
                >
                  {tr("Registrar falha")}
                </button>
                <button
                  className="btn primary"
                  disabled={!picked.length || busy === "validate"}
                  onClick={async () => {
                    if (await studio.validate(pid, card.id, picked, true, evidence, note)) {
                      setPicked([]);
                      setNote("");
                      setEvidence("");
                    }
                  }}
                >
                  {picked.length ? tr("Validar {n} selecionado(s)", { n: picked.length }) : tr("Validar selecionados")}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="col" style={{ gap: 2 }}>
      <span className="faint">{label}</span>
      <span className={mono ? "mono" : ""}>{value}</span>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- produção

export function ProductionScreen({ pid, card, decision }: ScreenProps) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const { homolog, production } = card.rollout;
  const [version, setVersion] = useState("");
  const [rollout, setRollout] = useState("100%");
  const [flag, setFlag] = useState(homolog?.flag ?? "");
  const release = documentsOf(card, "production");
  const ready = decision?.kind === "deploy-production";
  return (
    <div className="split">
      <div className="wide col" style={{ gap: 14 }}>
        <section className={`card pad col ${ready ? "you" : ""}`} style={{ gap: 12 }}>
          <div className="row">
            <h2>{tr("Publicar em produção")}</h2>
            <span className={`spacer ${production ? "ok" : ready ? "you" : "faint"}`} style={{ fontSize: 12 }}>
              {production
                ? `${tr("produção")} · ${production.version}`
                : ready
                  ? tr("espera você")
                  : tr("depois da homologação validada")}
            </span>
          </div>
          <div className="grid-3" style={{ fontSize: 12.5 }}>
            <Info
              label={tr("Homologação")}
              value={homolog ? `${homolog.version} · ${homolog.by}` : tr("não publicado")}
            />
            <Info
              label={tr("Validação")}
              value={tr("{done} de {total} itens", {
                done: validationProgress(card.rollout.items).done,
                total: card.rollout.items.length,
              })}
            />
            <Info label={tr("Veredito")} value={tr(verdictLabel(card.verdict))} />
          </div>
          {ready && (
            <>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <Field label={tr("Versão em produção")}>
                  <input
                    className="input mono"
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    placeholder={homolog?.version.replace(/-rc.*$/, "") || "v1.3.0"}
                  />
                </Field>
                <Field label={tr("Flag")}>
                  <input
                    className="input mono"
                    value={flag}
                    onChange={(e) => setFlag(e.target.value)}
                    placeholder={tr("opcional")}
                  />
                </Field>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <span className="faint" style={{ fontSize: 12.5 }}>
                  {tr("Liberado para")}
                </span>
                <Segmented
                  label={tr("Rollout")}
                  value={rollout}
                  onChange={setRollout}
                  options={["10%", "50%", "100%"].map((r) => ({ value: r, label: r }))}
                />
              </div>
              <button
                className="btn primary lg"
                disabled={!version.trim() || busy === "deploy"}
                onClick={() =>
                  studio.deploy(pid, card.id, { env: "production", version: version.trim(), flag, rollout })
                }
              >
                <Icon name="rocket" size={14} />
                {tr("Registrar publicação em produção")}
              </button>
              <span className="faint" style={{ fontSize: 12 }}>
                {tr("Depois disso o agente de release escreve o release.md e você confirma a observação.")}
              </span>
            </>
          )}
          {production && (
            <div className="grid-3" style={{ fontSize: 12.5 }}>
              <Info label={tr("Versão")} value={production.version} mono />
              <Info label={tr("Quando")} value={production.at.slice(0, 16).replace("T", " ")} />
              <Info label={tr("Liberação")} value={production.rollout || "100%"} />
            </div>
          )}
        </section>
        {release.map((d) => (
          <DocumentView key={d.name} doc={d} card={card} pid={pid} empty="" />
        ))}
      </div>
      <div className="narrow col" style={{ gap: 14 }}>
        <QuestionsPanel pid={pid} card={card} targets={release.map((d) => d.name)} />
        <Panel title={tr("Do card à produção")} icon="rocket">
          {card.timeline
            .filter((e) => ["approve", "deploy", "validate", "verdict", "reject"].includes(String(e.type)))
            .slice(-12)
            .map((e, i) => (
              <div key={i} className="row" style={{ fontSize: 12.5, flexWrap: "nowrap", gap: 8 }}>
                <span className="faint mono" style={{ fontSize: 11.5, width: 110 }}>
                  {e.ts?.slice(5, 16).replace("T", " ")}
                </span>
                <span>
                  {tr(
                    (
                      {
                        approve: "aprovou",
                        deploy: "publicou",
                        validate: "validou",
                        verdict: "veredito",
                        reject: "devolveu",
                      } as Record<string, string>
                    )[String(e.type)] ?? "",
                  )}{" "}
                  {e.artifact}
                </span>
                <span className="faint spacer">{e.actor}</span>
              </div>
            ))}
          <span className="faint" style={{ fontSize: 12 }}>
            Custo de IA: {money(card.cost)}
          </span>
        </Panel>
      </div>
    </div>
  );
}
