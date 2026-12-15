// The commit gate: what the build left for a task (or a fix round), read before it enters the git history. The developer
// commits it, or asks the agent for an adjustment in a chat next to the diff and commits after.
import { t } from "../i18n/index.ts";
import { useEffect, useMemo, useState } from "react";
import type { CardDetail } from "../../domain/card.ts";
import { byFolder, type ChangedFile } from "../../domain/change.ts";
import { useStudio } from "../context.tsx";
import {
  commitBodyClassName,
  commitHeadSectionClassName,
  commitMarkClassName,
  commitMessageClassName,
} from "../../shared/ui/ds/commit-gate.tsx";
import { codeReviewClassName } from "../../shared/ui/ds/code-review-surface.tsx";
import { diffAddedClassName, diffRemovedClassName } from "../../shared/ui/ds/diff-chrome.tsx";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import { statLabelClassName } from "../../shared/ui/ds/kpi-stat.tsx";
import { usePrefs } from "../prefs.ts";
import { ChatPanel } from "./chat.tsx";
import { FileDiff, FileList } from "./diff.tsx";
import { RefChip } from "./blocks.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { inlineChipClassName } from "../../shared/ui/ds/inline-chip.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";

/** The message the developer is writing, read by the action bar when it commits. */
export const commitDrafts = new Map<string, string>();
export const ADJUST_EVENT = "orch:adjust";

export function CommitPanel({ pid, root, card }: { pid: string; root: string; card: CardDetail }) {
  const studio = useStudio();
  const pending = card.commit!;
  const { codeTheme } = usePrefs();
  const [files, setFiles] = useState<ChangedFile[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [message, setMessage] = useState(commitDrafts.get(card.id) ?? pending.message);
  const [adjusting, setAdjusting] = useState(false);
  const [session, setSession] = useState<string | null>(null);
  const [stamp, setStamp] = useState(0);
  const task = /^TASK-\d+$/.test(pending.scope) ? pending.scope : undefined;

  useEffect(() => {
    commitDrafts.set(card.id, message);
  }, [card.id, message]);
  useEffect(() => {
    setMessage(commitDrafts.get(card.id) ?? pending.message);
  }, [pending.scope]); // eslint-disable-line react-hooks/exhaustive-deps
  // an open adjustment of this task is picked up again instead of starting another
  useEffect(() => {
    studio.api
      .sessions(pid)
      .then((all) => {
        const open = all.find((s) => s.card === card.id && s.task === (task ?? "") && s.status === "open");
        if (open) {
          setSession(open.id);
          setAdjusting(true);
        }
      })
      .catch(() => {});
  }, [pid, card.id, task, studio]);
  useEffect(() => {
    const open = () => setAdjusting(true);
    window.addEventListener(ADJUST_EVENT, open);
    return () => window.removeEventListener(ADJUST_EVENT, open);
  }, []);
  useEffect(() => {
    studio.api
      .review(pid, card.id)
      .then((r) => setFiles(r.files.filter((f) => f.uncommitted || pending.files.includes(f.path))))
      .catch(() => setFiles([]));
  }, [pid, card.id, studio, stamp, pending.files.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const ordered = useMemo(() => byFolder(files).flatMap((g) => g.files), [files]);
  const selected = ordered.find((f) => f.path === picked) ?? ordered[0];
  const added = files.reduce((n, f) => n + f.added, 0),
    removed = files.reduce((n, f) => n + f.removed, 0);

  return (
    <div className="flex flex-col gap-3.5">
      <section className={commitHeadSectionClassName()}>
        <span className={commitMarkClassName()}>
          <DsIcon name="commit" size={16} />
        </span>
        <div className="flex flex-col gap-2.5" style={{ gap: 6, flex: 1, minWidth: 0 }}>
          <div className="flex flex-wrap items-center gap-2">
            {task ? (
              <RefChip id={task} />
            ) : (
              <span className={inlineChipClassName({ mono: true })}>{pending.scope}</span>
            )}
            <b>{task ? t("ui.task.ready.waiting.for.your.commit") : t("ui.fix.ready.waiting.for.your.commit")}</b>
            <span className="text-faint font-mono" style={{ fontSize: 12 }}>
              {t("ui.file.files", { n: files.length || pending.files.length })} ·{" "}
              <span className={diffAddedClassName}>+{added}</span>{" "}
              <span className={diffRemovedClassName}>−{removed}</span>
            </span>
          </div>
          <label className={commitMessageClassName()}>
            <span className={statLabelClassName()}>{t("ui.commit.message")}</span>
            <input
              className={inputClassName("font-mono text-[12.5px]")}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <span className="text-faint" style={{ fontSize: 12 }}>
            {t("ui.nothing.enters.the.git.history.without")}
          </span>
        </div>
        {!adjusting && (
          <button className={actionButtonClassName()} onClick={() => setAdjusting(true)}>
            <DsIcon name="chat" size={16} />
            {t("ui.ask.for.an.adjustment")}
          </button>
        )}
      </section>

      <div className={commitBodyClassName(adjusting)}>
        <div className={codeReviewClassName("commit-diff")}>
          {ordered.length ? (
            <>
              <FileList files={ordered} selected={selected?.path ?? ""} onPick={setPicked} />
              {selected && <FileDiff key={selected.path} pid={pid} file={selected} theme={codeTheme} findings={[]} />}
            </>
          ) : (
            <div className="text-faint" style={{ padding: 16, fontSize: 13 }}>
              {t("ui.loading.the.diff")}
            </div>
          )}
        </div>
        {adjusting && (
          <ChatPanel
            pid={pid}
            root={root}
            session={session}
            compact
            start={{ card: card.id, task, title: t("ui.adjustment.of", { what: pending.scope }) }}
            placeholder={t("ui.what.should.change.in.for.example", { what: pending.scope })}
            onOpened={setSession}
            onTurn={() => {
              setStamp((n) => n + 1);
              void studio.loadCard(pid, card.id);
            }}
            onClose={() => setAdjusting(false)}
          />
        )}
      </div>
    </div>
  );
}
