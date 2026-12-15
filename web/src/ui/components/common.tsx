import { t } from "../i18n/index.ts";
import { docLines, docTitle } from "../doc-text.ts";
import DOMPurify from "dompurify";
import { Marked } from "marked";
import { useMemo, useState, type ReactNode } from "react";
import { readableBody, type Question } from "../../domain/card.ts";
import { highlight } from "../code.ts";
import { usePrefs } from "../prefs.ts";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import { cn } from "../../shared/lib/cn.ts";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { optionChoiceClassName, radioChoiceClassName } from "../../shared/ui/ds/choice.tsx";
import { proseDocumentClassName, proseInlineClassName } from "../../shared/ui/ds/prose-document.tsx";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

const md = new Marked({
  async: false,
  gfm: true,
  renderer: {
    code({ text, lang }: { text: string; lang?: string }) {
      const language = (lang ?? "").trim().split(/\s+/)[0] || null;
      return `<pre><code class="hljs">${highlight(text, language)}</code></pre>\n`;
    },
  },
});

/** Section headings come from Orch Studio templates, written in Portuguese; they follow the language of the studio. */
function localizeHeadings(text: string): string {
  return text.replace(
    /^(#{1,4})[ \t]+(.+?)[ \t]*$/gm,
    (_all, marks: string, title: string) => `${marks} ${docTitle(title)}`,
  );
}

/** Markdown as sanitized HTML, inline (no paragraph) or as blocks; headings follow the developer's language. */
export function markdownHtml(text: string, inline: boolean): string {
  return DOMPurify.sanitize(
    (inline ? md.parseInline(docLines(text)) : md.parse(localizeHeadings(docLines(readableBody(text))))) as string,
  );
}

/** One line of markdown (code spans, bold, links) without a paragraph around it. */
export function InlineMarkdown({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => DOMPurify.sanitize(md.parseInline(text) as string), [text]);
  return <span className={cn(proseInlineClassName(), className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Markdown({ text }: { text: string }) {
  const { lang } = usePrefs();
  const html = useMemo(
    () => DOMPurify.sanitize(md.parse(localizeHeadings(readableBody(text))) as string),
    [text, lang],
  );
  return <div className={proseDocumentClassName()} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** The message of a screen with nothing to show, or that cannot be used yet: what it is and the way out. */
export function Empty({
  icon = "dot",
  title,
  text,
  action,
  note,
  tone,
  large = false,
  fill = false,
}: {
  icon?: DsIconName;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  note?: ReactNode;
  tone?: "bad" | "you";
  large?: boolean;
  fill?: boolean; // alone in a content area (a screen, a viewer, a tab): it takes the area and sits in its middle
}) {
  return (
    <div
      data-empty-pane={fill ? "" : undefined}
      className={cn(
        "flex flex-col items-center gap-2 px-7 py-7 text-center text-[13px] text-faint",
        large && "max-w-[540px] gap-2.5",
        fill && "min-h-[calc(100vh-260px)] flex-1 justify-center",
      )}
    >
      <span
        className={cn(
          "grid place-items-center rounded-[10px] bg-raised text-text-2",
          large ? "mb-1.5 size-[54px] rounded-2xl" : "size-[38px]",
          tone === "bad" && "bg-[#f871711f] text-bad shadow-[inset_0_0_0_1px_#f8717144]",
          tone === "you" && "bg-[#f5a5241f] text-you shadow-[inset_0_0_0_1px_#f5a52444]",
        )}
      >
        <DsIcon name={icon} size={large ? 24 : 16} />
      </span>
      <strong className={cn("font-semibold text-text", large && "text-[17px]")}>{title}</strong>
      {text && <span className={cn(large && "text-[13.5px] leading-snug text-muted")}>{text}</span>}
      {action && (
        <div className={cn("flex flex-wrap items-center justify-center gap-2.5", large && "mt-2")}>{action}</div>
      )}
      {note && <span className={cn("text-xs text-faint [&_code]:text-muted", large && "mt-1")}>{note}</span>}
    </div>
  );
}

/** One open question, answered by choosing an option or typing. Records exactly what the developer chose. */
export function QuestionCard({
  question,
  onAnswer,
  busy,
}: {
  question: Question;
  onAnswer: (text: string) => void;
  busy: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const answered = question.status !== "open";
  const value = typed.trim() || picked;
  return (
    <div className="flex flex-col gap-2.5" style={{ gap: 8, paddingTop: 12, borderTop: "1px solid #2a2414" }}>
      <span className="font-mono text-xs text-you-ink">
        {question.id} · {question.document}
      </span>
      <span style={{ fontSize: 14, lineHeight: 1.45 }}>{question.question}</span>
      {answered ? (
        <span className="text-ok-ink" style={{ fontSize: 13 }}>
          {t("ui.answered", { answer: question.answer ?? "" })}
        </span>
      ) : (
        <>
          {question.options.map((option, i) => {
            const on = picked === option && !typed;
            return (
              <button
                key={option}
                className={optionChoiceClassName(on)}
                onClick={() => {
                  setPicked(option);
                  setTyped("");
                }}
              >
                <span className={radioChoiceClassName(on)} />
                {option}
                {i === 0 && <span className="ml-auto text-xs text-you-ink">{t("ui.suggested")}</span>}
              </button>
            );
          })}
          <input
            className={inputClassName()}
            placeholder={question.options.length ? t("ui.or.write.another.answer") : t("ui.your.answer")}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label={t("ui.answer.to", { id: question.id })}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              className={actionButtonClassName({ variant: "primary", size: "sm" })}
              disabled={!value || busy}
              onClick={() => value && onAnswer(value)}
            >
              {t("ui.answer")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12.5px] text-muted">
      {label}
      {children}
    </label>
  );
}
