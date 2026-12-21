// The diff of a changed file and the list of files, shared by the review screens.
import { t } from "../i18n/index.ts";
import {
  changeFolderClassName,
  changeListNavClassName,
  diffHeadClassName,
  diffPanelSectionClassName,
} from "../../shared/ui/ds/code-review-surface.tsx";
import {
  codeDiffGutterClassName,
  codeDiffLineClassName,
  codeDiffSignClassName,
  codeDiffViewerClassName,
  diffCollapsedGapClassName,
  diffInlineNoteClassName,
} from "../../shared/ui/ds/code-viewer.tsx";
import { diffAddedClassName, diffRemovedClassName, statusLetterClassName } from "../../shared/ui/ds/diff-chrome.tsx";
import { statusDotClassName } from "../../shared/ui/ds/indicator.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { inlineChipClassName } from "../../shared/ui/ds/inline-chip.tsx";
import { Fragment, useMemo, useState } from "react";
import { byFolder, diffRows, type ChangedFile } from "../../domain/change.ts";
import type { ReviewFinding } from "../../domain/review.ts";
import { highlightLines, languageFor } from "../code.ts";
import { useStudio } from "../context.tsx";
import { RefChip } from "./blocks.tsx";
import type { CodeTheme } from "../prefs.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";

export const STATUS: Record<ChangedFile["status"], { letter: string; cls: "ok" | "you" | "bad"; label: string }> = {
  added: { letter: "A", cls: "ok", label: "ui.added" },
  modified: { letter: "M", cls: "you", label: "ui.modified" },
  deleted: { letter: "D", cls: "bad", label: "ui.deleted" },
};

export function sameFile(path: string, mention: string): boolean {
  const m = mention.replace(/^\/+|`/g, "");
  return path === m || path.endsWith(`/${m}`) || m.endsWith(`/${path}`);
}

export function FileList({
  files,
  selected,
  onPick,
}: {
  files: ChangedFile[];
  selected: string;
  onPick: (p: string) => void;
}) {
  return (
    <nav className={changeListNavClassName()} aria-label={t("ui.changed.files")}>
      {byFolder(files).map((group) => (
        <div key={group.folder} className="flex flex-col gap-2.5" style={{ gap: 0 }}>
          {group.folder && <div className={changeFolderClassName("font-mono text-faint")}>{group.folder}/</div>}
          {group.files.map((f) => {
            const st = STATUS[f.status];
            return (
              <button
                key={f.path}
                className={`tree-row ${f.path === selected ? "on" : ""}`}
                onClick={() => onPick(f.path)}
                title={f.path}
              >
                <span className={statusLetterClassName(st.cls)} title={t(st.label)}>
                  {st.letter}
                </span>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{f.path.split("/").pop()}</span>
                {f.uncommitted && (
                  <span
                    className={statusDotClassName()}
                    style={{ background: "var(--you)" }}
                    title={t("ui.uncommitted.2")}
                  />
                )}
                <span className="ml-auto font-mono text-xs">
                  {f.added > 0 && <span className={diffAddedClassName}>+{f.added}</span>}{" "}
                  {f.removed > 0 && <span className={diffRemovedClassName}>−{f.removed}</span>}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function FileDiff({
  pid,
  file,
  findings,
  theme,
  plan = true,
  showOpenInEditor = true,
}: {
  plan?: boolean;
  showOpenInEditor?: boolean;
  pid: string;
  file: ChangedFile;
  findings: Pick<ReviewFinding, "id" | "severity" | "status" | "text" | "file" | "line">[];
  theme: CodeTheme;
}) {
  const studio = useStudio();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const language = languageFor(file.path);
  const before = useMemo(() => highlightLines(file.before ?? "", language), [file.before, language]);
  const after = useMemo(() => highlightLines(file.after ?? "", language), [file.after, language]);
  const rows = useMemo(() => diffRows(file.ops, 3, open), [file.ops, open]);
  const notes = new Map<number, typeof findings>();
  for (const f of findings) if (f.line) notes.set(f.line, [...(notes.get(f.line) ?? []), f]);
  for (const i of file.issues) {
    if (i.line)
      notes.set(i.line, [
        ...(notes.get(i.line) ?? []),
        { id: i.rule || i.tool, severity: i.severity, status: "open", text: i.message, file: file.path, line: i.line },
      ]);
  }
  const firstChange = rows.find((r) => r.kind === "add")?.new ?? undefined;

  return (
    <section className={diffPanelSectionClassName()} data-theme={theme}>
      <header className={diffHeadClassName()}>
        <span className="font-mono" style={{ fontSize: 12.5, color: "var(--text)" }}>
          {file.path}
        </span>
        <span className={inlineChipClassName({ tone: STATUS[file.status].cls })}>{t(STATUS[file.status].label)}</span>
        {plan && !file.inPlan && (
          <span className={inlineChipClassName()} title={t("ui.the.development.plan.doesn.t.mention")}>
            {t("ui.outside.the.plan")}
          </span>
        )}
        {file.steps.map((s) => (
          <RefChip key={s} id={s} />
        ))}
        {file.criteria.map((c) => (
          <RefChip key={c} id={c} />
        ))}
        {file.tests.map((t) => (
          <span
            key={t.id}
            className={inlineChipClassName({
              tone: t.status === "passed" ? "ok" : t.status === "failed" ? "bad" : undefined,
            })}
          >
            {t.id}
          </span>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            className={actionButtonClassName({ size: "sm" })}
            onClick={() => navigator.clipboard?.writeText(file.path)}
          >
            {t("ui.copy.path")}
          </button>
          {showOpenInEditor && file.status !== "deleted" && (
            <button
              type="button"
              className={actionButtonClassName({ variant: "primary", size: "sm" })}
              onClick={() => studio.openInEditor(pid, file.path, firstChange)}
            >
              <DsIcon name="code" size={16} />
              {t("ui.open.in.editor")}
            </button>
          )}
        </div>
      </header>
      <div className={codeDiffViewerClassName()} role="region" aria-label={t("ui.differences.in", { path: file.path })}>
        {rows.map((r) => {
          if (r.kind === "gap") {
            return (
              <button
                key={r.id}
                className={diffCollapsedGapClassName()}
                onClick={() => setOpen((o) => new Set([...o, r.id]))}
              >
                <DsIcon name="chevdown" size={16} />
                {t("ui.unchanged.line.unchanged.lines", { n: r.count })}
              </button>
            );
          }
          const html = r.kind === "del" ? before[r.old! - 1] : after[r.new! - 1];
          const here = r.kind !== "del" && r.new ? notes.get(r.new) : undefined;
          return (
            <Fragment key={`${r.kind}${r.old}:${r.new}`}>
              <div className={codeDiffLineClassName(r.kind === "add" ? "add" : r.kind === "del" ? "del" : undefined)}>
                <span className={codeDiffGutterClassName()}>{r.old ?? ""}</span>
                <span className={codeDiffGutterClassName()}>{r.new ?? ""}</span>
                <span
                  className={codeDiffSignClassName(r.kind === "add" ? "add" : r.kind === "del" ? "del" : undefined)}
                >
                  {r.kind === "add" ? "+" : r.kind === "del" ? "−" : " "}
                </span>
                <span dangerouslySetInnerHTML={{ __html: html || " " }} />
              </div>
              {here?.map((f) => (
                <div key={f.id + r.new} className={diffInlineNoteClassName(f.status === "open")}>
                  <DsIcon name="alert" size={16} />
                  <b className="font-mono">{f.id}</b>
                  {f.severity && <span className={inlineChipClassName()}>{f.severity}</span>}
                  <span>{f.text}</span>
                </div>
              ))}
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}
