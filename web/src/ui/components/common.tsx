import { t as tr } from "../i18n/index.ts";
import DOMPurify from "dompurify";
import { Marked } from "marked";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { readableBody, type Question } from "../../domain/card.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { highlight } from "../code.ts";
import { usePrefs } from "../prefs.ts";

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

/** Section headings come from Orch Studio templates, so they follow the developer's language. */
function localizeHeadings(text: string): string {
  return text.replace(/^(#{1,4})[ \t]+(.+?)[ \t]*$/gm, (_all, marks: string, title: string) => `${marks} ${tr(title)}`);
}

/** Markdown as sanitized HTML, inline (no paragraph) or as blocks; headings follow the developer's language. */
export function markdownHtml(text: string, inline: boolean): string {
  return DOMPurify.sanitize((inline ? md.parseInline(text) : md.parse(localizeHeadings(readableBody(text)))) as string);
}

/** One line of markdown (code spans, bold, links) without a paragraph around it. */
export function InlineMarkdown({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => DOMPurify.sanitize(md.parseInline(text) as string), [text]);
  return <span className={`md-inline ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Markdown({ text }: { text: string }) {
  const { lang } = usePrefs();
  const html = useMemo(
    () => DOMPurify.sanitize(md.parse(localizeHeadings(readableBody(text))) as string),
    [text, lang],
  );
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Dialog({
  title,
  subtitle,
  icon,
  onClose,
  footer,
  children,
  wide,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={wide ? { maxWidth: 920 } : undefined}
      >
        <div className="dialog-head">
          {icon && <span className="dialog-icon">{icon}</span>}
          <div className="col" style={{ gap: 3, flex: 1, justifyContent: "center", minHeight: 34 }}>
            <h2 style={{ fontSize: 17 }}>{title}</h2>
            {subtitle && (
              <span className="muted" style={{ fontSize: 12.5 }}>
                {subtitle}
              </span>
            )}
          </div>
          <button className="btn ghost sm" onClick={onClose} aria-label={tr("Fechar")}>
            <Icon name="close" />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Toasts() {
  const studio = useStudio();
  const toasts = useStudioState((s) => s.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <Icon name={t.tone === "error" ? "alert" : "check"} className={t.tone === "error" ? "bad" : "ok"} />
          <div className="col" style={{ gap: 4, flex: 1 }}>
            <span>{tr(t.text, t.vars)}</span>
            {t.detail?.slice(0, 6).map((d) => (
              <span key={d} className="mono faint" style={{ fontSize: 11.5 }}>
                {d}
              </span>
            ))}
          </div>
          <button className="btn ghost sm" onClick={() => studio.dismiss(t.id)} aria-label={tr("Fechar aviso")}>
            <Icon name="close" size={12} />
          </button>
        </div>
      ))}
    </div>
  );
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
  icon?: Parameters<typeof Icon>[0]["name"];
  title: string;
  text?: ReactNode;
  action?: ReactNode;
  note?: ReactNode;
  tone?: "bad" | "you";
  large?: boolean;
  fill?: boolean; // alone in a content area (a screen, a viewer, a tab): it takes the area and sits in its middle
}) {
  return (
    <div className={`empty col ${large ? "lg" : ""} ${fill ? "fill" : ""}`} style={{ alignItems: "center", gap: 8 }}>
      <span className={`empty-icon ${tone ?? ""}`}>
        <Icon name={icon} size={large ? 22 : 16} />
      </span>
      <strong className="empty-title">{title}</strong>
      {text && <span className="empty-text">{text}</span>}
      {action && <div className="row empty-actions">{action}</div>}
      {note && <span className="empty-note">{note}</span>}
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
    <div className="col" style={{ gap: 8, paddingTop: 12, borderTop: "1px solid #2a2414" }}>
      <span className="mono" style={{ fontSize: 11.5, color: "#b9a67f" }}>
        {question.id} · {question.document}
      </span>
      <span style={{ fontSize: 14, lineHeight: 1.45 }}>{question.question}</span>
      {answered ? (
        <span className="ok" style={{ fontSize: 13 }}>
          {tr("Respondida: {answer}", { answer: question.answer ?? "" })}
        </span>
      ) : (
        <>
          {question.options.map((option, i) => (
            <button
              key={option}
              className={`option ${picked === option && !typed ? "on" : ""}`}
              onClick={() => {
                setPicked(option);
                setTyped("");
              }}
            >
              <span className="radio" />
              {option}
              {i === 0 && <span style={{ marginLeft: "auto", fontSize: 11, color: "#b9a67f" }}>{tr("sugerida")}</span>}
            </button>
          ))}
          <input
            className="input"
            placeholder={question.options.length ? tr("Ou escreva outra resposta") : tr("Sua resposta")}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label={tr("Resposta de {id}", { id: question.id })}
          />
          <div className="row">
            <button className="btn sm primary" disabled={!value || busy} onClick={() => value && onAnswer(value)}>
              {tr("Responder")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
    </label>
  );
}
