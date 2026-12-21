// What the project knows beyond a card: ADRs (docs/adr/), rules and memories (.claude/rules/), which Claude Code
// loads in every session. A developer writes or accepts; the knowledge skill only proposes.
import { t } from "../i18n/index.ts";
import { SegGroup } from "../../shared/ui/ds/seg-group.tsx";
import { useEffect, useState } from "react";
import type { Project } from "../../domain/project.ts";
import type { KnowledgeKind } from "../../domain/knowledge.ts";
import { Field } from "../components/common.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../shared/ui/ds/empty-state.tsx";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import { refineWizardBarClassName, refineWizardBarFillClassName } from "../../shared/ui/ds/refine-flow.tsx";
import { refLabelClassName } from "../../shared/ui/ds/block-rail.tsx";
import { cardClassName } from "../../shared/ui/ds/surface.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { useKnowledge, useMcp, useStudio, useStudioState } from "../context.tsx";
import { href, Link, navigate } from "../router/index.ts";
import { KnowledgeDesktopLayout } from "./knowledge/KnowledgeDesktopLayout.tsx";
import { KnowledgeMobileLayout } from "./knowledge/KnowledgeMobileLayout.tsx";
import { KNOWLEDGE_TABS, knowledgeIsEmpty, parseTab, type KnowledgeTab } from "./knowledge/knowledge-shared.ts";
import { KnowledgeTabs } from "./knowledge/KnowledgeDesktopLayout.tsx";
import { McpPage } from "./knowledge/McpPage.tsx";
import { SwipeTabs } from "../../shared/ui/primitives/swipe-tabs.tsx";
import { mcpSwipeTab } from "./knowledge/KnowledgeMobileLayout.tsx";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

const TABS: { key: KnowledgeKind; label: string; icon: DsIconName; what: string; where: string }[] = [
  {
    key: "adr",
    label: "ui.adrs",
    icon: "scale",
    where: "docs/adr/",
    what: "ui.architecture.decisions.for.the.whole.project",
  },
  {
    key: "rule",
    label: "ui.rules",
    icon: "check",
    where: ".claude/rules/",
    what: "ui.conventions.every.agent.follows.without.files",
  },
  {
    key: "memory",
    label: "ui.memories",
    icon: "brain",
    where: ".claude/rules/project-memory.md",
    what: "ui.short.facts.about.the.project.that",
  },
];

export function KnowledgePage({ project, tab }: { project: Project; tab: string | null }) {
  const studio = useStudio();
  const pid = project.id;
  const k = useKnowledge(pid);
  const busy = useStudioState((s) => s.busy);
  const current = parseTab(tab);
  const [creating, setCreating] = useState<KnowledgeKind | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    void studio.loadKnowledge(pid);
  }, [pid, studio]);
  useEffect(() => {
    if (!k.running) return;
    const timer = window.setInterval(() => void studio.loadKnowledge(pid), 3000);
    return () => window.clearInterval(timer);
  }, [k.running, pid, studio]);

  const mcp = useMcp(pid);
  const setTab = (kind: KnowledgeTab) => navigate(href.knowledge(pid, kind), true);

  if (tab === "mcp") {
    return (
      <McpPage
        pid={pid}
        tabs={<KnowledgeTabs tab="mcp" onTab={setTab} k={k} mcpCount={mcp.counts.all} />}
        mobileTabs={
          <SwipeTabs
            label={t("ui.knowledge")}
            value="mcp"
            onChange={(key) => setTab(key as KnowledgeTab)}
            stretch
            mobileShell
            items={[
              ...KNOWLEDGE_TABS.map((x) => ({ key: x.key, label: t(x.label), panel: <span /> })),
              mcpSwipeTab(mcp.counts.all),
            ]}
          />
        }
      />
    );
  }

  const shared = {
    tab: current,
    onTab: setTab,
    mcpCount: mcp.counts.all,
    k,
    busy,
    onStop: () => void studio.knowledgeAct(pid, "stop"),
    onGenerate: () => setGenerating(true),
    onNew: () => setCreating(current),
    onOpenEditor: (path: string) => studio.openInEditor(pid, path),
    onAccept: (id: string) => void studio.knowledgeAct(pid, "accept", { id }, "ui.accepted.it.now.holds.for.the"),
    onDiscard: (id: string) => void studio.knowledgeAct(pid, "discard", { id }, "ui.suggestion.discarded"),
    onRemove: (kind: KnowledgeKind, id: string) => void studio.knowledgeAct(pid, "remove", { kind, id }, "ui.removed"),
    onStatus: (id: string, status: string) => void studio.knowledgeAct(pid, "status", { id, status }),
  };

  if (knowledgeIsEmpty(k)) {
    const emptyActions = (
      <>
        <Button variant="neutral" size={36} className="mobile-touch" icon="sparkle" onClick={() => setGenerating(true)}>
          {t("ui.generate.with.the.agent")}
        </Button>
        <Button variant="primary" size={36} className="mobile-touch" icon="plus" onClick={() => setCreating(current)}>
          {t("ui.new")}
        </Button>
        <Button variant="neutral" size={36} className="mobile-touch" icon="plug" onClick={() => setTab("mcp")}>
          {t("ui.mcp.tab.servers", { n: mcp.counts.all })}
        </Button>
      </>
    );
    return (
      <div className="flex min-w-0 flex-col">
        <div className="flex flex-col gap-3 px-4 pb-24 pt-3 lg:hidden" data-testid="knowledge-mobile">
          <h2 className="m-0 text-[18px] font-bold text-text">{t("ui.project.knowledge")}</h2>
          <EmptyState icon="book" title={t("ui.nothing.here.yet")} text={t("ui.write.the.first.one.in.new")}>
            {emptyActions}
          </EmptyState>
        </div>
        <div className="hidden min-w-0 flex-col gap-4 px-6 pb-[26px] pt-[22px] lg:flex" data-testid="knowledge-desktop">
          <EmptyState icon="book" title={t("ui.nothing.here.yet")} text={t("ui.write.the.first.one.in.new")}>
            {emptyActions}
          </EmptyState>
        </div>
        {creating && <NewEntryDialog pid={pid} kind={creating} onClose={() => setCreating(null)} />}
        {generating && <GenerateDialog pid={pid} onClose={() => setGenerating(false)} />}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col">
      <KnowledgeMobileLayout {...shared} />
      <KnowledgeDesktopLayout {...shared} />
      {creating && <NewEntryDialog pid={pid} kind={creating} onClose={() => setCreating(null)} />}
      {generating && <GenerateDialog pid={pid} onClose={() => setGenerating(false)} />}
    </div>
  );
}

function NewEntryDialog({ pid, kind, onClose }: { pid: string; kind: KnowledgeKind; onClose: () => void }) {
  const [type, setType] = useState<KnowledgeKind>(kind);
  return type === "adr" ? (
    <AdrInterview pid={pid} onClose={onClose} onType={setType} />
  ) : (
    <SimpleEntryDialog pid={pid} type={type} onType={setType} onClose={onClose} />
  );
}

function TypeSwitch({ type, onType }: { type: KnowledgeKind; onType: (t: KnowledgeKind) => void }) {
  return (
    <SegGroup<KnowledgeKind>
      tabRole
      label={t("ui.type")}
      className="self-start"
      value={type}
      onChange={onType}
      items={TABS.map((tab) => ({
        k: tab.key,
        icon: <DsIcon name={tab.icon} size={16} />,
        label: t(tab.key === "adr" ? "ADR" : tab.key === "rule" ? "ui.rule" : "ui.memory"),
      }))}
    />
  );
}

function SimpleEntryDialog({
  pid,
  type,
  onType,
  onClose,
}: {
  pid: string;
  type: KnowledgeKind;
  onType: (t: KnowledgeKind) => void;
  onClose: () => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [paths, setPaths] = useState("");
  const ready = type === "memory" ? !!title.trim() : !!title.trim() && !!text.trim();
  const save = async () => {
    if (await studio.knowledgeAct(pid, "add", { kind: type, title, text, paths }, "ui.created.2")) onClose();
  };
  return (
    <Dialog
      title={t("ui.new.knowledge")}
      icon={<DsIcon name="book" />}
      onClose={onClose}
      footer={
        <>
          <button className={actionButtonClassName()} onClick={onClose}>
            {t("ui.cancel")}
          </button>
          <button
            className={actionButtonClassName({ variant: "primary" })}
            disabled={!ready || busy === "knowledge:add"}
            onClick={save}
          >
            {t("ui.create")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2.5" style={{ gap: 14 }}>
        <TypeSwitch type={type} onType={onType} />
        <span className="text-muted" style={{ fontSize: 12.5 }}>
          {t(TABS.find((t) => t.key === type)!.what)}
        </span>
        <Field label={type === "memory" ? t("ui.the.fact.in.one.sentence") : t("ui.title")}>
          <input
            className={inputClassName()}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            placeholder={type === "rule" ? t("ui.configuration.exceptions") : t("ui.the.src.wallet.module.is.legacy")}
          />
        </Field>
        {type === "rule" && (
          <>
            <Field label={t("ui.rule")}>
              <textarea
                className={inputClassName(undefined, { textarea: true })}
                rows={6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("ui.use.never")}
              />
            </Field>
            <Field label={t("ui.files.optional")}>
              <input
                className={inputClassName("font-mono")}
                value={paths}
                onChange={(e) => setPaths(e.target.value)}
                placeholder="src/**/*.java, src/**/*Test.java"
              />
            </Field>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** A new ADR as an interview: one question at a time, so the record says why, not only what. */
function AdrInterview({
  pid,
  onClose,
  onType,
}: {
  pid: string;
  onClose: () => void;
  onType: (t: KnowledgeKind) => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const adrs = useKnowledge(pid).adrs.filter((a) => a.status === "accepted");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({
    title: "",
    context: "",
    alternatives: "",
    text: "",
    consequences: "",
    supersedes: "",
  });
  const questions: { key: keyof typeof answers; ask: string; hint: string; rows: number; required?: boolean }[] = [
    {
      key: "title",
      ask: "ui.what.is.the.decision.about",
      hint: 'Curto e claro: "ui.money.is.always.a.long.in".',
      rows: 1,
      required: true,
    },
    { key: "context", ask: "ui.what.problem.was.there", hint: "ui.the.constraints.and.what.prompted.the", rows: 4 },
    {
      key: "alternatives",
      ask: "ui.what.else.was.considered",
      hint: "ui.each.alternative.and.why.it.was",
      rows: 4,
    },
    {
      key: "text",
      ask: "ui.which.path.was.chosen.and.why",
      hint: "ui.the.decision.itself.with.the.main",
      rows: 4,
      required: true,
    },
    {
      key: "consequences",
      ask: "ui.what.changes.with.it",
      hint: "ui.gains.risks.technical.debt.and.expected",
      rows: 4,
    },
  ];
  const last = step === questions.length;
  const q = questions[step];
  const ready = !!answers.title.trim() && !!answers.text.trim();
  const save = async () => {
    if (await studio.knowledgeAct(pid, "add", { kind: "adr", ...answers }, "ui.adr.created")) onClose();
  };
  return (
    <Dialog
      title={t("ui.new.adr")}
      subtitle={t("ui.question.of", {
        n: Math.min(step + 1, questions.length + 1),
        total: questions.length + 1,
      })}
      icon={<DsIcon name="scale" />}
      onClose={onClose}
      footer={
        <>
          <button className={actionButtonClassName()} disabled={step === 0} onClick={() => setStep(step - 1)}>
            {t("ui.back")}
          </button>
          {last ? (
            <button
              className={actionButtonClassName({ variant: "primary" })}
              disabled={!ready || busy === "knowledge:add"}
              onClick={save}
            >
              <DsIcon name="check" size={16} />
              {t("ui.create.adr")}
            </button>
          ) : (
            <button
              className={actionButtonClassName({ variant: "primary" })}
              disabled={!!q?.required && !answers[q.key].trim()}
              onClick={() => setStep(step + 1)}
            >
              {t("ui.next")}
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <TypeSwitch type="adr" onType={onType} />
        <div className={refineWizardBarClassName("mx-0")}>
          <span className={refineWizardBarFillClassName()} style={{ width: `${(step / questions.length) * 100}%` }} />
        </div>
        {q ? (
          <Field label={t(q.ask)}>
            <span className="text-faint" style={{ fontSize: 12 }}>
              {t(q.hint)}
            </span>
            {q.rows === 1 ? (
              <input
                key={q.key}
                className={inputClassName()}
                autoFocus
                value={answers[q.key]}
                onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && answers[q.key].trim()) setStep(step + 1);
                }}
              />
            ) : (
              <textarea
                key={q.key}
                className={inputClassName(undefined, { textarea: true })}
                autoFocus
                rows={q.rows}
                value={answers[q.key]}
                onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value })}
              />
            )}
          </Field>
        ) : (
          <div className="flex flex-col gap-2.5" style={{ gap: 10 }}>
            <Field label={t("ui.does.this.adr.replace.another.one")}>
              <span className="text-faint" style={{ fontSize: 12 }}>
                {t("ui.the.old.one.is.marked.superseded")}
              </span>
              <select
                className={inputClassName()}
                value={answers.supersedes}
                onChange={(e) => setAnswers({ ...answers, supersedes: e.target.value })}
              >
                <option value="">{t("ui.no.it.is.a.new.decision")}</option>
                {adrs.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} · {a.title}
                  </option>
                ))}
              </select>
            </Field>
            <section className={cardClassName({ pad: true }, "flex flex-col gap-1.5")}>
              <b style={{ fontSize: 13.5 }}>{answers.title || t("ui.untitled")}</b>
              {questions.slice(1).map(
                (x) =>
                  answers[x.key].trim() && (
                    <div key={x.key} className="flex flex-col gap-2.5" style={{ gap: 2 }}>
                      <span className={refLabelClassName()}>{t(x.ask)}</span>
                      <span style={{ fontSize: 13 }}>{answers[x.key]}</span>
                    </div>
                  ),
              )}
            </section>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function GenerateDialog({ pid, onClose }: { pid: string; onClose: () => void }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [focus, setFocus] = useState("");
  const start = async () => {
    if (await studio.knowledgeAct(pid, "generate", { focus }, "ui.the.agent.started.reading.the.project")) onClose();
  };
  return (
    <Dialog
      title={t("ui.generate.with.the.agent")}
      icon={<DsIcon name="sparkle" />}
      onClose={onClose}
      footer={
        <>
          <button className={actionButtonClassName()} onClick={onClose}>
            {t("ui.cancel")}
          </button>
          <button
            className={actionButtonClassName({ variant: "primary" })}
            disabled={busy === "knowledge:generate"}
            onClick={start}
          >
            <DsIcon name="play" size={16} />
            {t("ui.start")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2.5" style={{ gap: 12 }}>
        <span className="text-muted" style={{ fontSize: 13 }}>
          {t("ui.the.knowledge.skill.reads.the.code")}
        </span>
        <Field label={t("ui.focus.optional")}>
          <input
            className={inputClassName()}
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder={t("ui.e.g.error.handling.tests.domain")}
          />
        </Field>
        <Link to={href.knowledge(pid)} className="text-faint" style={{ fontSize: 12 }} onClick={onClose}>
          {t("ui.takes.a.few.minutes.and.uses")}
        </Link>
      </div>
    </Dialog>
  );
}
