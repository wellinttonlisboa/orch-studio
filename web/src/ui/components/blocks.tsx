// One visual language for every document block: a rail on the left (marker and line, like the plan's
// timeline) and a card per item, with trace ids (CRITERION-1, TASK-2, TEST-3...) as chips that lead to
// the screen where that item lives.
import { t as tr } from "../i18n/index.ts";
import { docHeading, docTitle } from "../doc-text.ts";
import React, { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  bulletItems,
  documentSections,
  scenarioOf,
  splitAnswer,
  traceItems,
  type CardDetail,
  type Document,
  type PhaseKey,
  type Question,
  type Screen,
} from "../../domain/card.ts";
import { InlineMarkdown, Markdown, markdownHtml } from "./common.tsx";
import { useStudio, useStudioState } from "../context.tsx";
import { href, Link, navigate, useRoute } from "../router/index.ts";
import {
  criterionGistButtonClassName,
  criterionGistChevronClassName,
  criterionGistTextClassName,
  scenarioStepBodyClassName,
  scenarioStepLabelClassName,
  scenarioStepsClassName,
  traceRationaleClassName,
  traceRationaleLabelClassName,
} from "../../shared/ui/ds/criteria-scenario.tsx";
import {
  documentReaderClassName,
  documentReaderCountClassName,
  documentReaderHeadingClassName,
  documentReaderOriginClassName,
  documentReaderSectionClassName,
  documentReaderTitleClassName,
} from "../../shared/ui/ds/document-reader.tsx";
import { proseDocumentClassName, proseRichClassName } from "../../shared/ui/ds/prose-document.tsx";
import {
  chevronRotClassName,
  reviewBodyClassName,
  reviewItemClassName,
  reviewListClassName,
  reviewToggleClassName,
  wizardAnswerClassName,
} from "../../shared/ui/ds/refine-flow.tsx";
import {
  BLOCK_RAIL_CARD_FLASH,
  blockRailCardClassName,
  blockRailClassName,
  blockRailFootClassName,
  blockRailHeadClassName,
  blockRailIdClassName,
  blockRailItemClassName,
  blockRailMarkClassName,
  blockRailMarkColClassName,
  blockRailProseClassName,
  blockRailTitleClassName,
  refChipClassName,
  refGroupClassName,
  refLabelClassName,
} from "../../shared/ui/ds/block-rail.tsx";
import { cardClassName } from "../../shared/ui/ds/surface.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { inlineChipClassName, type InlineChipLevel, type InlineChipTone } from "../../shared/ui/ds/inline-chip.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";

// ------------------------------------------------------------------------------------------- references

interface Refs {
  pid: string;
  card: string;
  adrs: Record<string, string>;
}
const RefsContext = createContext<Refs | null>(null);
export const useRefs = () => useContext(RefsContext);

const KIND_LABEL: Record<string, string> = {
  CRITERION: "ui.acceptance.criterion",
  RULE: "ui.business.rule",
  TASK: "ui.plan.task",
  TEST: "ui.test.case",
  DECISION: "ui.technical.decision",
  DEVIATION: "ui.plan.deviation",
  FINDING: "ui.code.review.finding",
  ACTION: "ui.action",
  QUESTION: "ui.question",
  PROMPT: "ui.prompt",
  DEFECT: "ui.defect",
};

const TARGET: Record<string, [Screen, PhaseKey]> = {
  CRITERION: ["specify", "specify"],
  RULE: ["specify", "specify"],
  QUESTION: ["specify", "specify"],
  DECISION: ["plan", "analysis"],
  TEST: ["plan", "test-design"],
  TASK: ["plan", "tasks"],
  DEVIATION: ["plan", "tasks"],
  PROMPT: ["prompts", "prompts"],
  FINDING: ["quality", "review"],
};

export const kindOf = (id: string) => id.replace(/-\d+$/, "");

/** Where an id opens: the screen and step of its kind, with the item in focus. */
export function refHref(refs: Refs, id: string): string | null {
  const target = TARGET[kindOf(id)];
  if (!target) return null;
  const base = href.card(refs.pid, refs.card, target[0], target[1]);
  return `${base}${base.includes("?") ? "&" : "?"}focus=${encodeURIComponent(id)}`;
}

const ESC = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const ID_IN_TEXT = /\b([A-Z][A-Z0-9]*-\d+)\b/g;
const FILE_PATH = /^[\w@.-]+(?:\/[\w@.-]+)+\.[A-Za-z0-9]{1,8}(?::\d+(?:-\d+)?)?$/;

/** Trace ids in the text become chips that open their item; file paths in code open in the studio. */
function linkify(html: string, refs: Refs | null): string {
  let inCode = 0,
    inLink = 0;
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith("<")) {
        if (/^<code\b/i.test(part)) inCode++;
        else if (/^<\/code>/i.test(part)) inCode = Math.max(0, inCode - 1);
        else if (/^<a\b/i.test(part)) inLink++;
        else if (/^<\/a>/i.test(part)) inLink = Math.max(0, inLink - 1);
        return part;
      }
      if (inLink) return part;
      if (inCode) {
        const text = part.replace(/&amp;/g, "&").trim();
        return FILE_PATH.test(text)
          ? `<span class="file-link" data-file="${ESC(text.replace(/:\d+(?:-\d+)?$/, ""))}" title="${ESC(tr("ui.open.in.the.studio", { file: text }))}">${part}</span>`
          : part;
      }
      return part.replace(ID_IN_TEXT, (id) => {
        const kind = kindOf(id);
        const label = KIND_LABEL[kind] ? tr(KIND_LABEL[kind]! as import("../i18n/index.ts").I18nKey) : id;
        const to = refs ? refHref(refs, id) : null;
        const chipClass = refChipClassName(kind.toLowerCase(), !!to, "font-mono");
        return `<span class="${chipClass}"${to ? ` data-to="${ESC(to)}"` : ""} title="${ESC(to ? tr("ui.open.3", { kind: label, id }) : label)}">${id}</span>`;
      });
    })
    .join("");
}

/** Markdown with trace ids and file paths that lead somewhere: the text of every document block. */
export function RichText({ text, inline, className }: { text: string; inline?: boolean; className?: string }) {
  const refs = useContext(RefsContext);
  const html = useMemo(() => linkify(markdownHtml(text, !!inline), refs), [text, inline, refs]);
  const go = (e: React.MouseEvent<HTMLElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-to],[data-file]");
    if (!el || !refs) return;
    e.preventDefault();
    if (el.dataset.to) navigate(el.dataset.to);
    else if (el.dataset.file) navigate(href.files(refs.pid, el.dataset.file));
  };
  const Tag = inline ? "span" : "div";
  return (
    <Tag className={proseRichClassName(inline, className)} onClick={go} dangerouslySetInnerHTML={{ __html: html }} />
  );
}

/** The trace id the address asks to show (?focus=TASK-2). */
export function useFocusRef(): string | null {
  useRoute(); // re-render when the address changes
  return new URLSearchParams(location.search).get("focus");
}

/** Gives the blocks below the card they belong to, and brings the focused item into view. */
export function RefsProvider({
  pid,
  card,
  adrs,
  children,
}: {
  pid: string;
  card: string;
  adrs?: Record<string, string>;
  children: ReactNode;
}) {
  const focus = useFocusRef();
  useEffect(() => {
    if (!focus) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const el = document.querySelector<HTMLElement>(`[data-ref="${CSS.escape(focus)}"]`);
      if (el || ++tries > 30) {
        window.clearInterval(timer);
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.remove(BLOCK_RAIL_CARD_FLASH);
        void el.offsetWidth;
        el.classList.add(BLOCK_RAIL_CARD_FLASH);
      }
    }, 80);
    return () => window.clearInterval(timer);
  }, [focus, location.pathname]);
  const value = useMemo(() => ({ pid, card, adrs: adrs ?? {} }), [pid, card, adrs]);
  return <RefsContext.Provider value={value}>{children}</RefsContext.Provider>;
}

/** A trace id as a chip in the color of its kind; it opens the item where it is written. */
export function RefChip({ id }: { id: string }) {
  const refs = useContext(RefsContext);
  const kind = kindOf(id);
  const label = KIND_LABEL[kind] ? tr(KIND_LABEL[kind]! as import("../i18n/index.ts").I18nKey) : id;
  const chip = refChipClassName(kind.toLowerCase(), false, "font-mono");
  const to = refs ? refHref(refs, id) : null;
  if (!to)
    return (
      <span className={chip} title={label}>
        {id}
      </span>
    );
  return (
    <Link
      to={to}
      className={refChipClassName(kind.toLowerCase(), true, "font-mono")}
      title={tr("ui.open.3", { kind: label, id })}
    >
      {id}
    </Link>
  );
}

/** A labelled group of chips ("atende CRITERION-1 CRITERION-2"); nothing when empty. */
export function RefGroup({ label, ids }: { label: string; ids: string[] }) {
  if (!ids.length) return null;
  return (
    <span className={refGroupClassName()}>
      <span className={refLabelClassName()}>{label}</span>
      {ids.map((r) => (
        <RefChip key={r} id={r} />
      ))}
    </span>
  );
}

// ------------------------------------------------------------------------------------------- rail

export function Rail({ children }: { children: ReactNode }) {
  return <div className={blockRailClassName()}>{children}</div>;
}

/** One item: a marker on the rail, then a card with a header line, the body and the references. */
export function RailItem({
  refId,
  marker,
  tone,
  head,
  foot,
  children,
}: {
  refId?: string;
  marker: ReactNode;
  tone?: string;
  head?: ReactNode;
  foot?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={blockRailItemClassName()}>
      <div className={blockRailMarkColClassName()} data-rail-mark>
        <span className={blockRailMarkClassName(tone)}>{marker}</span>
      </div>
      <article className={blockRailCardClassName()} data-ref={refId}>
        {head && <header className={blockRailHeadClassName()}>{head}</header>}
        {children}
        {foot && <footer className={blockRailFootClassName()}>{foot}</footer>}
      </article>
    </div>
  );
}

const numberOf = (id: string, i: number) => /-(\d+)$/.exec(id)?.[1] ?? String(i + 1);

// ------------------------------------------------------------------------------------------- blocks

/** Accordion row of a document card. */
export function Item({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className={reviewItemClassName()}>
      <button type="button" className={reviewToggleClassName()} onClick={onToggle} aria-expanded={open}>
        <DsIcon name="chev" size={16} className={chevronRotClassName(open)} />
        <span>{title}</span>
        {count != null && (
          <span className="text-faint" style={{ marginLeft: "auto", fontSize: 12 }}>
            {count}
          </span>
        )}
      </button>
      {open && <div className={reviewBodyClassName()}>{children}</div>}
    </div>
  );
}

/** An answer as the developer gave it, with who and when, and a way to change it while the step is not approved. */
export function AnswerCard({ answer, onChange, busy }: { answer: string; onChange?: () => void; busy?: boolean }) {
  const a = splitAnswer(answer);
  return (
    <div className={wizardAnswerClassName()}>
      <DsIcon name="check" size={16} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[12.5px] text-faint">{tr("ui.your.answer")}</span>
        <Markdown text={a.text} />
        {(a.by || a.day) && <span className="text-xs text-faint">{[a.by, a.day].filter(Boolean).join(" · ")}</span>}
      </div>
      {onChange && (
        <button
          type="button"
          className={actionButtonClassName({ size: "sm" })}
          disabled={busy}
          onClick={onChange}
          title={tr("ui.reopens.the.question.to.answer.it")}
        >
          <DsIcon name="edit" size={16} />
          {tr("ui.change.answer")}
        </button>
      )}
    </div>
  );
}

/** The questions of a document with the developer's answers; each answer can change until the document is approved. */
export function AnswerRail({
  pid,
  card,
  questions,
  locked,
}: {
  pid: string;
  card: CardDetail;
  questions: Question[];
  locked: boolean;
}) {
  const studio = useStudio();
  const busy = useStudioState((st) => st.busy);
  return (
    <Rail>
      {questions.map((q, i) => (
        <RailItem
          key={`${q.target}-${q.id}`}
          refId={q.id}
          marker={q.status === "open" ? numberOf(q.id, i) : <DsIcon name="check" size={16} />}
          tone={q.status === "open" ? "you" : "done"}
          head={
            <>
              <span className={blockRailIdClassName()}>{q.id}</span>
              <span className={inlineChipClassName({ tone: q.status === "open" ? "you" : "ok" })}>
                {q.status === "open" ? tr("ui.no.answer") : tr("ui.answered.3")}
              </span>
            </>
          }
        >
          <div className={blockRailTitleClassName()}>
            <RichText text={q.question} />
          </div>
          {q.status !== "open" && (
            <AnswerCard
              answer={q.answer ?? ""}
              onChange={locked ? undefined : () => void studio.reopen(pid, card.id, q.id, q.target)}
              busy={busy === "reopen"}
            />
          )}
        </RailItem>
      ))}
    </Rail>
  );
}

/** A scenario as given / when / then, each on its own line. */
export function ScenarioLines({ text }: { text: string }) {
  const sc = scenarioOf(text);
  if (!sc)
    return (
      <div className={blockRailTitleClassName()}>
        <RichText inline text={text} />
      </div>
    );
  return (
    <dl className={scenarioStepsClassName()}>
      <dt className={scenarioStepLabelClassName()}>{tr("ui.given.2")}</dt>
      <dd className={scenarioStepBodyClassName()}>
        <RichText inline text={sc.given} />
      </dd>
      <dt className={scenarioStepLabelClassName()}>{tr("ui.when.2")}</dt>
      <dd className={scenarioStepBodyClassName()}>
        <RichText inline text={sc.when} />
      </dd>
      <dt className={scenarioStepLabelClassName(true)}>{tr("ui.then.2")}</dt>
      <dd className={scenarioStepBodyClassName(true)}>
        <RichText inline text={sc.then} />
      </dd>
    </dl>
  );
}

/** Acceptance criteria, with the tasks that build each one and the tests that prove it. */
export function CriteriaRail({ card }: { card: CardDetail }) {
  return (
    <Rail>
      {card.criteria.map((c, i) => (
        <RailItem
          key={c.id}
          refId={c.id}
          marker={numberOf(c.id, i)}
          tone="k-criterion"
          head={<span className={blockRailIdClassName()}>{c.id}</span>}
          foot={
            <>
              <RefGroup
                label={tr("ui.tasks.2")}
                ids={card.tasks.filter((t) => t.criteria.includes(c.id)).map((t) => t.id)}
              />
              <RefGroup
                label={tr("ui.tests.2")}
                ids={card.tests.filter((t) => t.criteria.includes(c.id)).map((t) => t.id)}
              />
            </>
          }
        >
          <ScenarioLines text={c.text} />
        </RailItem>
      ))}
    </Rail>
  );
}

const TAG_TONE: Record<string, string> = {
  adr: "adr",
  blocker: "bad",
  major: "you",
  open: "you",
  resolved: "ok",
  fixed: "ok",
};
const TAG_HINT: Record<string, string> = {
  adr: "ui.a.decision.that.holds.beyond.this.2",
};

/** Traced bullets (RULE-1, DECISION-2, DEVIATION-3...) as rail items. */
export function TraceRail({ items }: { items: NonNullable<ReturnType<typeof traceItems>> }) {
  const refs = useContext(RefsContext);
  const studio = useStudio();
  const busy = useStudioState((st) => st.busy);
  return (
    <Rail>
      {items.map((it, i) => (
        <RailItem
          key={it.id}
          refId={it.id}
          marker={numberOf(it.id, i)}
          tone={`k-${it.kind.toLowerCase()}`}
          head={
            <>
              <span className={blockRailIdClassName()}>{it.id}</span>
              {it.tags.map((t) => (
                <span
                  key={t}
                  className={inlineChipClassName({
                    traceTag: true,
                    ...(TAG_TONE[t.toLowerCase()] ? { tone: TAG_TONE[t.toLowerCase()] as InlineChipTone } : {}),
                  })}
                  title={
                    TAG_HINT[t.toLowerCase()]
                      ? tr(TAG_HINT[t.toLowerCase()]! as import("../i18n/index.ts").I18nKey)
                      : undefined
                  }
                >
                  {t}
                </span>
              ))}
              {refs &&
                it.kind === "DECISION" &&
                it.tags.some((t) => t.toUpperCase() === "ADR") &&
                (refs.adrs[it.id] === "proposed" ? (
                  <Link
                    to={href.knowledge(refs.pid, "adr")}
                    className={inlineChipClassName({ tone: "you", link: true }, "ml-auto no-underline")}
                    title={tr("ui.the.agent.suggested.an.adr.for")}
                  >
                    <DsIcon name="sparkle" size={16} />
                    {tr("ui.adr.suggested")}
                  </Link>
                ) : refs.adrs[it.id] ? (
                  <Link
                    to={href.knowledge(refs.pid, "adr")}
                    className={inlineChipClassName({ tone: "adr", link: true }, "ml-auto")}
                    title={tr("ui.already.a.project.adr.open")}
                  >
                    <DsIcon name="scale" size={16} />
                    {refs.adrs[it.id]}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={actionButtonClassName({ size: "sm" }, "ml-auto")}
                    disabled={busy === "knowledge:promote"}
                    title={tr("ui.becomes.a.project.adr.with.this")}
                    onClick={() => void studio.promote(refs.pid, refs.card, it.id)}
                  >
                    <DsIcon name="scale" size={16} />
                    {tr("ui.promote.to.adr")}
                  </button>
                ))}
            </>
          }
          foot={it.refs.length ? <RefGroup label={tr("ui.serves")} ids={it.refs} /> : undefined}
        >
          <div className={blockRailTitleClassName()}>
            <RichText inline text={it.text} />
          </div>
          {it.why && (
            <div className={traceRationaleClassName()}>
              <span className={traceRationaleLabelClassName()}>{tr("ui.why")}</span>
              <RichText inline text={it.why} />
            </div>
          )}
        </RailItem>
      ))}
    </Rail>
  );
}

/** The development plan's tasks in order, each with what it builds and the tests it has to make pass. */
export function TaskRail({ card }: { card: CardDetail }) {
  return (
    <Rail>
      {card.tasks.map((t, i) => (
        <RailItem
          key={t.id}
          refId={t.id}
          tone={t.status === "done" ? "done" : "k-task"}
          marker={t.status === "done" ? <DsIcon name="check" size={16} /> : numberOf(t.id, i)}
          head={
            <>
              <span className={blockRailIdClassName()}>{t.id}</span>
              <span>
                {t.dependsOn.length ? tr("ui.after", { deps: t.dependsOn.join(", ") }) : tr("ui.starts.first")}
              </span>
              {t.status && (
                <span
                  className={inlineChipClassName(
                    {
                      tone: t.status === "done" ? "ok" : t.status === "blocked" ? "bad" : undefined,
                    },
                    "ml-auto",
                  )}
                >
                  {t.status}
                </span>
              )}
            </>
          }
          foot={
            <>
              <RefGroup label={tr("ui.serves")} ids={t.criteria} />
              <RefGroup label={tr("ui.tests.2")} ids={t.tests} />
              {t.prompt && <RefGroup label={tr("ui.prompt.2")} ids={[t.prompt]} />}
            </>
          }
        >
          <div className={blockRailTitleClassName()}>
            <RichText inline text={t.title} />
          </div>
        </RailItem>
      ))}
    </Rail>
  );
}

export const LEVEL_LABEL: Record<string, string> = {
  unit: "UNIT",
  integration: "INTEGRATION",
  e2e: "E2E",
  contract: "CONTRACT",
  manual: "MANUAL",
};

const resultTone = (r: string | null) => (r === "passed" ? "done" : r === "failed" ? "bad" : "k-test");

/** The test plan's cases, with their level (unit, integration...), what each proves and who makes it pass. */
export function TestRail({ card }: { card: CardDetail }) {
  return (
    <Rail>
      {card.tests.map((t, i) => (
        <RailItem
          key={t.id}
          refId={t.id}
          tone={resultTone(t.result)}
          marker={t.result === "passed" ? <DsIcon name="check" size={16} /> : numberOf(t.id, i)}
          head={
            <>
              <span className={blockRailIdClassName()}>{t.id}</span>
              {t.level && (
                <span className={inlineChipClassName({ level: t.level as InlineChipLevel })}>
                  {LEVEL_LABEL[t.level] ?? t.level}
                </span>
              )}
              {!t.automated && <span className={inlineChipClassName({ tone: "you" })}>MANUAL</span>}
              {t.result && (
                <span
                  className={inlineChipClassName(
                    {
                      tone: t.result === "passed" ? "ok" : t.result === "failed" ? "bad" : undefined,
                    },
                    "ml-auto",
                  )}
                >
                  {t.result}
                </span>
              )}
            </>
          }
          foot={
            <>
              <RefGroup label={tr("ui.proves")} ids={t.criteria} />
              <RefGroup
                label={tr("ui.built.in")}
                ids={card.tasks.filter((x) => x.tests.includes(t.id)).map((x) => x.id)}
              />
            </>
          }
        >
          <ScenarioLines text={t.scenario} />
        </RailItem>
      ))}
    </Rail>
  );
}

/** A section body: the rail that fits what it holds, or the markdown as written. */
export function SectionBody({
  title,
  text,
  card,
  doc,
  continuous,
}: {
  title?: string;
  text: string;
  card?: CardDetail;
  doc?: Document;
  /** Plain prose as continuous text (no rail card per section). */
  continuous?: boolean;
}) {
  const items = useMemo(() => traceItems(text), [text]);
  const name = (title ?? "").toLowerCase();
  if (card && /^crit[ée]rios de aceite/.test(name) && card.criteria.length && doc?.name !== "bug")
    return <CriteriaRail card={card} />;
  if (card && name === "tasks" && card.tasks.length) return <TaskRail card={card} />;
  if (card && /^casos de teste/.test(name) && card.tests.length) return <TestRail card={card} />;
  if (items) return <TraceRail items={items} />;
  const bullets = bulletItems(text);
  if (bullets) return <BulletRail items={bullets} />;
  if (continuous) return <RichText text={text} className={proseDocumentClassName()} />;
  return <ProseCard text={text} />;
}

/** Bullets without ids, one card each on the rail; "[ ]" and "[x]" become a checklist. */
export function BulletRail({ items }: { items: string[] }) {
  return (
    <Rail>
      {items.map((raw, i) => {
        const box = /^\[( |x|X)\]\s*/.exec(raw);
        const text = box ? raw.slice(box[0].length) : raw;
        const checked = box ? box[1] !== " " : null;
        return (
          // a checklist keeps one kind of marker: a check when marked, an empty mark when not; numbers are
          // for plain lists only, so a check never sits next to a number
          <RailItem
            key={i}
            marker={checked ? <DsIcon name="check" size={16} /> : checked === false ? "" : i + 1}
            tone={checked ? "done" : checked === false ? "unchecked" : "k-note"}
          >
            <div className={blockRailTitleClassName()}>
              <RichText inline text={text} />
            </div>
          </RailItem>
        );
      })}
    </Rail>
  );
}

/** Running text, in the same card as the rest of the blocks. */
export function ProseCard({ text }: { text: string }) {
  return (
    <Rail>
      <RailItem marker={<DsIcon name="filetext" size={16} />} tone="k-note">
        <RichText text={text} className={blockRailProseClassName()} />
      </RailItem>
    </Rail>
  );
}

/** Which section holds an item: where it is defined (**ID** or a table row), or else where it is cited. */
export function sectionHolding(sections: { title: string; text: string }[], id: string): string | null {
  const defined = sections.find(
    (s) => s.text.includes(`**${id}**`) || new RegExp(`^\\|\\s*${id}\\s*\\|`, "m").test(s.text),
  );
  return (defined ?? sections.find((s) => new RegExp(`\\b${id}\\b`).test(s.text)))?.title ?? null;
}

/** A document's sections as an accordion: what a developer reads before approving. Questions come first. */
export function DocSections({
  doc,
  card,
  pid,
  onRead,
  title,
}: {
  doc: Document;
  card: CardDetail;
  pid: string;
  onRead: () => void;
  title: string;
}) {
  const sections = useMemo(
    () => documentSections(doc.body).filter((x) => x.text && !/^d[úu]vidas/i.test(x.title)),
    [doc.body],
  );
  const questions = card.questions.filter((q) => q.target === doc.name);
  const focus = useFocusRef();
  const [open, setOpen] = useState<string | null>(sections[0]?.title ?? null);
  useEffect(() => {
    if (!focus) return;
    if (questions.some((q) => q.id === focus)) setOpen("__answers");
    else {
      const at = sectionHolding(sections, focus);
      if (at) setOpen(at);
    }
  }, [focus, doc.name]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className={reviewListClassName(cardClassName(undefined, "flex flex-col gap-2.5"))}>
      <header className="flex flex-wrap items-center gap-2 px-[18px] py-3.5">
        <h3>{title}</h3>
        <span className={inlineChipClassName({ tone: doc.status === "approved" ? "ok" : "you" })}>
          {doc.status === "approved" ? tr("ui.approved.2") : tr("ui.draft")}
        </span>
        <button className={actionButtonClassName({ size: "sm" }, "ml-auto")} onClick={onRead}>
          <DsIcon name="filetext" size={16} />
          {tr("ui.read.the.whole.document")}
        </button>
      </header>
      {questions.length > 0 && (
        <Item
          title={tr("ui.your.answers")}
          count={questions.length}
          open={open === "__answers"}
          onToggle={() => setOpen(open === "__answers" ? null : "__answers")}
        >
          <AnswerRail pid={pid} card={card} questions={questions} locked={doc.status === "approved"} />
        </Item>
      )}
      {sections.map((x) => (
        <Item
          key={x.title}
          title={docHeading(x.title)}
          count={countOf(x, card)}
          open={open === x.title}
          onToggle={() => setOpen(open === x.title ? null : x.title)}
        >
          <SectionBody title={x.title} text={x.text} card={card} doc={doc} />
        </Item>
      ))}
      {!sections.length && (
        <span className="text-faint" style={{ padding: "0 18px 16px", fontSize: 13 }}>
          {tr("ui.the.agent.hasn.t.written.this")}
        </span>
      )}
    </section>
  );
}

function countOf(section: { title: string; text: string }, card: CardDetail): number | undefined {
  const name = section.title.toLowerCase();
  if (name === "tasks" && card.tasks.length) return card.tasks.length;
  if (/^casos de teste/.test(name) && card.tests.length) return card.tests.length;
  if (/^crit[ée]rios de aceite/.test(name) && card.criteria.length) return card.criteria.length;
  return traceItems(section.text)?.length;
}

/** The whole document, section by section, in the same blocks as the screen. */
export function DocumentReader({
  doc,
  card,
  pid,
  continuous,
}: {
  doc: Document;
  card: CardDetail;
  pid: string;
  continuous?: boolean;
}) {
  const sections = useMemo(() => documentSections(doc.body).filter((x) => x.text), [doc.body]);
  const questions = card.questions.filter((q) => q.target === doc.name);
  const title = /^#\s+(.+)$/m.exec(doc.body)?.[1];
  return (
    <div className={documentReaderClassName()}>
      {title && (
        <h2 className={documentReaderTitleClassName()}>
          <InlineMarkdown text={docTitle(title)} />
        </h2>
      )}
      {sections.map((x) => {
        const isQuestions = /^d[úu]vidas/i.test(x.title);
        if (isQuestions && !questions.length) return null;
        return (
          <section key={x.title} className={documentReaderSectionClassName()}>
            <h4 className={documentReaderHeadingClassName()}>
              {isQuestions ? tr("ui.questions.and.answers") : docHeading(x.title)}
              {countOf(x, card) != null && !isQuestions && (
                <span className={documentReaderCountClassName()}>{countOf(x, card)}</span>
              )}
            </h4>
            {isQuestions ? (
              <AnswerRail pid={pid} card={card} questions={questions} locked={doc.status === "approved"} />
            ) : /^origem/i.test(x.title) ? (
              <div className={documentReaderOriginClassName()}>
                <RichText text={x.text} />
              </div>
            ) : (
              <SectionBody title={x.title} text={x.text} card={card} doc={doc} continuous={continuous} />
            )}
          </section>
        );
      })}
    </div>
  );
}

/** One line that says what a criterion guarantees; a click shows the whole scenario, the hint shows it too. */
export function CriterionGist({ id, text, gist }: { id: string; text: string; gist: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={criterionGistButtonClassName()}
      title={open ? tr("ui.click.to.collapse") : text}
      onClick={() => setOpen(!open)}
      aria-expanded={open}
    >
      <span className={criterionGistTextClassName(open)}>
        {open ? <ScenarioLines text={text} /> : <InlineMarkdown text={gist} />}
      </span>
      <DsIcon name="chev" size={16} className={criterionGistChevronClassName(open)} />
      <span className="sr-only">{id}</span>
    </button>
  );
}
