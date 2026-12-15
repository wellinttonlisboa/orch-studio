// One screen per part of the journey. Each shows the work of the agents and the decision of the developer.
import { money, t, when } from "../i18n/index.ts";
import { cn } from "../../shared/lib/cn.ts";
import { NextStep } from "../components/next-step.tsx";
import { Kpi } from "../components/kpi.tsx";
import { SegGroup } from "../../shared/ui/ds/seg-group.tsx";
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
import { Empty, Field, QuestionCard } from "../components/common.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import {
  checkChoiceClassName,
  optionChoiceClassName,
  radioChoiceClassName,
  stepListRowClassName,
} from "../../shared/ui/ds/choice.tsx";
import {
  liveFeedRowClassName,
  liveFeedRowIconClassName,
  runHistoryGridClassName,
  runHistoryHeaderClassName,
} from "../../shared/ui/ds/live-feed-row.tsx";
import {
  cardListDetailClassName,
  cardListDetailListClassName,
  cardListDetailPanelClassName,
  cardSplitClassName,
  cardSplitNarrowClassName,
  cardSplitWideClassName,
  cardStagingSplitClassName,
  grid3ClassName,
  grid4ClassName,
} from "../../shared/ui/ds/layout.tsx";
import {
  coverageGroupClassName,
  coverageGroupsClassName,
  coverageRowClassName,
  refLabelClassName,
} from "../../shared/ui/ds/block-rail.tsx";
import {
  cardClassName,
  cardSurfaceStripeStyle,
  verdictCtaLinkClassName,
  verdictHeroClassName,
  verdictIconClassName,
} from "../../shared/ui/ds/surface.tsx";
import { Banner } from "../../shared/ui/ds/banner.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { StatusChip } from "../../shared/ui/ds/status-chip.tsx";
import type { StatusTone } from "../../shared/ui/ds/tones.ts";
import { monoLogClassName, statusDotClassName } from "../../shared/ui/ds/indicator.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import {
  planDocMetaClassName,
  planDocRowClassName,
  planDocRowLinkClassName,
} from "../../shared/ui/ds/plan-doc-nav.tsx";
import { inlineChipClassName } from "../../shared/ui/ds/inline-chip.tsx";
import { useStudio, useStudioState } from "../context.tsx";
import type { ScreenProps } from "./card/screen-props.ts";
import { QuestionWizard } from "./Refine.tsx";
import { CriterionGist, DocSections, DocumentReader, RefChip, TestRail } from "../components/blocks.tsx";
import { href, Link } from "../router/index.ts";
import { CommitPanel } from "../components/commit.tsx";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

// ------------------------------------------------------------------------------------------- shared pieces

function DocumentView({
  doc,
  empty,
  card,
  pid,
  panel,
}: {
  doc: Document | undefined;
  empty: string;
  card: CardDetail;
  pid: string;
  /** List + detail layout: metadata and body inside one panel, continuous prose. */
  panel?: boolean;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  if (!doc) return <Empty icon="filetext" title={empty} text={t("ui.the.agent.writes.this.document.when")} />;
  if (panel) {
    return (
      <article className={cardClassName(undefined, "doc flex min-w-0 flex-col overflow-hidden")}>
        <header className="flex flex-wrap items-center gap-2 border-b border-line bg-panel-2 px-4 py-3 min-[1024px]:px-6">
          <DsIcon name="filetext" size={16} className="text-faint" />
          <span className="font-mono text-[12.5px] text-text-2">{doc.file}</span>
          {doc.skill && (
            <span className="text-xs text-faint">
              {t("ui.written.by.the.agent", { skill: doc.skill })} · {t("ui.words", { n: doc.words })}
            </span>
          )}
          {!doc.skill && <span className="text-xs text-faint">{t("ui.words", { n: doc.words })}</span>}
          <span className={inlineChipClassName({ tone: doc.status === "approved" ? "ok" : "you" })}>
            {doc.status === "approved" ? t("ui.approved.by", { who: doc.approvedBy ?? "?" }) : t("ui.draft")}
          </span>
          <span className="flex-1" />
          <button
            type="button"
            className={actionButtonClassName()}
            onClick={() => studio.openInEditor(pid, `${cardDir(card)}/${doc.file}`)}
            disabled={busy === "editor"}
          >
            <DsIcon name="code" size={16} />
            {t("ui.open.in.editor")}
          </button>
        </header>
        <div className="px-4 py-5 min-[1024px]:px-8 min-[1024px]:py-6">
          <div className="max-w-[760px]">
            <DocumentReader doc={doc} card={card} pid={pid} continuous />
          </div>
        </div>
      </article>
    );
  }
  return (
    <article className="flex flex-col gap-2.5 doc" style={{ gap: 14 }}>
      <div className={planDocMetaClassName("flex flex-wrap items-center gap-2.5 text-[12.5px] text-faint")}>
        <span className="font-mono" style={{ color: "var(--text-2)" }}>
          {doc.file}
        </span>
        {doc.skill && <span>{t("ui.written.by.the.agent", { skill: doc.skill })}</span>}
        <span>{t("ui.words", { n: doc.words })}</span>
        <span className={inlineChipClassName({ tone: doc.status === "approved" ? "ok" : "you" })}>
          {doc.status === "approved" ? t("ui.approved.by", { who: doc.approvedBy ?? "?" }) : t("ui.draft")}
        </span>
      </div>
      <div className={cardClassName({ pad: true })}>
        <DocumentReader doc={doc} card={card} pid={pid} />
      </div>
    </article>
  );
}

function QuestionsPanel({
  pid,
  card,
  targets,
  title = t("ui.your.decision"),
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
    <section className={cardClassName({ pad: true, you: true }, "flex flex-col gap-3")}>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className={statusDotClassName()} style={{ background: "var(--you)" }} />
        <h2>{title}</h2>
        <span className="ml-auto" style={{ fontSize: 12, color: "#b9a67f" }}>
          {t("ui.of.answered", { done: all.length - open.length, total: all.length })}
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

function Panel({ title, children, icon }: { title: string; children: ReactNode; icon?: DsIconName }) {
  return (
    <section className={cardClassName({ pad: true }, "flex flex-col gap-3")}>
      <h3 className="flex flex-wrap items-center gap-2.5" style={{ gap: 8 }}>
        {icon && <DsIcon name={icon} size={16} />}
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
    analysis: t("ui.technical.analysis"),
    "test-design": t("ui.test.plan"),
    tasks: t("ui.development.plan"),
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

  let next: { icon: DsIconName; tone: string; title: string; text: string; action?: ReactNode };
  if (running)
    next = {
      icon: "spinner",
      tone: "agent",
      title: t("ui.the.agents.are.planning"),
      text: t("ui.the.analysis.test.plan.and.development"),
      action: (
        <Link className={actionButtonClassName()} to={href.live(pid, card.id)}>
          <DsIcon name="play" size={16} />
          {t("ui.watch.live")}
        </Link>
      ),
    };
  else if (open.length)
    next = {
      icon: "help",
      tone: "you",
      title: t("ui.answer.planning.question.answer.planning.questions", { n: open.length }),
      text: t("ui.answers.apply.to.the.analysis.and"),
    };
  else if (decision && here)
    next = {
      icon: "check",
      tone: "you",
      title: t("ui.check.the.three.documents.and.approve"),
      text: t("ui.open.each.one.from.the.steps"),
    };
  else if (docs.length && docs.every((d) => d.status === "approved"))
    next = {
      icon: "check",
      tone: "ok",
      title: t("ui.planning.approved"),
      text: t("ui.prompts.and.implementation.go.on.from"),
    };
  else if (docs.length)
    next = {
      icon: "play",
      tone: "ready",
      title: t("ui.planning.in.progress"),
      text: t("ui.the.drafts.are.already.here.the"),
    };
  else
    next = {
      icon: "hourglass",
      tone: "",
      title: t("ui.planning.hasn.t.started.yet"),
      text: t("ui.it.starts.after.refinement.is.approved"),
    };

  return (
    <div className="flex flex-col gap-2.5" style={{ gap: 18 }}>
      <NextStep pid={pid} card={card} next={next} />
      <div className={cardSplitClassName()}>
        <div className={cardSplitWideClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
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
              icon="filetext"
              title={t("ui.not.written.yet", { doc: labels[tab] ?? tab })}
              text={t("ui.the.agent.writes.this.document.when")}
            />
          )}
        </div>
        <aside className={cardSplitNarrowClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
          <section className={cardClassName({ pad: true }, "flex flex-col gap-2.5")}>
            <h3 className="flex flex-wrap items-center gap-2.5" style={{ gap: 8 }}>
              <DsIcon name="filetext" size={16} />
              {t("ui.documents")}
            </h3>
            {planDocs.map((name) => {
              const d = docs.find((x) => x.name === name);
              return (
                <div key={name} className={planDocRowClassName()}>
                  <span
                    className={statusDotClassName()}
                    style={{ background: !d ? "var(--line-2)" : d.status === "approved" ? "var(--ok)" : "var(--you)" }}
                  />
                  <Link
                    className={planDocRowLinkClassName(name === tab)}
                    to={href.card(pid, card.id, "plan", name as PhaseKey)}
                  >
                    {labels[name]}
                  </Link>
                  {d ? (
                    <>
                      <button
                        className="inline-grid size-[30px] place-items-center rounded-lg border border-transparent bg-transparent p-0 text-muted transition-colors hover:border-line-2 hover:bg-[#18203d] hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-agent focus-visible:outline-offset-1"
                        title={t("ui.read.document")}
                        aria-label={t("ui.read.document")}
                        onClick={() => setReading(d.name)}
                      >
                        <DsIcon name="filetext" size={16} />
                      </button>
                      <button
                        className="inline-grid size-[30px] place-items-center rounded-lg border border-transparent bg-transparent p-0 text-muted transition-colors hover:border-line-2 hover:bg-[#18203d] hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-agent focus-visible:outline-offset-1"
                        title={t("ui.open.in.editor")}
                        aria-label={t("ui.open.in.editor")}
                        onClick={() => studio.openInEditor(pid, `${cardDir(card)}/${d.file}`)}
                        disabled={busy === "editor"}
                      >
                        <DsIcon name="code" size={16} />
                      </button>
                    </>
                  ) : (
                    <span className="text-faint text-xs">{t("ui.not.yet")}</span>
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
          subtitle={t("ui.words", { n: reader.words })}
          icon={<DsIcon name="filetext" />}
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
    <section className={cardClassName({ pad: true }, "flex flex-col gap-2.5")}>
      <div className="flex flex-wrap items-center gap-2">
        <DsIcon name="check" size={16} />
        <h3>{t("ui.criteria.coverage")}</h3>
        <span className={inlineChipClassName({ tone: gaps.length ? "you" : "ok" }, "ml-auto")}>
          {gaps.length ? t("ui.gap.gaps", { n: gaps.length }) : t("ui.complete")}
        </span>
      </div>
      <span className="text-faint" style={{ fontSize: 12 }}>
        {t("ui.each.acceptance.criterion.needs.a.task")}
      </span>
      {rows.map(({ c, tasks, tests }) => (
        <div key={c.id} className={coverageRowClassName()}>
          <div className="flex min-w-0 flex-nowrap items-start gap-2">
            <RefChip id={c.id} />
            <CriterionGist id={c.id} text={c.text} gist={criterionGist(c.text)} />
          </div>
          <div className={coverageGroupsClassName()}>
            <span className={coverageGroupClassName()}>
              <span className={refLabelClassName()}>{t("ui.tasks.2")}</span>
              {tasks.length ? (
                tasks.map((t) => <RefChip key={t} id={t} />)
              ) : (
                <span className={inlineChipClassName({ tone: "you", coverage: true })}>{t("ui.no.task.2")}</span>
              )}
            </span>
            <span className={coverageGroupClassName()}>
              <span className={refLabelClassName()}>{t("ui.tests.2")}</span>
              {tests.length ? (
                tests.map((t) => <RefChip key={t} id={t} />)
              ) : (
                <span className={inlineChipClassName({ tone: "you", coverage: true })}>{t("ui.no.test")}</span>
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
        icon="filetext"
        title={card.size === "small" ? t("ui.small.card.no.prompts") : t("ui.the.prompts.haven.t.been.written")}
        text={
          card.size === "small"
            ? t("ui.each.plan.task.is.already.runnable")
            : t("ui.they.come.from.the.development.plan")
        }
      />
    );
  }
  return (
    <div className={cardListDetailClassName()}>
      <aside className={cardListDetailListClassName("gap-1.5")}>
        <div className="flex min-h-9 flex-wrap items-center gap-2 px-1">
          <h2 className="text-[15px] font-semibold">{t("ui.prompts")}</h2>
          <span className="text-xs text-faint">{t("ui.prompts.one.per.task.selected", { n: selected.length })}</span>
        </div>
        {card.prompts.map((p) => {
          const task = card.tasks.find((t) => t.prompt === p.name);
          const canPick = waiting.has(p.name);
          const on = selected.includes(p.name);
          const picked = open === p.name;
          return (
            <div key={p.name} className={stepListRowClassName(picked)}>
              <button
                type="button"
                className={checkChoiceClassName(on)}
                disabled={!canPick}
                aria-label={t("ui.select.item", { name: p.name })}
                onClick={() => setSelected(on ? selected.filter((s) => s !== p.name) : [...selected, p.name])}
              >
                {on && <DsIcon name="check" size={16} />}
              </button>
              <button
                type="button"
                className="flex min-w-0 flex-1 flex-col gap-0.5 border-0 bg-transparent p-0 text-left"
                onClick={() => setOpen(p.name)}
              >
                <span className="font-mono text-xs leading-4">
                  {p.name}
                  {task ? ` · ${task.id}` : ""}
                </span>
                <span className="text-[13.5px] font-semibold leading-5">{task?.title.slice(0, 90) ?? p.file}</span>
                <span className="flex items-center gap-1.5 text-xs leading-4">
                  {p.status === "approved" && <DsIcon name="check" size={16} className={picked ? "" : "text-ok-ink"} />}
                  {p.status === "approved"
                    ? t("ui.approved.2")
                    : canPick
                      ? t("ui.awaits.your.approval")
                      : t("ui.draft")}
                </span>
              </button>
            </div>
          );
        })}
        <QuestionsPanel pid={pid} card={card} targets={card.prompts.map((p) => p.name)} />
      </aside>
      <div className={cardListDetailPanelClassName()}>
        <DocumentView doc={doc} card={card} pid={pid} empty={t("ui.pick.a.prompt")} panel />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- build

const NO_LIVE: LiveItem[] = [];
const EVENT_ICON: Record<string, DsIconName> = {
  start: "play",
  init: "dot",
  text: "filetext",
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
  const tasksDone = card.tasks.filter((task) => task.status === "done").length;
  return (
    <div className={cardListDetailClassName()}>
      <aside className={cardListDetailListClassName("gap-1.5")}>
        <div className="flex min-h-9 flex-wrap items-center gap-2 px-1">
          <h2 className="text-[15px] font-semibold">{t("ui.tasks")}</h2>
          <span className="text-xs text-faint">
            {t("ui.build.tasks.summary", { done: tasksDone, total: card.tasks.length, n: card.tasks.length })}
          </span>
        </div>
        {card.tasks.map((task) => {
          const now =
            card.running && task.status !== "done" && card.tasks.find((x) => x.status !== "done")?.id === task.id;
          return (
            <div
              key={task.id}
              className={cardClassName(
                undefined,
                cn("flex items-start gap-3 p-3", now ? "border-agent/40 bg-agent-bg" : "border-line bg-panel"),
              )}
            >
              <span className="mt-0.5 shrink-0 text-ok-ink">
                {task.status === "done" ? (
                  <DsIcon name="check" size={20} />
                ) : now ? (
                  <DsIcon name="spinner" size={20} className="text-agent" />
                ) : (
                  <span className="inline-block size-5 rounded-full border border-line-2" />
                )}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-mono text-xs text-faint">
                  {task.id}
                  {task.evidence ? t("ui.verified.short") : now ? t("ui.now.2") : ""}
                </span>
                <span className="text-[13.5px] leading-5 text-text-2">
                  {/^\(converge\)/i.test(task.title) && (
                    <span
                      className={inlineChipClassName({ tone: "agent" }, "mr-1.5")}
                      title={t("ui.gap.found.by.converge.a.criterion")}
                    >
                      converge
                    </span>
                  )}
                  {task.title.replace(/^\(converge\)\s*/i, "").slice(0, 120)}
                </span>
              </div>
              {task.status === "done" && (
                <span className={inlineChipClassName({ tone: "ok" }, "shrink-0")}>{t("ui.task.status.done")}</span>
              )}
            </div>
          );
        })}
        {!card.tasks.length && <span className="px-1 text-[13px] text-faint">{t("ui.the.plan.has.no.tasks.yet")}</span>}
      </aside>
      <div className={cardListDetailPanelClassName("flex flex-col gap-3.5")}>
        <section
          className={cardClassName(undefined, "flex flex-col overflow-hidden shadow-[inset_3px_0_0_0_var(--ok)]")}
        >
          <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 min-[1024px]:px-5">
            <DsIcon name="history" size={16} className="text-faint" />
            <h3 className="text-[15px] font-semibold">{card.running ? t("ui.agent.working.now") : t("ui.last.run")}</h3>
            <span className="ml-auto text-xs text-faint">
              {t("ui.runs.count", { n: card.workflow.runs })} · {money(card.cost)}
            </span>
          </header>
          <div className="max-h-[460px] overflow-auto">
            {live.length > 0 ? (
              <div className="flex flex-col">
                {live.map((e, i) => (
                  <div
                    key={i}
                    className={liveFeedRowClassName(i === live.length - 1 && card.running, "px-4 min-[1024px]:px-5")}
                  >
                    <span className={liveFeedRowIconClassName()}>
                      <DsIcon name={EVENT_ICON[String(e.event)] ?? "dot"} size={16} />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-[13.5px]">{describe(e)}</span>
                      {detail(e) && (
                        <span className="font-mono text-xs text-faint [overflow-wrap:anywhere]">{detail(e)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : activities.length ? (
              <>
                <div className={runHistoryHeaderClassName()}>
                  <span aria-hidden="true" />
                  <span>{t("ui.activity.2")}</span>
                  <span>{t("ui.model")}</span>
                  <span className="text-right">{t("ui.cost.2")}</span>
                  <span className="text-right">{t("ui.date")}</span>
                </div>
                {activities.map((a, i) => (
                  <div key={i} className={cn(runHistoryGridClassName(), "border-b border-line py-2.5 last:border-b-0")}>
                    <DsIcon
                      name={a.ok === false ? "alert" : "check"}
                      size={16}
                      className={a.ok === false ? "text-bad-ink" : "text-ok-ink"}
                    />
                    <div className="contents min-w-0">
                      <span className="truncate font-mono text-[12.5px] text-text-2">{a.key}</span>
                      <span className="hidden truncate text-[12.5px] text-label min-[1024px]:block">
                        {a.model ?? "—"}
                      </span>
                      <span className="hidden text-right text-[12.5px] tabular-nums text-label min-[1024px]:block">
                        {a.cost != null ? money(a.cost) : "—"}
                      </span>
                      <span className="hidden whitespace-nowrap text-right text-xs tabular-nums text-faint min-[1024px]:block">
                        {a.ts ? when(a.ts) : "—"}
                      </span>
                      <span className="text-xs text-faint min-[1024px]:hidden">
                        {[
                          a.model,
                          a.cost != null ? money(a.cost) : null,
                          a.ts ? when(a.ts) : null,
                          a.error?.slice(0, 160),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <div className="p-4">
                <Empty icon="play" title={t("ui.no.runs.yet")} text={t("ui.when.agents.run.each.step.shows")} />
              </div>
            )}
          </div>
          {log && (
            <div className="border-t border-line p-3 min-[1024px]:px-4">
              <details>
                <summary className="cursor-pointer text-[12.5px] text-faint">{t("ui.orch.run.output")}</summary>
                <pre className={monoLogClassName()}>{log}</pre>
              </details>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function describe(e: LiveItem): string {
  switch (e.event) {
    case "start":
      return (
        t("ui.started", { skill: String(e.skill ?? "") }) +
        (e.task ? ` · ${String(e.task)}` : "") +
        (e.model ? ` · ${String(e.model)}` : "")
      );
    case "init":
      return t("ui.claude.session.started") + (e.model ? ` (${String(e.model)})` : "");
    case "text":
      return String(e.text ?? "");
    case "tool":
      return t("ui.used", { tool: String(e.tool ?? "") });
    case "tool_error":
      return t("ui.a.tool.failed");
    case "result":
      return e.ok ? t("ui.activity.finished") : t("ui.activity.ended.with.an.error");
    default:
      return String(e.event ?? "");
  }
}

function detail(e: LiveItem): string {
  if (e.event === "tool") return String(e.detail ?? "");
  if (e.event === "tool_error") return String(e.text ?? "");
  if (e.event === "result")
    return [e.cost != null ? money(Number(e.cost)) : "", e.turns ? t("ui.turns", { n: String(e.turns) }) : ""]
      .filter(Boolean)
      .join(" · ");
  return "";
}

// ------------------------------------------------------------------------------------------- quality

export function QualityScreen({ pid, card, decision, step }: ScreenProps) {
  const _studio = useStudio();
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
    <div className={grid4ClassName()}>
      <Kpi
        compact
        label={t("ui.code.review")}
        value={t("ui.of.resolved", {
          done: card.findings.length - open.length,
          total: card.findings.length,
        })}
        sub={open.length ? t("ui.open.open", { n: open.length }) : t("ui.nothing.open")}
        tone={open.length ? "you" : "ok"}
      />
      <Kpi
        compact
        label={t("ui.tests")}
        value={t("ui.of", { done: passed, total: card.tests.length })}
        sub={
          card.tests.some((t) => t.result === "failed") ? t("ui.there.are.failing.cases") : t("ui.unit.and.integration")
        }
        tone={passed === card.tests.length && passed ? "ok" : "you"}
      />
      <Kpi
        compact
        label={t("ui.traceability")}
        value={t("ui.of.criteria", { done: covered, total: card.criteria.length })}
        sub={t("ui.with.passing.test")}
        tone={covered === card.criteria.length && covered ? "ok" : "you"}
      />
      <Kpi
        compact
        label={t("ui.verdict")}
        value={t(verdictLabel(card.verdict))}
        sub={decision?.kind === "verdict" ? t("ui.the.engine.proposed.you.choose") : t("ui.from.the.signoff")}
        tone={card.verdict === "approved" ? "ok" : "you"}
      />
    </div>
  );

  if (verdictStep) {
    // the verdict is the developer's decision after the code review: what the review found, then the choice
    return (
      <>
        <section className={verdictHeroClassName(card.verdict ?? "none")}>
          <span className={verdictIconClassName(card.verdict ?? "none")}>
            <DsIcon name={card.verdict === "approved" ? "check" : card.verdict ? "alert" : "help"} size={20} />
          </span>
          <div className="flex flex-col gap-2.5" style={{ gap: 4, flex: 1 }}>
            <span className="text-[12.5px] text-faint">{t("ui.verdict")}</span>
            <h2 style={{ fontSize: 20 }}>{card.verdict ? t(verdictLabel(card.verdict)) : t("ui.no.verdict.yet")}</h2>
            <span className="text-muted" style={{ fontSize: 13 }}>
              {t("ui.the.code.review.lists.the.findings")}
            </span>
          </div>
          <Link className={actionButtonClassName()} to={href.card(pid, card.id, "quality", "review")}>
            <DsIcon name="code" size={16} />
            {t("ui.see.the.code.review")}
          </Link>
        </section>
        {kpis}
        <div className={cardSplitClassName()}>
          <div className={cardSplitWideClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
            {docs.length > 0 ? (
              <DocumentView doc={docs[0]} card={card} pid={pid} empty="" />
            ) : (
              <Empty
                icon="filetext"
                title={t("ui.the.signoff.is.not.written.yet")}
                text={t("ui.the.agent.writes.the.signoff.after")}
              />
            )}
          </div>
          <div className={cardSplitNarrowClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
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
      <div className={cardSplitClassName()}>
        <div className={cardSplitWideClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
          <h2>{t("ui.code.review.findings")}</h2>
          {card.findings.map((f) => (
            <FindingCard key={f.id} pid={pid} card={card} finding={f} busy={busy} />
          ))}
          {!card.findings.length && (
            <Empty icon="check" title={t("ui.no.findings")} text={t("ui.the.review.hasn.t.run.yet")} />
          )}
          {card.tests.length > 0 && (
            <>
              <h2>{t("ui.criteria.and.tests")}</h2>
              <TestRail card={card} />
            </>
          )}
          {docs.length > 0 && (
            <>
              <SegGroup
                tabRole
                label={t("ui.documents")}
                value={doc}
                onChange={setDoc}
                items={docs.map((d) => ({
                  k: d.name,
                  icon: <DsIcon name={d.name === "review" ? "code" : "flask"} size={16} />,
                  label: d.name === "review" ? t("ui.code.review") : t("ui.test.report"),
                }))}
              />
              <DocumentView doc={docs.find((d) => d.name === doc)} card={card} pid={pid} empty="" />
            </>
          )}
        </div>
        <div className={cardSplitNarrowClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
          {decision?.kind === "verdict" && (
            <Link
              className={verdictCtaLinkClassName("flex flex-col gap-2.5")}
              to={href.card(pid, card.id, "quality", "verdict")}
            >
              <b>{t("ui.choose.the.verdict")}</b>
              <span className="text-faint" style={{ fontSize: 12.5 }}>
                {t("ui.the.code.review.is.done.the")}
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
    <div className={cardClassName({ pad: true, you: open }, "flex flex-col gap-2.5")}>
      <div className="flex flex-wrap items-center gap-2.5" style={{ gap: 8 }}>
        <span className="font-mono" style={{ fontSize: 12 }}>
          {finding.id}
        </span>
        {finding.severity && (
          <span
            className={inlineChipClassName({
              tone: finding.severity === "blocker" || finding.severity === "major" ? "bad" : undefined,
            })}
          >
            {finding.severity}
          </span>
        )}
        {finding.kind !== "code" && <span className={inlineChipClassName({ tone: "adr" })}>{finding.kind}</span>}
        {finding.task && <span className="font-mono text-faint text-xs">{finding.task}</span>}
        <span className={`ml-auto ${open ? "text-you-ink" : "text-ok-ink"}`} style={{ fontSize: 12 }}>
          {finding.status}
        </span>
      </div>
      <span style={{ fontSize: 14 }}>{finding.text}</span>
      {open && (
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            className={inputClassName()}
            style={{ flex: "1 1 240px", height: 32 }}
            placeholder={t("ui.reason.optional")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label={t("ui.reason.for.finding", { id: finding.id })}
          />
          <button
            className={actionButtonClassName({ size: "sm" })}
            disabled={busy === "fix"}
            onClick={() => studio.decideFinding(pid, card.id, finding.id, "fix", reason)}
          >
            {t("ui.fix.in.code")}
          </button>
          <button
            className={actionButtonClassName({ size: "sm" })}
            disabled={busy === "accept"}
            onClick={() =>
              studio.decideFinding(pid, card.id, finding.id, "accept", reason || "aceito pelo desenvolvedor")
            }
          >
            {t("ui.accept")}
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
    ["approved", t("ui.approved"), t("ui.everything.proven.no.caveats")],
    ["approved_with_reservations", t("ui.approved.with.caveats"), t("ui.what.was.accepted.is.recorded")],
    ["rejected", t("ui.rejected"), t("ui.goes.back.to.build.with.what")],
  ];
  return (
    <section className={cardClassName({ pad: true, you: true }, "flex flex-col gap-2.5")}>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className={statusDotClassName()} style={{ background: "var(--you)" }} />
        <h2>{t("ui.verdict")}</h2>
      </div>
      {options.map(([key, label, text]) => {
        const selected = choice === key;
        return (
          <button key={key} className={optionChoiceClassName(selected, "items-start")} onClick={() => setChoice(key!)}>
            <span className={radioChoiceClassName(selected, "mt-0.5")} />
            <span className="flex flex-col gap-2.5" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600 }}>
                {label}
                {key === proposed && (
                  <span className="ml-2 font-normal text-xs text-you-ink">{t("ui.proposed.by.the.engine")}</span>
                )}
              </span>
              <span className="text-muted" style={{ fontSize: 12 }}>
                {text}
              </span>
            </span>
          </button>
        );
      })}
      <textarea
        className={inputClassName(undefined, { textarea: true })}
        placeholder={t("ui.why.goes.into.the.signoff")}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        aria-label={t("ui.verdict.reason")}
      />
      <button
        className={actionButtonClassName({ variant: "primary", size: "lg" })}
        disabled={busy === "verdict" || busy === "approve" || (choice !== "approved" && !reason.trim())}
        onClick={() => studio.verdict(pid, card.id, choice, reason.trim() || "conferido")}
      >
        {t("ui.record.verdict")}
      </button>
    </section>
  );
}

// ------------------------------------------------------------------------------------------- homologação

function StagingStepHead({
  step,
  title,
  status,
}: {
  step: string;
  title: string;
  status: { tone: StatusTone; label: string };
}) {
  return (
    <div className="flex min-h-6 items-center gap-2">
      <span className="inline-grid size-6 shrink-0 place-items-center rounded-full border border-line-2 bg-raised text-xs font-semibold text-text-2">
        {step}
      </span>
      <h2 className="min-w-0 flex-1 text-[17px] font-semibold leading-6 text-text">{title}</h2>
      <StatusChip tone={status.tone}>{status.label}</StatusChip>
    </div>
  );
}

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
  const validationNeedsYou = decision?.kind === "validate" && !!homolog;
  const validationStripe: StatusTone | undefined = validationNeedsYou ? "you" : undefined;
  const deployStripe: StatusTone | undefined = decision?.kind === "deploy-homolog" ? "you" : homolog ? "ok" : undefined;
  const showGuidance = !!homolog && pending.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className={cardStagingSplitClassName()}>
        <section
          className={cardClassName({ pad: true }, "flex min-w-0 flex-col gap-3 rounded-[10px]")}
          style={cardSurfaceStripeStyle(validationStripe)}
        >
          <StagingStepHead
            step="2"
            title={t("ui.your.validation.in.staging")}
            status={{
              tone:
                progress.done === progress.total && progress.total > 0 ? "ok" : validationNeedsYou ? "you" : "neutral",
              label: `${t("ui.of.validated", { done: progress.done, total: progress.total })}${
                progress.failed ? ` · ${t("ui.failed.2", { n: progress.failed })}` : ""
              }`,
            }}
          />
          <p className="m-0 text-[13px] leading-5 text-muted">{t("ui.there.s.no.separate.qa.whoever")}</p>
          <div className="flex flex-col gap-2">
            {card.rollout.items.map((i) => {
              const on = picked.includes(i.item);
              const checked = on || i.state === "ok";
              const editable = !!homolog && i.state !== "ok";
              const stateTone: StatusTone = i.state === "ok" ? "ok" : i.state === "failed" ? "bad" : "neutral";
              const stateLabel =
                i.state === "ok" ? t("ui.validated") : i.state === "failed" ? t("ui.failed") : t("ui.pending");
              return (
                <button
                  key={i.item}
                  type="button"
                  disabled={!editable}
                  aria-label={t("ui.select.item", { name: i.item })}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-[10px] border px-3 py-2.5 text-left",
                    "min-h-[52px] max-md:min-h-14",
                    editable && "cursor-pointer",
                    !editable && "cursor-default opacity-60",
                    checked && editable && "border-violet bg-raised",
                    !checked && editable && "border-line bg-transparent hover:border-line-2 hover:bg-raised",
                    i.state === "failed" && "border-[var(--bad-line)] bg-transparent",
                  )}
                  onClick={() => setPicked(on ? picked.filter((p) => p !== i.item) : [...picked, i.item])}
                >
                  <span className="mt-0.5 inline-flex h-5 shrink-0 items-center">
                    <span className={checkChoiceClassName(checked)} aria-hidden>
                      {checked && <DsIcon name="check" size={16} />}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-xs font-semibold uppercase tracking-wide text-faint">
                      {i.item === "REGRESSION" ? t("ui.regression") : i.item}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] leading-5 text-text-2">{i.text}</span>
                    {(i.evidence || i.note) && (
                      <span className="mt-1 block text-xs text-faint">
                        {[i.evidence, i.note, i.by && `${i.by}, ${i.at.slice(0, 16).replace("T", " ")}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                  <StatusChip tone={stateTone} noBar>
                    {stateLabel}
                  </StatusChip>
                </button>
              );
            })}
          </div>
          {!homolog && <p className="m-0 text-xs text-faint">{t("ui.deploy.to.staging.to.validate")}</p>}
          {homolog && pending.length > 0 && (
            <>
              <div className="grid grid-cols-1 gap-2 min-[1101px]:grid-cols-2 [&_label]:min-w-0">
                <Field label={t("ui.evidence.project.file.or.link")}>
                  <input
                    className={inputClassName()}
                    value={evidence}
                    onChange={(e) => setEvidence(e.target.value)}
                    placeholder={t("evidencias/tela-confirmacao.png")}
                  />
                </Field>
                <Field label={t("ui.what.you.checked")}>
                  <input
                    className={inputClassName()}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t("ui.the.whole.flow.with.a.test")}
                  />
                </Field>
              </div>
              <div className="hidden flex-wrap items-center gap-2 md:flex">
                <Button variant="neutral" size={36} onClick={() => setPicked(pending.map((p) => p.item))}>
                  {t("ui.mark.all")}
                </Button>
                <span className="flex-1" />
                <Button
                  variant="destructive"
                  size={36}
                  icon="x"
                  disabled={picked.length !== 1 || !note.trim() || busy === "validate"}
                  onClick={async () => {
                    if (await studio.validate(pid, card.id, picked, false, evidence, note)) setPicked([]);
                  }}
                >
                  {t("ui.record.failure")}
                </Button>
                <Button
                  variant="primary"
                  size={36}
                  icon="check"
                  disabled={!picked.length || busy === "validate"}
                  onClick={async () => {
                    if (await studio.validate(pid, card.id, picked, true, evidence, note)) {
                      setPicked([]);
                      setNote("");
                      setEvidence("");
                    }
                  }}
                >
                  {picked.length ? t("ui.validate.selected", { n: picked.length }) : t("ui.validate.selected.2")}
                </Button>
              </div>
              <div className="flex flex-col gap-2 md:hidden">
                <Button
                  className="h-11 min-h-11 w-full"
                  variant="primary"
                  size={36}
                  icon="check"
                  disabled={!picked.length || busy === "validate"}
                  onClick={async () => {
                    if (await studio.validate(pid, card.id, picked, true, evidence, note)) {
                      setPicked([]);
                      setNote("");
                      setEvidence("");
                    }
                  }}
                >
                  {picked.length ? t("ui.validate.selected", { n: picked.length }) : t("ui.validate.selected.2")}
                </Button>
                <div className="flex gap-2">
                  <Button
                    className="h-11 min-h-11 min-w-0 flex-1"
                    variant="neutral"
                    size={36}
                    onClick={() => setPicked(pending.map((p) => p.item))}
                  >
                    {t("ui.mark.all")}
                  </Button>
                  <Button
                    className="h-11 min-h-11 min-w-0 flex-1"
                    variant="destructive"
                    size={36}
                    icon="x"
                    disabled={picked.length !== 1 || !note.trim() || busy === "validate"}
                    onClick={async () => {
                      if (await studio.validate(pid, card.id, picked, false, evidence, note)) setPicked([]);
                    }}
                  >
                    {t("ui.record.failure")}
                  </Button>
                </div>
              </div>
              {!picked.length && (
                <p className="m-0 flex items-center gap-2 text-xs text-faint">
                  <DsIcon name="info" size={16} />
                  {t("ui.select.at.least.one.criterion.to.validate")}
                </p>
              )}
            </>
          )}
        </section>

        <section
          className={cardClassName({ pad: true }, "flex min-w-0 flex-col gap-3 rounded-[10px]")}
          style={cardSurfaceStripeStyle(deployStripe)}
        >
          <StagingStepHead
            step="1"
            title={t("ui.deploy.to.staging")}
            status={{
              tone: homolog ? "ok" : decision?.kind === "deploy-homolog" ? "you" : "neutral",
              label: homolog
                ? t("ui.deployed")
                : decision?.kind === "deploy-homolog"
                  ? t("ui.need.you")
                  : t("ui.after.the.verdict"),
            }}
          />
          {homolog && (
            <dl
              className={cn(
                "m-0 grid grid-cols-2 gap-x-4 gap-y-3",
                "min-[1024px]:max-[1100px]:grid-cols-4 min-[1024px]:max-[1100px]:gap-y-2",
                "min-[1101px]:grid-cols-2",
              )}
            >
              <Info label={t("ui.version")} value={homolog.version} mono />
              <Info label={t("ui.when")} value={homolog.at.slice(0, 16).replace("T", " ")} />
              <Info label={t("ui.by")} value={homolog.by} />
              <Info label={t("ui.flag")} value={homolog.flag || t("ui.no.flag")} mono />
            </dl>
          )}
          {canDeploy && (
            <div className="flex flex-col gap-3 border-t border-line pt-3">
              <div
                className={cn(
                  "flex flex-col gap-2",
                  "min-[1024px]:max-[1100px]:flex-row min-[1024px]:max-[1100px]:flex-wrap min-[1024px]:max-[1100px]:items-end",
                  "min-[1101px]:flex-col",
                )}
              >
                <div className={cn("w-full shrink-0", "min-[1024px]:max-[1100px]:w-[280px]")}>
                  <Field
                    label={homolog ? t("ui.deployed.again.new.version") : t("ui.deployed.version.tag.build.or.commit")}
                  >
                    <input
                      className={inputClassName("font-mono")}
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      placeholder={t("ui.v1.3.0.rc.1")}
                    />
                  </Field>
                </div>
                <div className={cn("flex w-full gap-2", "min-[1101px]:flex-row", "min-[1024px]:max-[1100px]:contents")}>
                  <div
                    className={cn(
                      "min-w-0 flex-1",
                      "min-[1024px]:max-[1100px]:w-[160px] min-[1024px]:max-[1100px]:flex-none",
                    )}
                  >
                    <Field label={t("ui.flag.on")}>
                      <input
                        className={inputClassName("font-mono")}
                        value={flag}
                        onChange={(e) => setFlag(e.target.value)}
                        placeholder={t("ui.optional")}
                      />
                    </Field>
                  </div>
                  <div
                    className={cn(
                      "min-w-0 flex-1",
                      "min-[1024px]:max-[1100px]:w-[280px] min-[1024px]:max-[1100px]:flex-none",
                    )}
                  >
                    <Field label={t("ui.pipeline")}>
                      <input
                        className={inputClassName()}
                        value={pipeline}
                        onChange={(e) => setPipeline(e.target.value)}
                        placeholder={t("ui.link.optional")}
                      />
                    </Field>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size={36}
                  icon="rocket"
                  className="max-md:h-11 max-md:min-h-11 shrink-0 max-md:w-full"
                  disabled={!version.trim() || busy === "deploy"}
                  onClick={async () => {
                    if (await studio.deploy(pid, card.id, { env: "homolog", version: version.trim(), flag, pipeline }))
                      setVersion("");
                  }}
                >
                  {t("ui.record.staging.deploy")}
                </Button>
                <p className="m-0 min-w-[12rem] flex-1 text-xs leading-[18px] text-faint max-md:basis-full">
                  {t("ui.deploy.through.your.pipeline.or.by")}
                </p>
              </div>
            </div>
          )}
          {!canDeploy && (
            <p className="m-0 text-xs leading-[18px] text-faint">{t("ui.deploy.through.your.pipeline.or.by")}</p>
          )}
        </section>
      </div>
      {showGuidance && (
        <Banner
          tone="you"
          icon="alert"
          title={t("ui.validate.each.criterion.in.staging.with")}
          sub={t("ui.validate.staging.guidance.body")}
        />
      )}
    </div>
  );
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-2.5" style={{ gap: 2 }}>
      <span className="text-faint">{label}</span>
      <span className={mono ? "font-mono" : ""}>{value}</span>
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
    <div className={cardSplitClassName()}>
      <div className={cardSplitWideClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
        <section className={cardClassName({ pad: true, you: ready }, "flex flex-col gap-3")}>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2>{t("ui.deploy.to.production")}</h2>
            <span
              className={`ml-auto ${production ? "text-ok-ink" : ready ? "text-you-ink" : "text-faint"}`}
              style={{ fontSize: 12 }}
            >
              {production
                ? `${t("ui.production.2")} · ${production.version}`
                : ready
                  ? t("ui.need.you")
                  : t("ui.after.staging.is.validated")}
            </span>
          </div>
          <div className={grid3ClassName("text-[12.5px]")}>
            <Info
              label={t("ui.staging")}
              value={homolog ? `${homolog.version} · ${homolog.by}` : t("ui.not.deployed")}
            />
            <Info
              label={t("ui.validation")}
              value={t("ui.of.items", {
                done: validationProgress(card.rollout.items).done,
                total: card.rollout.items.length,
              })}
            />
            <Info label={t("ui.verdict")} value={t(verdictLabel(card.verdict))} />
          </div>
          {ready && (
            <>
              <div className="flex flex-wrap items-center gap-2.5" style={{ flexWrap: "nowrap" }}>
                <Field label={t("ui.production.version")}>
                  <input
                    className={inputClassName("font-mono")}
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    placeholder={homolog?.version.replace(/-rc.*$/, "") || "v1.3.0"}
                  />
                </Field>
                <Field label={t("ui.flag")}>
                  <input
                    className={inputClassName("font-mono")}
                    value={flag}
                    onChange={(e) => setFlag(e.target.value)}
                    placeholder={t("ui.optional")}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-2.5" style={{ gap: 6 }}>
                <span className="text-faint" style={{ fontSize: 12.5 }}>
                  {t("ui.released.to")}
                </span>
                <SegGroup
                  label={t("ui.rollout")}
                  value={rollout}
                  onChange={setRollout}
                  items={["10%", "50%", "100%"].map((r) => ({ k: r, label: r }))}
                />
              </div>
              <button
                className={actionButtonClassName({ variant: "primary", size: "lg" })}
                disabled={!version.trim() || busy === "deploy"}
                onClick={() =>
                  studio.deploy(pid, card.id, { env: "production", version: version.trim(), flag, rollout })
                }
              >
                <DsIcon name="rocket" size={16} />
                {t("ui.record.production.deploy")}
              </button>
              <span className="text-faint" style={{ fontSize: 12 }}>
                {t("ui.then.the.release.agent.writes.release")}
              </span>
            </>
          )}
          {production && (
            <div className={grid3ClassName("text-[12.5px]")}>
              <Info label={t("ui.version")} value={production.version} mono />
              <Info label={t("ui.when")} value={production.at.slice(0, 16).replace("T", " ")} />
              <Info label={t("ui.release")} value={production.rollout || "100%"} />
            </div>
          )}
        </section>
        {release.map((d) => (
          <DocumentView key={d.name} doc={d} card={card} pid={pid} empty="" />
        ))}
      </div>
      <div className={cardSplitNarrowClassName("flex flex-col gap-2.5")} style={{ gap: 14 }}>
        <QuestionsPanel pid={pid} card={card} targets={release.map((d) => d.name)} />
        <Panel title={t("ui.from.card.to.production")} icon="rocket">
          {card.timeline
            .filter((e) => ["approve", "deploy", "validate", "verdict", "reject"].includes(String(e.type)))
            .slice(-12)
            .map((e, i) => (
              <div
                key={i}
                className="flex flex-wrap items-center gap-2.5"
                style={{ fontSize: 12.5, flexWrap: "nowrap", gap: 8 }}
              >
                <span className="text-faint font-mono text-xs w-[110px]">{e.ts?.slice(5, 16).replace("T", " ")}</span>
                <span>
                  {t(
                    (
                      {
                        approve: "ui.approved.3",
                        deploy: "ui.deployed.2",
                        validate: "ui.validated.2",
                        verdict: "ui.verdict.2",
                        reject: "ui.sent.back",
                      } as Record<string, string>
                    )[String(e.type)] ?? "",
                  )}{" "}
                  {e.artifact}
                </span>
                <span className="text-faint ml-auto">{e.actor}</span>
              </div>
            ))}
          <span className="text-faint" style={{ fontSize: 12 }}>
            Custo de IA: {money(card.cost)}
          </span>
        </Panel>
      </div>
    </div>
  );
}
