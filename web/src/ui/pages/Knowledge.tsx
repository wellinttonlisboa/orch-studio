// What the project knows beyond a card: ADRs (docs/adr/), rules and memories (.claude/rules/), which Claude Code
// loads in every session. A developer writes or accepts; the knowledge skill only proposes.
import { t, type I18nKey } from "../i18n/index.ts";
import { Segmented } from "../components/segmented.tsx";
import { useEffect, useState, type ReactNode } from "react";
import type { Project } from "../../domain/project.ts";
import type { KnowledgeEntry, KnowledgeKind } from "../../domain/knowledge.ts";
import { Empty, Field } from "../components/common.tsx";
import { Dialog, DialogField } from "../../shared/ui/ds/dialog.tsx";
import { Rail, RailItem, RichText } from "../components/blocks.tsx";
import { useKnowledge, useStudio, useStudioState } from "../context.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { href, Link, navigate } from "../router/index.ts";

const TABS: { key: KnowledgeKind; labelKey: I18nKey; icon: IconName; whatKey: I18nKey; where: string }[] = [
  {
    key: "adr",
    labelKey: "ui.adrs",
    icon: "scale",
    where: "docs/adr/",
    whatKey: "ui.architecture.decisions.for.the.whole.project",
  },
  {
    key: "rule",
    labelKey: "ui.rules",
    icon: "check",
    where: ".claude/rules/",
    whatKey: "ui.conventions.every.agent.follows.without.files",
  },
  {
    key: "memory",
    labelKey: "ui.memories",
    icon: "brain",
    where: ".claude/rules/project-memory.md",
    whatKey: "ui.short.facts.about.the.project.that",
  },
];

const ADR_TONE: Record<string, string> = {
  accepted: "ok",
  proposed: "you",
  rejected: "bad",
  superseded: "",
  deprecated: "",
};
const ADR_LABEL: Record<string, I18nKey> = {
  proposed: "ui.proposed",
  accepted: "ui.accepted.2",
  rejected: "ui.rejected.2",
  superseded: "ui.superseded",
  deprecated: "ui.deprecated",
};
const NEED_LABEL: Record<string, I18nKey> = {
  high: "ui.high.need",
  medium: "ui.medium.need",
  low: "ui.low.need",
};
const NEED_HINT: Record<string, I18nKey> = {
  high: "ui.hard.or.costly.to.reverse.or",
  medium: "ui.raised.or.may.raise.doubts.in",
  low: "ui.optional.recording.helps.but.is.not",
};

export function KnowledgePage({ project, tab }: { project: Project; tab: string | null }) {
  const studio = useStudio();
  const pid = project.id;
  const k = useKnowledge(pid);
  const busy = useStudioState((s) => s.busy);
  const current = (TABS.find((t) => t.key === tab) ?? TABS[0])!;
  const [creating, setCreating] = useState<KnowledgeKind | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    void studio.loadKnowledge(pid);
  }, [pid, studio]);
  useEffect(() => {
    // while the agent works, the proposals appear as it writes them
    if (!k.running) return;
    const timer = window.setInterval(() => void studio.loadKnowledge(pid), 3000);
    return () => window.clearInterval(timer);
  }, [k.running, pid, studio]);

  const list = current.key === "adr" ? k.adrs : current.key === "rule" ? k.rules : k.memories;
  const proposals = k.proposals.filter((p) => p.kind === current.key);
  const count = (kind: KnowledgeKind) => (kind === "adr" ? k.adrs : kind === "rule" ? k.rules : k.memories).length;
  const pending = (kind: KnowledgeKind) => k.proposals.filter((p) => p.kind === kind).length;

  return (
    <div className="page col" style={{ gap: 18 }}>
      <div className="row" style={{ alignItems: "flex-end", gap: 12 }}>
        <div className="col" style={{ gap: 4 }}>
          <span className="label">{project.name}</span>
          <h1>{t("ui.project.knowledge")}</h1>
          <span className="muted" style={{ fontSize: 13, maxWidth: 720 }}>
            {t("ui.what.holds.for.every.card.in")}
          </span>
        </div>
        <div className="spacer row" style={{ gap: 8 }}>
          {k.running ? (
            <button
              className="btn"
              disabled={busy === "knowledge:stop"}
              onClick={() => studio.knowledgeAct(pid, "stop")}
            >
              <Icon name="stop" size={13} />
              {t("ui.stop.the.agent")}
            </button>
          ) : (
            <button className="btn" onClick={() => setGenerating(true)}>
              <Icon name="sparkle" size={13} />
              {t("ui.generate.with.the.agent")}
            </button>
          )}
          <button className="btn primary" onClick={() => setCreating(current.key)}>
            <Icon name="plus" size={13} stroke={2.4} />
            {t("ui.new")}
          </button>
        </div>
      </div>

      {k.running && (
        <section className="next-step agent">
          <span className="next-icon">
            <Icon name="spinner" size={16} className="spin" />
          </span>
          <div className="col" style={{ gap: 3, flex: 1, minWidth: 0 }}>
            <span className="label">{t("ui.agent.working.2")}</span>
            <h2 style={{ fontSize: 16 }}>{t("ui.reading.the.code.and.the.delivered")}</h2>
            <span className="muted" style={{ fontSize: 13 }}>
              {t("ui.suggestions.show.up.here.as.it")}
            </span>
          </div>
        </section>
      )}

      <Segmented
        tabs
        label={t("ui.knowledge")}
        style={{ alignSelf: "flex-start" }}
        value={current.key}
        onChange={(k) => navigate(href.knowledge(pid, k), true)}
        options={TABS.map((tab) => ({
          value: tab.key,
          icon: tab.icon,
          label: t(tab.labelKey),
          after: (
            <>
              <span className="faint">{count(tab.key)}</span>
              {pending(tab.key) > 0 && (
                <span className="chip you">{t("ui.suggestion.suggestions", { n: pending(tab.key) })}</span>
              )}
            </>
          ),
        }))}
      />

      <div className="split">
        <div className="wide col" style={{ gap: 14 }}>
          {proposals.length > 0 && (
            <section className="card col review-list">
              <header className="row" style={{ padding: "14px 18px", gap: 8 }}>
                <Icon name="sparkle" size={14} />
                <h3>{t("ui.agent.suggestions")}</h3>
                <span className="chip you">{proposals.length}</span>
                <span className="faint spacer" style={{ fontSize: 12 }}>
                  {t("ui.accept.what.makes.sense.the.rest")}
                </span>
              </header>
              <div className="review-body">
                <Rail>
                  {proposals.map((p, i) => (
                    <EntryItem
                      key={p.id}
                      entry={p}
                      index={i}
                      proposal
                      actions={
                        <>
                          <button
                            className="btn sm"
                            disabled={!!busy}
                            onClick={() =>
                              studio.knowledgeAct(pid, "discard", { id: p.id }, t("ui.suggestion.discarded"))
                            }
                          >
                            {t("ui.discard")}
                          </button>
                          <button
                            className="btn sm primary"
                            disabled={!!busy}
                            onClick={() =>
                              studio.knowledgeAct(pid, "accept", { id: p.id }, t("ui.accepted.it.now.holds.for.the"))
                            }
                          >
                            <Icon name="check" size={12} stroke={2.6} />
                            {t("ui.accept")}
                          </button>
                        </>
                      }
                    />
                  ))}
                </Rail>
              </div>
            </section>
          )}

          <section className="card col review-list">
            <header className="row" style={{ padding: "14px 18px", gap: 8 }}>
              <Icon name={current.icon} size={14} />
              <h3>{t(current.label)}</h3>
              <span className="faint">{list.length}</span>
              <span className="mono faint spacer" style={{ fontSize: 11.5 }}>
                {current.where}
              </span>
            </header>
            <div className="review-body">
              {list.length ? (
                <Rail>
                  {list.map((e, i) => (
                    <EntryItem
                      key={e.id}
                      entry={e}
                      index={i}
                      actions={
                        <>
                          <button className="btn sm" onClick={() => studio.openInEditor(pid, e.path)}>
                            <Icon name="editor" size={12} />
                            {t("ui.edit")}
                          </button>
                          {e.kind === "adr" ? (
                            <select
                              className="input sm"
                              value={e.status}
                              title={t("ui.change.the.status.an.adr.is")}
                              aria-label={t("ui.adr.status")}
                              onChange={(ev) =>
                                studio.knowledgeAct(pid, "status", { id: e.id, status: ev.target.value })
                              }
                            >
                              {Object.keys(ADR_LABEL).map((s) => (
                                <option key={s} value={s}>
                                  {t(ADR_LABEL[s]!)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <button
                              className="btn sm"
                              disabled={!!busy}
                              title={t("ui.leaves.the.project.and.goes.to")}
                              onClick={() =>
                                studio.knowledgeAct(pid, "remove", { kind: e.kind, id: e.id }, t("ui.removed"))
                              }
                            >
                              <Icon name="trash" size={12} />
                              {t("ui.remove.2")}
                            </button>
                          )}
                        </>
                      }
                    />
                  ))}
                </Rail>
              ) : (
                <Empty icon={current.icon} title={t("ui.nothing.here.yet")} text={t("ui.write.the.first.one.in.new")} />
              )}
            </div>
          </section>
        </div>

        <aside className="narrow col" style={{ gap: 14 }}>
          <section className="card pad col" style={{ gap: 8 }}>
            <h3 className="row" style={{ gap: 8 }}>
              <Icon name={current.icon} size={14} />
              {t("ui.what.are", { kind: t(current.label) })}
            </h3>
            <span className="muted" style={{ fontSize: 13 }}>
              {t(current.what)}
            </span>
            <span className="mono faint" style={{ fontSize: 11.5 }}>
              {current.where}
            </span>
          </section>
          <section className="card pad col" style={{ gap: 8 }}>
            <h3 className="row" style={{ gap: 8 }}>
              <Icon name="scale" size={14} />
              {t("ui.adr.from.a.card")}
            </h3>
            <span className="muted" style={{ fontSize: 13 }}>
              {t("ui.in.the.technical.analysis.decisions.marked")}
            </span>
          </section>
        </aside>
      </div>

      {creating && <NewEntryDialog pid={pid} kind={creating} onClose={() => setCreating(null)} />}
      {generating && <GenerateDialog pid={pid} onClose={() => setGenerating(false)} />}
    </div>
  );
}

function EntryItem({
  entry,
  index,
  proposal,
  actions,
}: {
  entry: KnowledgeEntry;
  index: number;
  proposal?: boolean;
  actions: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const long = entry.body.length > 420;
  const marker = entry.kind === "adr" && !proposal ? (/-(\d+)$/.exec(entry.id)?.[1] ?? index + 1) : index + 1;
  return (
    <RailItem
      refId={entry.id}
      marker={marker}
      tone={proposal ? "you" : entry.kind === "adr" ? "k-decision" : entry.kind === "rule" ? "k-rule" : "k-note"}
      head={
        <>
          {entry.kind !== "memory" || proposal ? (
            <span className="tl-id">{proposal ? t("ui.suggestion") : entry.id}</span>
          ) : (
            <span className="tl-id">{entry.id}</span>
          )}
          {entry.kind === "adr" && !proposal && (
            <span className={`chip ${ADR_TONE[entry.status] ?? ""}`}>{t(ADR_LABEL[entry.status] ?? entry.status)}</span>
          )}
          {proposal && entry.extra.need && (
            <span
              className={`chip ${entry.extra.need === "high" ? "bad" : entry.extra.need === "medium" ? "you" : ""}`}
              title={t(NEED_HINT[entry.extra.need] ?? "")}
            >
              {t(NEED_LABEL[entry.extra.need] ?? entry.extra.need)}
            </span>
          )}
          {entry.extra.supersedes && (
            <span className="chip adr" title={t("ui.this.adr.replaces.the.previous.one")}>
              {t("ui.replaces", { id: entry.extra.supersedes })}
            </span>
          )}
          {entry.extra.superseded_by && (
            <span className="chip" title={t("ui.superseded.by.a.newer.adr")}>
              {t("ui.superseded.by", { id: entry.extra.superseded_by })}
            </span>
          )}
          {entry.paths && (
            <span className="chip mono" title={t("ui.applies.only.to.these.files")}>
              {entry.paths}
            </span>
          )}
          {entry.kind === "rule" && !entry.paths && !proposal && <span className="chip">{t("ui.every.session")}</span>}
          {entry.source && <span className="faint">{t("ui.from", { source: entry.source })}</span>}
          <span className="spacer row" style={{ gap: 6 }}>
            {actions}
          </span>
        </>
      }
    >
      {entry.kind !== "memory" && (
        <div className="tl-title" style={{ fontWeight: 600 }}>
          {entry.title}
        </div>
      )}
      {entry.kind === "memory" ? (
        <div className="tl-title">
          <RichText inline text={entry.body || entry.title} />
        </div>
      ) : (
        entry.body && (
          <div className={`kb-body ${open || !long ? "open" : ""}`}>
            <RichText text={entry.body} className="tl-prose" />
          </div>
        )
      )}
      {long && (
        <button className="btn sm ghost" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(!open)}>
          {open ? t("ui.show.less") : t("ui.show.all")}
        </button>
      )}
      {proposal && entry.reason && (
        <div className="trace-why">
          <span className="trace-why-label">{t("ui.why")}</span>
          <RichText inline text={entry.reason} />
        </div>
      )}
    </RailItem>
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
    <Segmented
      tabs
      label={t("ui.type")}
      style={{ alignSelf: "flex-start" }}
      value={type}
      onChange={onType}
      options={TABS.map((tab) => ({
        value: tab.key,
        icon: tab.icon,
        label: t(tab.labelKey),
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
    if (await studio.knowledgeAct(pid, "add", { kind: type, title, text, paths }, t("ui.created.2"))) onClose();
  };
  return (
    <Dialog
      title={t("ui.new.knowledge")}
      icon={<Icon name="book" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t("ui.cancel")}
          </button>
          <button className="btn primary" disabled={!ready || busy === "knowledge:add"} onClick={save}>
            {t("ui.create")}
          </button>
        </>
      }
    >
      <div className="col" style={{ gap: 14 }}>
        <TypeSwitch type={type} onType={onType} />
        <span className="muted" style={{ fontSize: 12.5 }}>
          {t(TABS.find((tab) => tab.key === type)!.whatKey)}
        </span>
        <Field label={type === "memory" ? t("ui.the.fact.in.one.sentence") : t("ui.title")}>
          <input
            className="input"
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
                className="input"
                rows={6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("ui.use.never")}
              />
            </Field>
            <Field label={t("ui.files.optional")}>
              <input
                className="input mono"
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
  const questions: {
    key: keyof typeof answers;
    askKey: I18nKey;
    hintKey: I18nKey;
    rows: number;
    required?: boolean;
  }[] = [
    {
      key: "title",
      askKey: "ui.what.is.the.decision.about",
      hintKey: "ui.short.and.clear.money.is.always",
      rows: 1,
      required: true,
    },
    {
      key: "context",
      askKey: "ui.what.problem.was.there",
      hintKey: "ui.the.constraints.and.what.prompted.the",
      rows: 4,
    },
    {
      key: "alternatives",
      askKey: "ui.what.else.was.considered",
      hintKey: "ui.each.alternative.and.why.it.was",
      rows: 4,
    },
    {
      key: "text",
      askKey: "ui.which.path.was.chosen.and.why",
      hintKey: "ui.the.decision.itself.with.the.main",
      rows: 4,
      required: true,
    },
    {
      key: "consequences",
      askKey: "ui.what.changes.with.it",
      hintKey: "ui.gains.risks.technical.debt.and.expected",
      rows: 4,
    },
  ];
  const last = step === questions.length;
  const q = questions[step];
  const ready = !!answers.title.trim() && !!answers.text.trim();
  const save = async () => {
    if (await studio.knowledgeAct(pid, "add", { kind: "adr", ...answers }, t("ui.adr.created"))) onClose();
  };
  return (
    <Dialog
      title={t("ui.new.adr")}
      subtitle={t("ui.question.of.2", {
        n: Math.min(step + 1, questions.length + 1),
        total: questions.length + 1,
      })}
      icon={<Icon name="scale" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>
            {t("ui.back")}
          </button>
          {last ? (
            <button className="btn primary" disabled={!ready || busy === "knowledge:add"} onClick={save}>
              <Icon name="check" size={12} stroke={2.6} />
              {t("ui.create.adr")}
            </button>
          ) : (
            <button
              className="btn primary"
              disabled={!!q?.required && !answers[q.key].trim()}
              onClick={() => setStep(step + 1)}
            >
              {t("ui.next")}
            </button>
          )}
        </>
      }
    >
      <div className="col" style={{ gap: 14 }}>
        <TypeSwitch type="adr" onType={onType} />
        <div className="wizard-bar">
          <span style={{ width: `${(step / questions.length) * 100}%` }} />
        </div>
        {q ? (
          <Field label={t(q.askKey)}>
            <span className="faint" style={{ fontSize: 12 }}>
              {t(q.hintKey)}
            </span>
            {q.rows === 1 ? (
              <input
                key={q.key}
                className="input"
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
                className="input"
                autoFocus
                rows={q.rows}
                value={answers[q.key]}
                onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value })}
              />
            )}
          </Field>
        ) : (
          <div className="col" style={{ gap: 10 }}>
            <Field label={t("ui.does.this.adr.replace.another.one")}>
              <span className="faint" style={{ fontSize: 12 }}>
                {t("ui.the.old.one.is.marked.superseded")}
              </span>
              <select
                className="input"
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
            <section className="card pad col" style={{ gap: 6 }}>
              <b style={{ fontSize: 13.5 }}>{answers.title || t("ui.untitled")}</b>
              {questions.slice(1).map(
                (x) =>
                  answers[x.key].trim() && (
                    <div key={x.key} className="col" style={{ gap: 2 }}>
                      <span className="ref-label">{t(x.ask)}</span>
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
    if (await studio.knowledgeAct(pid, "generate", { focus }, t("ui.the.agent.started.reading.the.project"))) onClose();
  };
  return (
    <Dialog
      title={t("ui.generate.with.the.agent")}
      icon={<Icon name="sparkle" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t("ui.cancel")}
          </button>
          <button className="btn primary" disabled={busy === "knowledge:generate"} onClick={start}>
            <Icon name="play" size={12} />
            {t("ui.start")}
          </button>
        </>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <span className="muted" style={{ fontSize: 13 }}>
          {t("ui.the.knowledge.skill.reads.the.code")}
        </span>
        <Field label={t("ui.focus.optional")}>
          <input
            className="input"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder={t("ui.e.g.error.handling.tests.domain")}
          />
        </Field>
        <Link to={href.knowledge(pid)} className="faint" style={{ fontSize: 12 }} onClick={onClose}>
          {t("ui.takes.a.few.minutes.and.uses")}
        </Link>
      </div>
    </Dialog>
  );
}
