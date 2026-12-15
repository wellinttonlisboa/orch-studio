// Refinement as a guided task: answer the open questions one at a time, then review what matters and approve.
// The full feature.md stays one click away (reader or editor), but the screen shows only what needs doing.
import { t } from "../i18n/index.ts";
import { docHeading } from "../doc-text.ts";
import { NextStep } from "../components/next-step.tsx";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import {
  blockNotice,
  criterionGist,
  documentSections,
  traceItems,
  documentsOf,
  PHASE_LABEL,
  type CardDetail,
  type Document,
  type Question,
  cardDir,
} from "../../domain/card.ts";
import { Empty, Markdown } from "../components/common.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { Kbd } from "../../shared/ui/ds/kbd.tsx";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import { cardSplitClassName, cardSplitNarrowClassName, cardSplitWideClassName } from "../../shared/ui/ds/layout.tsx";
import { cardClassName } from "../../shared/ui/ds/surface.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { inlineChipClassName } from "../../shared/ui/ds/inline-chip.tsx";
import { criterionIndexClassName, criterionMiniClassName } from "../../shared/ui/ds/criteria-scenario.tsx";
import {
  chevronFlipClassName,
  refineChoiceClassName,
  refineChoiceKbdClassName,
  refineChoiceTextClassName,
  refineWizardBarClassName,
  refineWizardBarFillClassName,
  refineWizardBodyClassName,
  refineWizardClassName,
  refineWizardDotClassName,
  refineWizardFootClassName,
  refineWizardFootHintClassName,
  refineWizardHeadClassName,
  refineWizardQuestionClassName,
  refineWizardStepsClassName,
  reviewListClassName,
} from "../../shared/ui/ds/refine-flow.tsx";
import {
  AnswerCard,
  AnswerRail,
  CriterionGist,
  CriteriaRail,
  DocumentReader,
  Item,
  SectionBody,
  sectionHolding,
  useFocusRef,
} from "../components/blocks.tsx";
import { useStudio, useStudioState } from "../context.tsx";
import { href, Link } from "../router/index.ts";
import { SizeBadge, sizeWho, type ScreenProps } from "./card/index.ts";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

/** Sections a developer checks before approving a refined card; the rest is in the document. */
const REVIEW = [
  "ui.context.and.goal",
  "ui.business.rules",
  "ui.scope",
  "ui.out.of.scope",
  "ui.non.functional.requirements",
  "ui.requirement.checklist",
];

export function RefineScreen({ pid, card, decision, here }: ScreenProps) {
  const docs = documentsOf(card, "specify");
  const doc = docs[0];
  const [reading, setReading] = useState(false);
  const questions = card.questions.filter((q) => !doc || q.target === doc.name);
  const open = questions.filter((q) => q.status === "open");
  const running = card.running || card.situation === "agent";
  const studio = useStudio();

  const liveText = useStudioState((st) =>
    (st.live[card.id] ?? [])
      .filter((i) => i.event === "result" || i.event === "text")
      .slice(-3)
      .map((i) => String(i.text ?? ""))
      .join("\n"),
  );
  const busy = useStudioState((st) => st.busy);
  const block = card.situation === "blocked" ? blockNotice(card, liveText) : null;
  useEffect(() => {
    if (card.situation === "blocked") void studio.loadLive(pid, card.id);
  }, [card.situation, pid, card.id, studio]);
  let next: { icon: DsIconName; title: string; text: string; tone: string; action?: ReactElement };
  if (block) {
    next = {
      icon: block.kind === "limit" ? "hourglass" : "alert",
      tone: "bad",
      title: t(block.title.id, block.title.vars),
      text:
        block.kind === "limit"
          ? t("ui.nothing.was.lost.when.the.limit")
          : block.kind === "failures"
            ? t("ui.see.what.happened.live.then.try")
            : block.detail,
      action: (
        <div className="flex flex-wrap items-center gap-2">
          <Link className={actionButtonClassName()} to={href.live(pid, card.id)}>
            <DsIcon name="play" size={16} />
            {t("ui.see.what.happened")}
          </Link>
          <button
            className={actionButtonClassName({ variant: "primary" })}
            disabled={busy === "retry"}
            onClick={() => studio.retry(pid, card.id)}
          >
            {t("ui.try.again")}
          </button>
        </div>
      ),
    };
  } else if (running) {
    next = {
      icon: "spinner",
      tone: "agent",
      title: t("ui.the.agent.is.refining.the.card"),
      text: t("ui.questions.and.the.summary.show.here"),
      action: (
        <Link className={actionButtonClassName()} to={href.live(pid, card.id)}>
          <DsIcon name="play" size={16} />
          {t("ui.watch.live")}
        </Link>
      ),
    };
  } else if (!card.facts.refined && !open.length) {
    next = {
      icon: "play",
      tone: "",
      title: t("ui.refinement.hasn.t.run.yet"),
      text: card.facts.size.set ? t("ui.the.agent.will.read.the.card") : t("ui.the.agent.will.read.the.card.2"),
      action: (
        <button
          className={actionButtonClassName({ variant: "primary" })}
          disabled={busy === "run"}
          onClick={() => studio.run(pid, card.id)}
        >
          <DsIcon name="play" size={16} />
          {t("ui.start.refinement")}
        </button>
      ),
    };
  } else if (!doc) {
    next = {
      icon: "hourglass",
      tone: "",
      title: t("ui.refinement.hasn.t.started.yet"),
      text: t("ui.continue.with.the.agents.to.refine"),
    };
  } else if (open.length) {
    next = {
      icon: "help",
      tone: "you",
      title: t("ui.answer.question.to.close.refinement.answer", { n: open.length }),
      text: t("ui.each.answer.shapes.scope.or.size"),
    };
  } else if (doc.status === "approved") {
    const now = card.phases.find((p) => p.state === "current");
    next = {
      icon: "check",
      tone: "ok",
      title: t("ui.refinement.approved"),
      text:
        card.situation === "done"
          ? t("ui.the.card.is.already.in.production")
          : now
            ? t("ui.the.card.is.now.at", { phase: t(PHASE_LABEL[now.key]) })
            : t("ui.the.card.moved.on.to.the"),
    };
  } else if (decision && here) {
    next = {
      icon: "check",
      tone: "you",
      title: t("ui.check.the.summary.and.approve"),
      text: t("ui.if.something.is.off.send.it"),
    };
  } else {
    next = {
      icon: "check",
      tone: "",
      title: t("ui.questions.answered"),
      text: t("ui.continue.with.the.agents.to.refine.2"),
    };
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <NextStep pid={pid} card={card} next={next} />

      <div className={cardSplitClassName()}>
        <div className={cardSplitWideClassName("flex flex-col gap-3.5")}>
          {!doc ? (
            <Empty
              icon="filetext"
              title={t("ui.refinement.hasn.t.started.yet")}
              text={t("ui.the.agent.writes.this.document.when")}
            />
          ) : !card.facts.refined && !open.length ? (
            <Empty
              icon="hourglass"
              title={t("ui.nothing.to.check.yet")}
              text={t("ui.when.the.agent.finishes.refinement.its")}
            />
          ) : open.length ? (
            <QuestionWizard pid={pid} card={card} questions={questions} approved={doc.status === "approved"} />
          ) : (
            <ReviewChecklist pid={pid} doc={doc} card={card} questions={questions} onRead={() => setReading(true)} />
          )}
        </div>
        <aside className={cardSplitNarrowClassName("flex flex-col gap-3.5")}>
          {doc && <DocumentCard pid={pid} card={card} doc={doc} onRead={() => setReading(true)} />}
          <section className={cardClassName({ pad: true }, "flex flex-col gap-2.5")}>
            <h3 className="flex flex-wrap items-center gap-2">
              <DsIcon name="check" size={16} />
              {t("ui.acceptance.criteria")}
              <span className="text-faint" style={{ fontWeight: 400, marginLeft: "auto", fontSize: 12 }}>
                {card.criteria.length}
              </span>
            </h3>
            {card.criteria.length > 0 && (
              <span className="text-faint" style={{ fontSize: 12 }}>
                {t("ui.what.each.criterion.guarantees")}
              </span>
            )}
            {card.criteria.map((c, i) => (
              <div key={c.id} className={criterionMiniClassName()}>
                <span className={criterionIndexClassName(true)}>{/-(\d+)$/.exec(c.id)?.[1] ?? i + 1}</span>
                <CriterionGist id={c.id} text={c.text} gist={criterionGist(c.text)} />
              </div>
            ))}
            {!card.criteria.length && (
              <span className="text-faint" style={{ fontSize: 12.5 }}>
                {open.length ? t("ui.criteria.show.up.after.your.answers") : t("ui.no.criteria.yet")}
              </span>
            )}
          </section>
          <SizeCard card={card} />
        </aside>
      </div>

      {reading && doc && (
        <Dialog
          wide
          title={card.type === "feature" ? t("ui.refined.card") : t("ui.diagnosis")}
          subtitle={t("ui.words", { n: doc.words })}
          icon={<DsIcon name="filetext" />}
          onClose={() => setReading(false)}
        >
          <DocumentReader doc={doc} card={card} pid={pid} />
        </Dialog>
      )}
    </div>
  );
}

function DocumentCard({
  pid,
  card,
  doc,
  onRead,
}: {
  pid: string;
  card: CardDetail;
  doc: Document;
  onRead: () => void;
}) {
  const studio = useStudio();
  return (
    <section className={cardClassName({ pad: true }, "flex flex-col gap-2.5")}>
      <div className="flex flex-wrap items-center gap-2">
        <DsIcon name="filetext" size={16} />
        <b style={{ fontSize: 13 }}>{card.type === "feature" ? t("ui.refined.card") : t("ui.diagnosis")}</b>
        <span
          className={inlineChipClassName(
            { tone: doc.status === "approved" ? "ok" : card.facts.refined ? "you" : undefined },
            "ml-auto",
          )}
        >
          {doc.status === "approved"
            ? t("ui.approved.2")
            : card.facts.refined
              ? t("ui.draft")
              : t("ui.waiting.for.the.agent")}
        </span>
      </div>
      <span className="text-faint" style={{ fontSize: 12 }}>
        {t("ui.everything.the.agent.wrote.with.your")}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button className={actionButtonClassName({ size: "sm" })} onClick={onRead}>
          <DsIcon name="filetext" size={16} />
          {t("ui.read.document")}
        </button>
        <button
          className={actionButtonClassName({ size: "sm" })}
          onClick={() => studio.openInEditor(pid, `${cardDir(card)}/${doc.file}`)}
        >
          <DsIcon name="code" size={16} />
          {t("ui.open.in.editor")}
        </button>
      </div>
    </section>
  );
}

/** One question at a time: pick an option (1–9) or write another answer, Enter answers and moves on. */
export function QuestionWizard({
  pid,
  card,
  questions,
  approved,
  docLabel,
}: {
  pid: string;
  card: CardDetail;
  questions: Question[];
  approved: boolean;
  docLabel?: (target: string) => string;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const firstOpen = Math.max(
    0,
    questions.findIndex((q) => q.status === "open"),
  );
  const [index, setIndex] = useState(firstOpen);
  const [picked, setPicked] = useState<number | null>(null);
  const [other, setOther] = useState(false);
  const [typed, setTyped] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const q = questions[Math.min(index, questions.length - 1)]!;
  const answered = questions.filter((x) => x.status !== "open").length;
  const value = other ? typed.trim() : picked != null ? (q.options[picked] ?? "") : "";
  const isOpen = q.status === "open";

  useEffect(() => {
    setPicked(isOpen && q.options.length ? 0 : null);
    setOther(isOpen && !q.options.length);
    setTyped("");
  }, [q.id, isOpen, q.options.length]);
  useEffect(() => {
    if (other) area.current?.focus();
  }, [other]);

  const submit = async () => {
    if (!value || !isOpen) return;
    const ok = await studio.answer(pid, card.id, q.id, q.target, value);
    if (!ok) return;
    const after = questions.findIndex((x, i) => i > index && x.status === "open" && x.id !== q.id);
    const before = questions.findIndex((x) => x.status === "open" && x.id !== q.id);
    setIndex(after >= 0 ? after : before >= 0 ? before : index);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement;
      if (e.key === "Enter" && (!typing || e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void submit();
        return;
      }
      if (typing || !isOpen) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) {
        setPicked(n - 1);
        setOther(false);
      } else if (e.key === "0" || e.key.toLowerCase() === "o") {
        setOther(true);
      } else if (e.key === "ArrowRight" && index < questions.length - 1) setIndex(index + 1);
      else if (e.key === "ArrowLeft" && index > 0) setIndex(index - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return (
    <section className={refineWizardClassName(cardClassName())} aria-label={t("ui.refinement.questions")}>
      <header className={refineWizardHeadClassName()}>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[12.5px] text-faint">
            {t("ui.question.of", { n: index + 1, total: questions.length })}
          </span>
          <span className="text-faint ml-auto" style={{ fontSize: 12 }}>
            {t("ui.of.answered", { done: answered, total: questions.length })}
          </span>
        </div>
        <div className={refineWizardStepsClassName()} role="tablist">
          {questions.map((x, i) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={i === index}
              title={x.id}
              className={refineWizardDotClassName({ on: i === index, done: x.status !== "open" })}
              onClick={() => setIndex(i)}
            >
              {x.status !== "open" ? <DsIcon name="check" size={16} /> : i + 1}
            </button>
          ))}
        </div>
        <div className={refineWizardBarClassName()}>
          <span
            className={refineWizardBarFillClassName()}
            style={{ width: `${(answered / questions.length) * 100}%` }}
          />
        </div>
      </header>

      <div className={refineWizardBodyClassName()} key={q.id}>
        <span className="font-mono text-xs text-faint">
          {q.id}
          {docLabel ? ` · ${docLabel(q.target)}` : ""}
        </span>
        <div className={refineWizardQuestionClassName()}>
          <Markdown text={q.question} />
        </div>

        {isOpen ? (
          <div className="flex flex-col gap-2" role="radiogroup">
            {q.options.map((option, i) => (
              <button
                key={option}
                role="radio"
                aria-checked={!other && picked === i}
                className={refineChoiceClassName(!other && picked === i)}
                onClick={() => {
                  setPicked(i);
                  setOther(false);
                }}
              >
                <Kbd className={refineChoiceKbdClassName(!other && picked === i)}>{i + 1}</Kbd>
                <span className={refineChoiceTextClassName()}>
                  <Markdown text={option} />
                </span>
                {i === 0 && <span className={inlineChipClassName({ tone: "you" })}>{t("ui.suggested")}</span>}
              </button>
            ))}
            <button
              role="radio"
              aria-checked={other}
              className={refineChoiceClassName(other)}
              onClick={() => setOther(true)}
            >
              <Kbd className={refineChoiceKbdClassName(other)}>
                <DsIcon name="edit" size={16} />
              </Kbd>
              <span className={refineChoiceTextClassName("text-muted")}>
                {q.options.length ? t("ui.another.answer") : t("ui.your.answer")}
              </span>
            </button>
            {other && (
              <textarea
                ref={area}
                className={inputClassName(undefined, { textarea: true })}
                rows={3}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={t("ui.write.the.answer.as.you.d")}
                aria-label={t("ui.answer.to", { id: q.id })}
              />
            )}
          </div>
        ) : (
          <AnswerCard
            answer={q.answer ?? ""}
            onChange={approved ? undefined : () => void studio.reopen(pid, card.id, q.id, q.target)}
            busy={busy === "reopen"}
          />
        )}
      </div>

      <footer className={refineWizardFootClassName()}>
        <button className={actionButtonClassName()} disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <DsIcon name="chev" size={16} className={chevronFlipClassName()} />
          {t("ui.back")}
        </button>
        <span className={refineWizardFootHintClassName()}>{t("ui.1.9.picks.enter.answers.moves")}</span>
        {isOpen ? (
          <button
            className={actionButtonClassName({ variant: "primary" })}
            disabled={!value || busy === "answer"}
            onClick={() => void submit()}
          >
            {busy === "answer" ? <DsIcon name="spinner" size={16} className="animate-spin" /> : null}
            {t("ui.answer.and.continue")}
            <Kbd>↵</Kbd>
          </button>
        ) : (
          <button
            className={actionButtonClassName()}
            disabled={index >= questions.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            {t("ui.next")}
            <DsIcon name="chev" size={16} />
          </button>
        )}
      </footer>
    </section>
  );
}

/** Nothing left to answer: the few things a developer checks, each opening to what the document says. */
function ReviewChecklist({
  pid,
  doc,
  card,
  questions,
  onRead,
}: {
  pid: string;
  doc: Document;
  card: CardDetail;
  questions: Question[];
  onRead: () => void;
}) {
  const approved = doc.status === "approved";
  const sections = useMemo(() => documentSections(doc.body), [doc.body]);
  const items = REVIEW.map((title) => sections.find((s) => s.title.toLowerCase() === title.toLowerCase())).filter(
    (s): s is { title: string; text: string } => !!s && !!s.text,
  );
  const [open, setOpen] = useState<string | null>("__criteria");
  const focus = useFocusRef();
  useEffect(() => {
    if (!focus) return;
    if (focus.startsWith("CRITERION-")) setOpen("__criteria");
    else if (questions.some((q) => q.id === focus)) setOpen("__answers");
    else {
      const at = sectionHolding(items, focus);
      if (at) setOpen(at);
    }
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className={reviewListClassName(cardClassName(undefined, "flex flex-col gap-2.5"))}>
      <header className="flex flex-wrap items-center gap-2 px-[18px] py-3.5">
        <h3>{t("ui.what.to.check")}</h3>
        <button className={actionButtonClassName({ size: "sm" }, "ml-auto")} onClick={onRead}>
          <DsIcon name="filetext" size={16} />
          {t("ui.read.the.whole.document")}
        </button>
      </header>
      {questions.length > 0 && (
        <Item
          title={t("ui.your.answers")}
          count={questions.length}
          open={open === "__answers"}
          onToggle={() => setOpen(open === "__answers" ? null : "__answers")}
        >
          <AnswerRail pid={pid} card={card} questions={questions} locked={approved} />
        </Item>
      )}
      <Item
        title={t("ui.acceptance.criteria")}
        count={card.criteria.length}
        open={open === "__criteria"}
        onToggle={() => setOpen(open === "__criteria" ? null : "__criteria")}
      >
        <CriteriaRail card={card} />
        {!card.criteria.length && (
          <span className="text-faint" style={{ fontSize: 13 }}>
            {t("ui.no.criteria.yet")}
          </span>
        )}
      </Item>
      {items.map((s) => (
        <Item
          key={s.title}
          title={docHeading(s.title)}
          count={traceItems(s.text)?.length}
          open={open === s.title}
          onToggle={() => setOpen(open === s.title ? null : s.title)}
        >
          <SectionBody title={s.title} text={s.text} card={card} doc={doc} />
        </Item>
      ))}
    </section>
  );
}

/** The size, and who set it, when and why: a developer when creating the card, or the agent in the refinement. */
function SizeCard({ card }: { card: CardDetail }) {
  const d = card.facts.size;
  return (
    <section className={cardClassName({ pad: true }, "flex flex-col gap-2")}>
      <div className="flex flex-wrap items-center gap-2">
        <DsIcon name="bars" size={16} />
        <b style={{ fontSize: 13 }}>{t("ui.size")}</b>
        <span style={{ marginLeft: "auto" }}>
          <SizeBadge card={card} />
        </span>
      </div>
      {d.set ? (
        <>
          <span style={{ fontSize: 12.5, color: "var(--text-2)" }}>{sizeWho(d)}</span>
          {d.reason && !d.reason.toLowerCase().startsWith("escolhido pel") && (
            <span className="text-faint" style={{ fontSize: 12.5 }}>
              “{d.reason}”
            </span>
          )}
        </>
      ) : (
        <span className="text-faint" style={{ fontSize: 12.5 }}>
          {t("ui.nobody.set.it.yet.the.model")}
        </span>
      )}
      <span className="text-xs text-faint">{t("ui.the.size.sets.how.much.documentation")}</span>
    </section>
  );
}
