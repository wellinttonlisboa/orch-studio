import { modelLabel } from "../../domain/models.ts";
// The review of a card inside the studio: overview, guided review by task, tests, findings, history and costs.
import { locale, money, t as tr, when } from "../i18n/index.ts";
import { Segmented } from "../components/segmented.tsx";
import { Stat } from "../components/kpi.tsx";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { CardDetail } from "../../domain/card.ts";
import {
  attention,
  duration,
  historyByDay,
  layers,
  markSeen,
  OUTSIDE,
  proven,
  ranking,
  sectionOf,
  seenLayers,
  type Attention,
  type CardReview,
  type HistoryFilter,
  type Layer,
  type ReviewFinding,
  type ReviewTest,
  type Section,
  type TimelineRow,
} from "../../domain/review.ts";
import { Empty } from "../components/common.tsx";
import { LEVEL_LABEL, Rail, RailItem, RefChip, RichText } from "../components/blocks.tsx";
import { FileDiff, FileList, sameFile } from "../components/diff.tsx";
import { TraceGraphView } from "../components/trace.tsx";
import { byFolder } from "../../domain/change.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { usePrefs } from "../prefs.ts";
import { href, Link, navigate } from "../router/index.ts";

type At = { section: string | null; layer: string | null; file: string | null };
const ALL = "all";

const SECTION_LABEL: Record<Section, string> = {
  overview: "Visão geral",
  guided: "Revisão guiada",
  tests: "Testes",
  findings: "Achados",
  history: "Histórico",
  costs: "Custos",
};
const SECTION_ICON: Record<Section, Parameters<typeof Icon>[0]["name"]> = {
  overview: "target",
  guided: "code",
  tests: "test",
  findings: "alert",
  history: "clock",
  costs: "coin",
};
const ARTIFACT_LABEL: Record<string, string> = {
  feature: "Card refinado",
  bug: "Diagnóstico do bug",
  analysis: "Análise técnica",
  test_design: "Plano de testes",
  tasks: "Plano de desenvolvimento",
  prompts: "Prompts",
  review: "Code review",
  test_report: "Relatório de testes",
  signoff: "Parecer de finalização",
  release: "Release",
  postmortem: "Postmortem",
};
const artifactLabel = (a: string) => tr(ARTIFACT_LABEL[a.replace(/-/g, "_")] ?? a);
const PHASE_NAME: Record<string, string> = {
  planning: "Planejamento",
  implementation: "Implementação",
  quality: "Qualidade",
  release: "Release",
  other: "Outros",
};
const CAUSE_LABEL: Record<string, string> = {
  review: "correções do review",
  defects: "correções de testes",
  retry: "nova tentativa",
  failure: "execução que falhou",
  rejected: "documento devolvido",
  answers: "dúvidas respondidas",
  rerun: "rodou de novo",
};
const testTone = (status: string) => (status === "passed" ? "ok" : status === "failed" ? "bad" : "");
const findingTone = (status: string) => (status === "open" ? "you" : status === "fixed" ? "ok" : "");
const STATUS_LABEL: Record<string, string> = {
  passed: "passou",
  failed: "falhou",
  "not run": "não rodou",
  skipped: "pulado",
  open: "aberto",
  fixed: "corrigido",
  accepted: "aceito",
  done: "feita",
  pending: "pendente",
  doing: "em andamento",
  approved: "aprovado",
  draft: "rascunho",
};
const statusLabel = (s: string) => tr(STATUS_LABEL[s] ?? s);

export function ReviewView({ pid, card, at }: { pid: string; card: CardDetail; at: At }) {
  const studio = useStudio();
  const [review, setReview] = useState<CardReview | null>(null);
  const [error, setError] = useState("");

  // reload when the card moves (a build step, a fix, a decision), so the review follows the work
  const stamp = `${card.phase}:${card.timeline.length}:${card.workflow.activities.length}:${card.tasks.filter((t) => t.status === "done").length}`;
  useEffect(() => {
    studio.api
      .review(pid, card.id)
      .then((r) => {
        setReview(r);
        setError("");
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [pid, card.id, stamp, studio]);

  if (error) return <Empty fill icon="code" title={tr("Não deu para montar a revisão")} text={error} />;
  if (!review) return <Empty fill icon="spinner" title={tr("Carregando…")} />;

  const section = sectionOf(at.section);
  const go = (s: Section, more: { layer?: string; file?: string } = {}) =>
    navigate(href.review(pid, card.id, { s, ...more }));
  const counts: Record<Section, ReactNode> = {
    overview: null,
    guided: review.files.length || null,
    tests: review.tests.length
      ? `${review.tests.filter((t) => t.status === "passed").length}/${review.tests.length}`
      : null,
    findings: review.findings.filter((f) => f.status === "open").length || null,
    history: review.timeline.length || null,
    costs: review.costs.summary.cost ? money(review.costs.summary.cost) : null,
  };

  return (
    <div className="rv">
      <nav className="rv-nav" aria-label={tr("Seções da revisão")}>
        {(Object.keys(SECTION_LABEL) as Section[]).map((s) => (
          <Link
            key={s}
            to={href.review(pid, card.id, { s })}
            className={`rv-nav-item ${s === section ? "on" : ""}`}
            aria-current={s === section ? "page" : undefined}
          >
            <Icon name={SECTION_ICON[s]} size={14} />
            <span>{tr(SECTION_LABEL[s])}</span>
            {counts[s] !== null && <span className={`rv-count ${s === "findings" ? "you" : ""}`}>{counts[s]}</span>}
          </Link>
        ))}
      </nav>
      <div className="rv-body">
        {section === "overview" && <Overview pid={pid} card={card.id} review={review} go={go} />}
        {section === "guided" && <Guided pid={pid} card={card} review={review} layerId={at.layer} file={at.file} />}
        {section === "tests" && <Tests review={review} />}
        {section === "findings" && <Findings review={review} go={go} />}
        {section === "history" && <History review={review} />}
        {section === "costs" && <Costs review={review} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- overview

const ATTENTION: Record<Attention["kind"], { text: string; tone: string; icon: Parameters<typeof Icon>[0]["name"] }> = {
  gate: { text: "Documento esperando sua decisão", tone: "you", icon: "user" },
  finding: { text: "Achado aberto", tone: "you", icon: "alert" },
  failing: { text: "Teste falhando", tone: "bad", icon: "close" },
  untested: { text: "Critério sem teste", tone: "bad", icon: "target" },
  accepted: { text: "Achado aceito sem correção", tone: "", icon: "check" },
  uncommitted: { text: "Arquivo sem commit", tone: "you", icon: "branch" },
  outside: { text: "Arquivo fora do plano", tone: "", icon: "files" },
  reservations: { text: "Parecer aprovado com ressalvas", tone: "you", icon: "alert" },
};

function Overview({
  pid,
  card,
  review,
  go,
}: {
  pid: string;
  card: string;
  review: CardReview;
  go: (s: Section, more?: { layer?: string; file?: string }) => void;
}) {
  const items = attention(review);
  const p = proven(review);
  const s = review.costs.summary;
  const added = review.files.reduce((n, f) => n + f.added, 0);
  const removed = review.files.reduce((n, f) => n + f.removed, 0);
  const open = review.findings.filter((f) => f.status === "open").length;
  const passed = review.tests.filter((t) => t.status === "passed").length;
  const testStatus = new Map(review.tests.map((t) => [t.id, t.status]));
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="rv-stats" style={{ "--n": 6 } as CSSProperties}>
        <Stat
          label={tr("Arquivos")}
          value={review.files.length}
          sub={
            <span className="mono">
              <span className="add-ink">+{added}</span> <span className="del-ink">−{removed}</span>
            </span>
          }
          onClick={() => go("guided")}
        />
        <Stat
          label={tr("Critérios provados")}
          value={`${p.proven}/${p.total}`}
          tone={p.total && p.proven === p.total ? "ok" : undefined}
          onClick={() => go("tests")}
        />
        <Stat
          label={tr("Testes")}
          value={`${passed}/${review.tests.length}`}
          tone={review.tests.some((t) => t.status === "failed") ? "bad" : undefined}
          onClick={() => go("tests")}
        />
        <Stat
          label={tr("Achados abertos")}
          value={open}
          tone={open ? "you" : undefined}
          onClick={() => go("findings")}
        />
        <Stat
          label={tr("Lead time")}
          value={s.leadSeconds ? duration(s.leadSeconds) : "—"}
          sub={s.waitingSeconds ? tr("{t} de espera", { t: duration(s.waitingSeconds) }) : undefined}
          onClick={() => go("costs")}
        />
        <Stat
          label={tr("Custo de IA")}
          value={money(s.cost)}
          sub={s.cost ? tr("{p}% retrabalho", { p: Math.round(s.reworkShare * 100) }) : undefined}
          onClick={() => go("costs")}
        />
      </div>

      {(review.summary.delivers || review.summary.problem) && (
        <section className="card rv-card">
          {review.summary.problem && (
            <>
              <h3 className="rv-h">{tr("Antes")}</h3>
              <RichText text={review.summary.problem} />
            </>
          )}
          {review.summary.delivers && (
            <>
              <h3 className="rv-h">{tr("O que o card entrega")}</h3>
              <RichText text={review.summary.delivers} />
            </>
          )}
        </section>
      )}

      <section className="col" style={{ gap: 10 }}>
        <h3 className="rv-h">{tr("Precisa da sua atenção")}</h3>
        {!items.length ? (
          <div className="card rv-card row" style={{ gap: 10 }}>
            <Icon name="check" size={14} />
            <span>{tr("Nada pendente: código, testes e achados em dia.")}</span>
          </div>
        ) : (
          <Rail>
            {items.map((a) => {
              const meta = ATTENTION[a.kind];
              const files = a.kind === "uncommitted" || a.kind === "outside";
              return (
                <RailItem
                  key={a.kind}
                  marker={<Icon name={meta.icon} size={11} />}
                  tone={meta.tone}
                  head={
                    <>
                      <b>{tr(meta.text)}</b>
                      {a.ids.length > 0 && <span className="faint">{a.ids.length}</span>}
                      <button className="btn sm spacer" onClick={() => go(a.section, files ? { layer: ALL } : {})}>
                        {tr("Ver")}
                      </button>
                    </>
                  }
                >
                  {a.ids.length > 0 && (
                    <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                      {a.ids.slice(0, 12).map((id) =>
                        files || a.kind === "gate" ? (
                          <span key={id} className="chip mono">
                            {a.kind === "gate" ? artifactLabel(id) : id}
                          </span>
                        ) : (
                          <RefChip key={id} id={id} />
                        ),
                      )}
                      {a.ids.length > 12 && <span className="faint">+{a.ids.length - 12}</span>}
                    </div>
                  )}
                </RailItem>
              );
            })}
          </Rail>
        )}
      </section>

      {review.criteria.length > 0 && (
        <section className="col" style={{ gap: 10 }}>
          <h3 className="rv-h">{tr("Critérios e os testes que os provam")}</h3>
          <Rail>
            {review.criteria.map((c) => {
              const m = criterionMark(
                c.id,
                c.tests.map((t) => testStatus.get(t) ?? ""),
              );
              return (
                <RailItem
                  key={c.id}
                  refId={c.id}
                  marker={m.marker}
                  tone={m.tone}
                  head={
                    <>
                      <RefChip id={c.id} />
                      <span className={`rv-proof ${m.tone}`}>{tr(m.label)}</span>
                    </>
                  }
                  foot={
                    c.tests.length > 0 && (
                      <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                        {c.tests.map((t) => (
                          <TestRef key={t} id={t} status={testStatus.get(t) ?? ""} />
                        ))}
                      </span>
                    )
                  }
                >
                  <RichText text={c.text} />
                </RailItem>
              );
            })}
          </Rail>
        </section>
      )}
    </div>
  );
}

/** One marker per criterion, never "!": a check when proven, an x when a test fails, its number otherwise. */
function criterionMark(id: string, statuses: string[]): { marker: ReactNode; tone: string; label: string } {
  const n = /-(\d+)$/.exec(id)?.[1] ?? "";
  if (!statuses.length) return { marker: n, tone: "bad", label: "sem teste" };
  if (statuses.some((s) => s === "failed"))
    return { marker: <Icon name="close" size={10} stroke={3} />, tone: "bad", label: "teste falhando" };
  if (statuses.every((s) => s === "passed"))
    return { marker: <Icon name="check" size={11} stroke={3} />, tone: "ok", label: "provado" };
  return { marker: n, tone: "", label: "testes não rodaram" };
}

/** A test id that opens the test, with a dot for how it last ran. */
function TestRef({ id, status }: { id: string; status: string }) {
  return (
    <span className="rv-testref" title={statusLabel(status || "not run")}>
      <span className={`rv-testref-dot ${testTone(status)}`} />
      <RefChip id={id} />
    </span>
  );
}

// ------------------------------------------------------------------------------------------- guided review

type Tab = "changes" | "tests" | "findings" | "commits" | "prompt";

function Guided({
  pid,
  card,
  review,
  layerId,
  file,
}: {
  pid: string;
  card: CardDetail;
  review: CardReview;
  layerId: string | null;
  file: string | null;
}) {
  const list = useMemo(() => layers(review), [review]);
  const [seen, setSeen] = useState(() => seenLayers(card.id));
  const [tab, setTab] = useState<Tab>("changes");
  const { codeTheme } = usePrefs();
  const all: Layer = useMemo(
    () => ({
      id: ALL,
      title: "",
      status: "",
      files: review.files,
      criteria: [],
      tests: review.tests,
      findings: review.findings,
      issues: review.issues,
      commits: review.commits,
      activities: [],
      prompt: null,
      added: review.files.reduce((n, f) => n + f.added, 0),
      removed: review.files.reduce((n, f) => n + f.removed, 0),
    }),
    [review],
  );
  const options = [...list, all];
  const current = options.find((l) => l.id === layerId) ?? (file ? all : (list.find((l) => l.files.length) ?? all));
  const index = options.indexOf(current);
  const pick = (id: string, path?: string) =>
    navigate(href.review(pid, card.id, { s: "guided", layer: id, file: path }), true);

  useEffect(() => setTab("changes"), [current.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input,textarea,select,[contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" && index < options.length - 1) pick(options[index + 1]!.id);
      if (e.key === "k" && index > 0) pick(options[index - 1]!.id);
      if (e.key === "v" && current.id !== ALL) setSeen(markSeen(card.id, current.id, !seen.has(current.id)));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!review.files.length) {
    return (
      <Empty
        fill
        icon="code"
        title={tr("Nada para revisar ainda")}
        text={tr(
          "A revisão guiada começa quando a implementação mudar arquivos: cada task vira uma camada, com o diff, os testes e os achados dela.",
        )}
      />
    );
  }
  const ordered = byFolder(current.files).flatMap((g) => g.files);
  const selected = ordered.find((f) => f.path === file) ?? ordered[0];
  const name = (l: Layer) =>
    l.id === ALL ? tr("Todos os arquivos") : l.id === OUTSIDE ? tr("Fora do plano") : plain(l.title) || l.id;
  const done = list.filter((l) => seen.has(l.id)).length;
  const runs = current.activities;
  const fixes = runs.filter((a) => a.rework).length;

  return (
    <div className="rv-guided">
      <aside className="card rv-layers" aria-label={tr("Camadas da revisão")}>
        <div className="rv-layers-head">
          <span className="faint">{tr("{done} de {total} revisadas", { done, total: list.length })}</span>
          <span className="rv-progress">
            <span style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} />
          </span>
        </div>
        {options.map((l, i) => (
          <button
            key={l.id}
            className={`rv-layer ${l.id === current.id ? "on" : ""} ${seen.has(l.id) ? "seen" : ""} ${l.id === ALL ? "all" : ""}`}
            onClick={() => pick(l.id)}
          >
            <span className="rv-layer-mark">
              {seen.has(l.id) ? (
                <Icon name="check" size={10} stroke={3} />
              ) : l.id === ALL ? (
                <Icon name="files" size={10} />
              ) : (
                i + 1
              )}
            </span>
            <span className="col" style={{ gap: 2, minWidth: 0, flex: 1 }}>
              <span className="rv-layer-title">{name(l)}</span>
              <span className="faint mono" style={{ fontSize: 11 }}>
                {l.id !== ALL && l.id !== OUTSIDE && `${l.id} · `}
                {tr("{n} arquivo(s)", { n: l.files.length })}
                {l.files.length > 0 && (
                  <>
                    {" "}
                    · <span className="add-ink">+{l.added}</span> <span className="del-ink">−{l.removed}</span>
                  </>
                )}
              </span>
            </span>
            {l.findings.some((f) => f.status === "open") && (
              <span className="dot" style={{ background: "var(--you)" }} title={tr("Achado aberto")} />
            )}
          </button>
        ))}
        <div className="rv-keys faint">
          <span>
            <kbd>J</kbd>
            <kbd>K</kbd> {tr("camada")}
          </span>
          <span>
            <kbd>V</kbd> {tr("revisada")}
          </span>
        </div>
      </aside>

      <section className="col" style={{ gap: 12, minWidth: 0 }}>
        <header className="col" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            {current.id !== ALL && current.id !== OUTSIDE ? <RefChip id={current.id} /> : <b>{name(current)}</b>}
            {current.status && (
              <span className={`chip ${current.status === "done" ? "ok" : ""}`}>{statusLabel(current.status)}</span>
            )}
            <span className="faint mono" style={{ fontSize: 12 }}>
              {tr("{n} arquivo(s)", { n: current.files.length })}
              {current.files.length > 0 && (
                <>
                  {" "}
                  · <span className="add-ink">+{current.added}</span>{" "}
                  <span className="del-ink">−{current.removed}</span>
                </>
              )}
            </span>
            {current.id !== ALL && current.files.length > 0 && (
              <button
                className={`btn sm spacer ${seen.has(current.id) ? "" : "primary"}`}
                data-hint={seen.has(current.id) ? tr("Desmarcar") : tr("Marcar como revisada")}
                data-hint-sub={tr("Só para você saber onde parou: não aprova nem muda nada no card")}
                onClick={() => setSeen(markSeen(card.id, current.id, !seen.has(current.id)))}
              >
                <Icon name="check" size={12} />
                {seen.has(current.id) ? tr("Revisada") : tr("Marcar como revisada")}
              </button>
            )}
          </div>
          {current.id !== ALL && current.id !== OUTSIDE && current.title && (
            <p className="rv-layer-text">
              <RichText inline text={current.title} />
            </p>
          )}
          <p className="faint rv-guide">
            {current.id === OUTSIDE
              ? tr(
                  "Arquivos que mudaram sem estar no plano de nenhuma task: confira se deviam mudar, ou se algo escapou do plano.",
                )
              : current.id === ALL
                ? tr("Todos os arquivos do card de uma vez, como num diff comum.")
                : tr(
                    "Uma task por vez: o critério que ela prova, como os agentes a fizeram e o diff. Ao terminar, marque como revisada e siga para a próxima (J/K).",
                  )}
          </p>
        </header>

        {current.id !== ALL && (
          <div className="rv-layer-facts">
            <div className="col" style={{ gap: 6 }}>
              <span className="stat-label">{tr("O que prova")}</span>
              <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                {current.criteria.length ? (
                  current.criteria.map((c) => <RefChip key={c} id={c} />)
                ) : (
                  <span className="faint">—</span>
                )}
              </span>
            </div>
            <div className="col" style={{ gap: 6 }}>
              <span className="stat-label">{tr("Como foi feita")}</span>
              <span className="faint" style={{ fontSize: 12.5 }}>
                {runs.length
                  ? [
                      tr("{n} execução(ões)", { n: runs.length }),
                      [...new Set(runs.map((a) => a.model).filter(Boolean))].join(", "),
                      money(runs.reduce((n, a) => n + a.cost, 0)),
                      fixes ? tr("{n} correção(ões) pedida(s)", { n: fixes }) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : tr("sem execução registrada")}
              </span>
            </div>
          </div>
        )}

        <Segmented
          tabs
          className="rv-tabs"
          label={tr("O que ver")}
          value={tab}
          onChange={setTab}
          options={(
            [
              ["changes", tr("Mudanças"), current.files.length],
              ["tests", tr("Testes"), current.tests.length],
              ["findings", tr("Achados"), current.findings.length + current.issues.length],
              ["commits", tr("Commits"), current.commits.length],
              ...(current.prompt ? [["prompt", tr("Prompt"), null]] : []),
            ] as [Tab, string, number | null][]
          )
            .filter(([key, , n]) => key === "changes" || n !== 0)
            .map(([key, label, n]) => ({
              value: key,
              label,
              after: n !== null ? <span className="rv-count">{n}</span> : null,
            }))}
        />

        {tab === "changes" &&
          (selected ? (
            <div className="code-review">
              <FileList files={current.files} selected={selected.path} onPick={(p) => pick(current.id, p)} />
              <FileDiff
                key={selected.path}
                pid={pid}
                file={selected}
                theme={codeTheme}
                findings={review.findings.filter((f) => f.file && sameFile(selected.path, f.file))}
              />
            </div>
          ) : (
            <Empty
              icon="code"
              title={tr("Esta task ainda não mudou arquivos")}
              text={
                current.status === "done"
                  ? tr("A task foi concluída sem alterar arquivos.")
                  : tr("Os arquivos aparecem aqui quando a implementação desta task começar.")
              }
            />
          ))}
        {tab === "tests" &&
          (current.tests.length ? (
            <TestList tests={current.tests} />
          ) : (
            <Empty icon="check" title={tr("Nenhum teste ligado a esta camada")} />
          ))}
        {tab === "findings" &&
          (current.findings.length || current.issues.length ? (
            <FindingList
              findings={current.findings}
              issues={current.issues}
              onOpen={(f) => pick(current.id, matchFile(current, f.file))}
            />
          ) : (
            <Empty icon="check" title={tr("Sem achados nesta camada")} />
          ))}
        {tab === "commits" &&
          (current.commits.length ? (
            <CommitList commits={current.commits} />
          ) : (
            <Empty icon="branch" title={tr("Nenhum commit cita esta camada")} />
          ))}
        {tab === "prompt" && current.prompt && (
          <section className="card rv-card">
            <div className="row" style={{ gap: 8, marginBottom: 8 }}>
              <b>{current.prompt.title || current.prompt.name}</b>
              <span className="chip">{statusLabel(current.prompt.status)}</span>
            </div>
            <RichText text={current.prompt.text.replace(/^---\n[\s\S]*?\n---\n/, "")} />
          </section>
        )}
      </section>
    </div>
  );
}

/** A task title as plain text for the layer list: no markdown marks, cut at the first sentence. */
const plain = (text: string) =>
  text
    .replace(/[`*_]/g, "")
    .split(/(?<=[.:;])\s/)[0]!
    .replace(/[.:;]$/, "");

const matchFile = (layer: Layer, mention: string) =>
  layer.files.find((f) => mention && sameFile(f.path, mention))?.path;

// ------------------------------------------------------------------------------------------- tests

function TestList({ tests }: { tests: ReviewTest[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="card list">
      {tests.map((t) => (
        <div key={t.id} className="col" style={{ gap: 0 }}>
          <button
            className="rv-test"
            onClick={() => setOpen(open === t.id ? null : t.id)}
            aria-expanded={open === t.id}
            disabled={!t.log}
          >
            <RefChip id={t.id} />
            {t.level && <span className="chip">{tr(LEVEL_LABEL[t.level] ?? t.level.toUpperCase())}</span>}
            <span className="rv-test-scenario">{t.scenario}</span>
            <span className={`rv-test-status ${testTone(t.status)}`}>{statusLabel(t.status)}</span>
            <span className="faint" style={{ fontSize: 11.5 }}>
              {[t.suite, when(t.ranAt)].filter(Boolean).join(" · ")}
            </span>
            {t.log && <Icon name="down" size={12} />}
          </button>
          {open === t.id && <pre className="rv-log">{t.log}</pre>}
        </div>
      ))}
    </div>
  );
}

function Tests({ review }: { review: CardReview }) {
  if (!review.tests.length && !review.criteria.length) {
    return (
      <Empty
        fill
        icon="check"
        title={tr("Ainda sem testes")}
        text={tr("Os testes aparecem quando o plano de testes for escrito.")}
      />
    );
  }
  const byId = new Map(review.tests.map((t) => [t.id, t]));
  const linked = new Set(review.criteria.flatMap((c) => c.tests));
  const loose = review.tests.filter((t) => !linked.has(t.id));
  const levels = new Map<string, { total: number; passed: number; failed: number }>();
  for (const t of review.tests) {
    const l = levels.get(t.level || "other") ?? { total: 0, passed: 0, failed: 0 };
    l.total++;
    if (t.status === "passed") l.passed++;
    if (t.status === "failed") l.failed++;
    levels.set(t.level || "other", l);
  }
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="rv-stats" style={{ "--n": Math.max(levels.size, 2) } as CSSProperties}>
        {[...levels].map(([level, l]) => (
          <Stat
            key={level}
            label={tr(LEVEL_LABEL[level] ?? level.toUpperCase())}
            value={`${l.passed}/${l.total}`}
            tone={l.failed ? "bad" : l.passed === l.total ? "ok" : undefined}
            sub={l.failed ? tr("{n} falhando", { n: l.failed }) : undefined}
          />
        ))}
      </div>
      <TraceGraphView review={review} />
      <h3 className="rv-h">{tr("Testes por critério")}</h3>
      <Rail>
        {review.criteria.map((c) => {
          const tests = c.tests.map((t) => byId.get(t)).filter((t): t is ReviewTest => !!t);
          const m = criterionMark(
            c.id,
            tests.map((t) => t.status),
          );
          return (
            <RailItem
              key={c.id}
              refId={c.id}
              marker={m.marker}
              tone={m.tone}
              head={
                <>
                  <RefChip id={c.id} />
                  <span className={`rv-proof ${m.tone}`}>{tr(m.label)}</span>
                  <span className="faint" style={{ fontSize: 12 }}>
                    {tr("{n} teste(s)", { n: tests.length })}
                  </span>
                </>
              }
            >
              <RichText text={c.text} />
              {tests.length ? (
                <div style={{ marginTop: 10 }}>
                  <TestList tests={tests} />
                </div>
              ) : (
                <p className="faint" style={{ marginTop: 8 }}>
                  {tr("Nenhum teste prova este critério.")}
                </p>
              )}
            </RailItem>
          );
        })}
      </Rail>
      {loose.length > 0 && (
        <section className="col" style={{ gap: 10 }}>
          <h3 className="rv-h">{tr("Testes sem critério")}</h3>
          <TestList tests={loose} />
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- findings

function FindingList({
  findings,
  issues,
  onOpen,
}: {
  findings: ReviewFinding[];
  issues: CardReview["issues"];
  onOpen: (f: { file: string; line: number | null }) => void;
}) {
  return (
    <div className="col" style={{ gap: 14 }}>
      {findings.length > 0 && (
        <Rail>
          {findings.map((f) => (
            <RailItem
              key={f.id}
              refId={f.id}
              marker={f.status === "fixed" ? <Icon name="check" size={11} stroke={3} /> : "!"}
              tone={findingTone(f.status)}
              head={
                <>
                  <span className="mono" style={{ fontWeight: 600 }}>
                    {f.id}
                  </span>
                  {f.severity && <span className="chip">{f.severity}</span>}
                  <span className={`chip ${findingTone(f.status)}`}>{statusLabel(f.status)}</span>
                  {f.step && <RefChip id={f.step} />}
                </>
              }
              foot={
                f.file && (
                  <button className="file-link mono" onClick={() => onOpen(f)} title={tr("Ver na revisão guiada")}>
                    {f.file}
                    {f.line ? `:${f.line}` : ""}
                  </button>
                )
              }
            >
              <RichText text={f.text} />
            </RailItem>
          ))}
        </Rail>
      )}
      {issues.length > 0 && (
        <section className="col" style={{ gap: 8 }}>
          <h3 className="rv-h">{tr("Análise estática")}</h3>
          <div className="card list">
            {issues.map((i, n) => (
              <button key={n} className="rv-test" onClick={() => onOpen(i)}>
                <span className="chip">{i.severity || i.tool}</span>
                <span className="mono faint" style={{ fontSize: 11.5 }}>
                  {i.rule}
                </span>
                <span className="rv-test-scenario">{i.message}</span>
                <span className="mono faint" style={{ fontSize: 11.5 }}>
                  {i.file}
                  {i.line ? `:${i.line}` : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

type FindingFilter = "all" | "open" | "fixed" | "accepted";

function Findings({
  review,
  go,
}: {
  review: CardReview;
  go: (s: Section, more?: { layer?: string; file?: string }) => void;
}) {
  const [filter, setFilter] = useState<FindingFilter>(
    review.findings.some((f) => f.status === "open") ? "open" : "all",
  );
  if (!review.findings.length && !review.issues.length) {
    return (
      <Empty fill icon="check" title={tr("Sem achados")} text={tr("O review ainda não rodou ou não encontrou nada.")} />
    );
  }
  const shown = review.findings.filter((f) => filter === "all" || f.status === filter);
  const count = (s: FindingFilter) =>
    s === "all" ? review.findings.length : review.findings.filter((f) => f.status === s).length;
  const open = (f: { file: string; line: number | null }) => {
    const hit = review.files.find((x) => f.file && sameFile(x.path, f.file));
    go("guided", { layer: ALL, file: hit?.path });
  };
  return (
    <div className="col" style={{ gap: 14 }}>
      <Segmented
        className="rv-tabs"
        label={tr("Quais achados")}
        value={filter}
        onChange={setFilter}
        options={(["open", "fixed", "accepted", "all"] as FindingFilter[]).map((k) => ({
          value: k,
          label: tr({ all: "Todos", open: "Abertos", fixed: "Corrigidos", accepted: "Aceitos" }[k]),
          after: <span className="rv-count">{count(k)}</span>,
        }))}
      />
      {shown.length || review.issues.length ? (
        <FindingList
          findings={shown}
          issues={filter === "all" || filter === "open" ? review.issues : []}
          onOpen={open}
        />
      ) : (
        <Empty icon="check" title={tr("Nenhum achado neste filtro")} />
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- history

function CommitList({ commits }: { commits: CardReview["commits"] }) {
  return (
    <div className="card list">
      {commits.map((c) => (
        <div key={c.short} className="row rv-commit">
          <span className="mono faint">{c.short}</span>
          <span className="rv-test-scenario">{c.subject}</span>
          {c.steps.map((s) => (
            <RefChip key={s} id={s} />
          ))}
          <span className="faint" style={{ fontSize: 11.5 }}>
            {[c.author, when(c.date)].filter(Boolean).join(" · ")}
          </span>
        </div>
      ))}
    </div>
  );
}

function describe(r: TimelineRow): { text: string; detail: string; note?: boolean } {
  const a = r.args;
  const s = (k: string) => String(a[k] ?? "");
  const who = s("who");
  switch (r.event) {
    case "activity":
      return {
        text: tr(a.ok ? "{key} terminou" : "{key} falhou", { key: s("key") }),
        detail: Number(a.cost) ? money(Number(a.cost)) : "",
      };
    case "blocked":
      return { text: tr("Bloqueado"), detail: s("message") };
    case "waiting":
      return { text: tr("Esperando o desenvolvedor"), detail: s("gate") ? artifactLabel(s("gate")) : s("message") };
    case "approve":
      return {
        text: tr("{who} aprovou {what}", { who: who || "—", what: artifactLabel(s("artifact")) }),
        detail: s("note"),
        note: true,
      };
    case "reject":
      return {
        text: tr("{who} devolveu {what}", { who: who || "—", what: artifactLabel(s("artifact")) }),
        detail: s("note"),
        note: true,
      };
    case "question_answered":
      return { text: tr("{who} respondeu {id}", { who: who || "—", id: s("question") }), detail: "" };
    case "answers_complete":
      return { text: tr("Dúvidas respondidas"), detail: "" };
    case "finding_accepted":
      return { text: tr("{who} aceitou {id}", { who: who || "—", id: s("finding") }), detail: s("note"), note: true };
    case "fix_requested":
      return {
        text: tr("{who} pediu correção de {ids}", { who: who || "—", ids: s("findings") }),
        detail: s("note"),
        note: true,
      };
    case "verdict":
      return { text: tr("{who} registrou o veredito", { who: who || "—" }), detail: s("verdict") };
    case "create":
      return { text: tr("Card criado"), detail: s("via") };
    default:
      return { text: r.event, detail: "" };
  }
}

function History({ review }: { review: CardReview }) {
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const days = historyByDay(review.timeline, filter);
  const tone = (k: TimelineRow["kind"]) =>
    k === "fail" ? "bad" : k === "wait" ? "you" : k === "developer" ? "ok" : "";
  const icon = (k: TimelineRow["kind"]): Parameters<typeof Icon>[0]["name"] =>
    k === "developer" ? "user" : k === "wait" ? "clock" : k === "fail" ? "close" : "sparkle";
  return (
    <div className="col" style={{ gap: 16 }}>
      {review.commits.length > 0 && (
        <section className="col" style={{ gap: 8 }}>
          <h3 className="rv-h">{tr("Commits")}</h3>
          <CommitList commits={review.commits} />
        </section>
      )}
      <div className="row" style={{ gap: 10 }}>
        <h3 className="rv-h">{tr("Linha do tempo")}</h3>
        <span className="spacer" />
        <Segmented
          className="rv-tabs"
          label={tr("O que mostrar")}
          value={filter}
          onChange={setFilter}
          options={(["all", "developer", "agent", "wait"] as HistoryFilter[]).map((f) => ({
            value: f,
            icon: ({ all: "list", developer: "user", agent: "sparkle", wait: "hourglass" } as const)[f],
            label: tr({ all: "Tudo", developer: "Decisões", agent: "Agentes", wait: "Esperas" }[f]),
          }))}
        />
      </div>
      {!days.length ? (
        <Empty fill icon="clock" title={tr("Nada registrado ainda")} />
      ) : (
        days.map(({ day, rows }) => (
          <section key={day} className="col" style={{ gap: 8 }}>
            <span className="stat-label">
              {day === "—"
                ? day
                : new Date(day + "T12:00:00").toLocaleDateString(locale(), {
                    weekday: "short",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
            </span>
            <div className="rv-compact">
              <Rail>
                {rows.map((r, i) => {
                  const d = describe(r);
                  return (
                    <RailItem
                      key={`${r.ts}${i}`}
                      marker={<Icon name={icon(r.kind)} size={11} />}
                      tone={tone(r.kind)}
                      head={
                        <>
                          <span className="rv-event">{d.text}</span>
                          {d.detail && !d.note && <span className="faint rv-event-detail">{d.detail}</span>}
                          <span className="faint mono spacer" style={{ fontSize: 11 }}>
                            {r.ts.slice(11, 16)}
                          </span>
                        </>
                      }
                    >
                      {d.note && d.detail && <RichText text={d.detail} />}
                    </RailItem>
                  );
                })}
              </Rail>
            </div>
          </section>
        ))
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- costs

function Bars({
  title,
  rows,
  label,
}: {
  title: string;
  rows: ReturnType<typeof ranking>;
  label: (k: string) => string;
}) {
  if (!rows.length) return null;
  return (
    <section className="card rv-card col" style={{ gap: 10 }}>
      <h3 className="rv-h">{title}</h3>
      {rows.map((r) => (
        <div
          key={r.key}
          className="rv-bar"
          title={`${label(r.key)} · ${money(r.cost)} · ${tr("{n} execução(ões)", { n: r.runs })}${r.rework ? ` · ${tr("retrabalho {v}", { v: money(r.rework) })}` : ""}`}
        >
          <span className="rv-bar-label">{label(r.key)}</span>
          <span className="rv-bar-track">
            <span className="rv-bar-fill" style={{ width: `${Math.max(r.share * 100, r.cost ? 1.5 : 0)}%` }}>
              {r.rework > 0 && (
                <span className="rv-bar-rework" style={{ width: `${(r.rework / (r.cost || 1)) * 100}%` }} />
              )}
            </span>
          </span>
          <span className="rv-bar-value mono">{money(r.cost)}</span>
        </div>
      ))}
    </section>
  );
}

function Costs({ review }: { review: CardReview }) {
  const s = review.costs.summary;
  const term = review.costs.terminal;
  if (!s.runs && !term.turns)
    return (
      <Empty
        fill
        icon="scale"
        title={tr("Nenhuma execução ainda")}
        text={tr("O custo aparece quando os agentes começarem a trabalhar no card.")}
      />
    );
  const causes = Object.fromEntries(Object.entries(s.causes).map(([k, v]) => [k, { ...v, rework: v.cost }]));
  const recent = [...review.costs.activities].reverse().slice(0, 30);
  const num = (v: number) =>
    new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(v);
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="rv-stats" style={{ "--n": 6 } as CSSProperties}>
        <Stat label={tr("Custo de IA")} value={money(s.cost)} sub={tr("{n} execução(ões)", { n: s.runs })} />
        <Stat
          label={tr("Retrabalho")}
          value={money(s.reworkCost)}
          tone={s.reworkShare > 0.25 ? "you" : undefined}
          sub={`${tr("{p}% do custo", { p: Math.round(s.reworkShare * 100) })} · ${tr("{n} execução(ões)", { n: s.reworkRuns })}`}
        />
        <Stat
          label={tr("Certo de primeira")}
          value={`${Math.round(s.firstPassYield * 100)}%`}
          sub={tr("atividades sem retrabalho")}
        />
        <Stat
          label={tr("Tokens")}
          value={num(s.tokensIn + s.tokensOut)}
          sub={tr("{i} entrada · {o} saída", { i: num(s.tokensIn), o: num(s.tokensOut) })}
        />
        <Stat
          label={tr("Lead time")}
          value={s.leadSeconds ? duration(s.leadSeconds) : "—"}
          sub={tr("agentes {t}", { t: duration(s.agentSeconds) })}
        />
        <Stat
          label={tr("Esperando o desenvolvedor")}
          value={duration(s.waitingSeconds)}
          tone={s.blockedSeconds ? "bad" : undefined}
          sub={s.blockedSeconds ? tr("bloqueado {t}", { t: duration(s.blockedSeconds) }) : undefined}
        />
      </div>
      <p className="faint" style={{ fontSize: 12 }}>
        {tr("Nos planos Pro e Max o custo é uma estimativa a preço de API.")}
      </p>
      {term.turns > 0 && (
        <section className="card rv-card col" style={{ gap: 8 }}>
          <h3 className="rv-h">{tr("Claude Code no terminal")}</h3>
          <div className="rv-stats" style={{ "--n": 4 } as CSSProperties}>
            <Stat
              label={tr("Turnos")}
              value={String(term.turns)}
              sub={term.seconds ? duration(term.seconds) : undefined}
            />
            <Stat
              label={tr("Tokens")}
              value={num(term.tokensIn + term.tokensOut + term.cacheRead + term.cacheWrite)}
              sub={tr("{i} entrada · {o} saída", { i: num(term.tokensIn), o: num(term.tokensOut) })}
            />
            <Stat label={tr("Cache lido")} value={num(term.cacheRead)} />
            <Stat label={tr("Cache gravado")} value={num(term.cacheWrite)} />
          </div>
          <span className="faint" style={{ fontSize: 12 }}>
            {tr(
              "Suas conversas com o Claude Code neste card, somadas pelo mod orch-studio nesta máquina. Sem valor em dólar: o Claude Code não informa o custo de cada turno.",
            )}
          </span>
        </section>
      )}
      {[s.phases, s.models, s.skills, causes].some((x) => Object.keys(x).length > 0) && (
        <p className="faint rv-legend-line" style={{ fontSize: 12 }}>
          {tr("Onde o custo foi parar. Cada barra separa")} <span className="rv-legend first" />{" "}
          {tr("a primeira passada")} {tr("de")} <span className="rv-legend rework" />{" "}
          {tr("o retrabalho (o que foi refeito depois de uma devolução, falha ou bloqueio).")}
        </p>
      )}
      <div className="rv-bars">
        <Bars title={tr("Por fase")} rows={ranking(s.phases)} label={(k) => tr(PHASE_NAME[k] ?? k)} />
        <Bars title={tr("Por modelo")} rows={ranking(s.models)} label={modelLabel} />
        <Bars title={tr("Por skill")} rows={ranking(s.skills)} label={(k) => k} />
        <Bars title={tr("Retrabalho por causa")} rows={ranking(causes)} label={(k) => tr(CAUSE_LABEL[k] ?? k)} />
      </div>
      <section className="col" style={{ gap: 8 }}>
        <h3 className="rv-h">{tr("Execuções")}</h3>
        <div className="card list">
          {recent.map((a, i) => (
            <div key={`${a.key}${a.end}${i}`} className="row rv-commit">
              <span className={`dot`} style={{ background: a.ok ? "var(--ok)" : "var(--bad)" }} />
              <span className="mono" style={{ fontSize: 12 }}>
                {a.key}
              </span>
              {a.step && <RefChip id={a.step} />}
              {a.rework && <span className="chip you">{tr(CAUSE_LABEL[a.cause] ?? a.cause)}</span>}
              <span className="rv-test-scenario" />
              <span className="faint" style={{ fontSize: 11.5 }}>
                {[a.model, duration(a.seconds), when(a.end)].filter(Boolean).join(" · ")}
              </span>
              <span className="mono" style={{ fontSize: 12 }}>
                {money(a.cost)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
