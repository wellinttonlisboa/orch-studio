// The commit gate: what the build left for a task (or a fix round), read before it enters the git history. The developer
// commits it, or asks the agent for an adjustment in a chat next to the diff and commits after.
import { t as tr } from "../i18n/index.ts";
import { useEffect, useMemo, useState } from "react";
import type { CardDetail } from "../../domain/card.ts";
import { byFolder, type ChangedFile } from "../../domain/change.ts";
import { useStudio } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { usePrefs } from "../prefs.ts";
import { ChatPanel } from "./chat.tsx";
import { FileDiff, FileList } from "./diff.tsx";
import { RefChip } from "./blocks.tsx";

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
    <div className="col" style={{ gap: 14 }}>
      <section className="card commit-head">
        <span className="commit-mark">
          <Icon name="commit" size={16} />
        </span>
        <div className="col" style={{ gap: 6, flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            {task ? <RefChip id={task} /> : <span className="chip mono">{pending.scope}</span>}
            <b>{task ? tr("Task pronta, esperando o seu commit") : tr("Correção pronta, esperando o seu commit")}</b>
            <span className="faint mono" style={{ fontSize: 12 }}>
              {tr("{n} arquivo(s)", { n: files.length || pending.files.length })} ·{" "}
              <span className="add-ink">+{added}</span> <span className="del-ink">−{removed}</span>
            </span>
          </div>
          <label className="commit-message">
            <span className="stat-label">{tr("Mensagem do commit")}</span>
            <input className="input mono" value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>
          <span className="faint" style={{ fontSize: 12 }}>
            {tr(
              "Nada entra no histórico do git sem você. Não gostou? Peça um ajuste: o agente muda os arquivos aqui do lado e você commita depois.",
            )}
          </span>
        </div>
        {!adjusting && (
          <button className="btn" onClick={() => setAdjusting(true)}>
            <Icon name="chat" size={13} />
            {tr("Pedir ajuste")}
          </button>
        )}
      </section>

      <div className={`commit-body ${adjusting ? "with-chat" : ""}`}>
        <div className="code-review commit-diff">
          {ordered.length ? (
            <>
              <FileList files={ordered} selected={selected?.path ?? ""} onPick={setPicked} />
              {selected && <FileDiff key={selected.path} pid={pid} file={selected} theme={codeTheme} findings={[]} />}
            </>
          ) : (
            <div className="faint" style={{ padding: 16, fontSize: 13 }}>
              {tr("Carregando o diff…")}
            </div>
          )}
        </div>
        {adjusting && (
          <ChatPanel
            pid={pid}
            root={root}
            session={session}
            compact
            start={{ card: card.id, task, title: tr("Ajuste de {what}", { what: pending.scope }) }}
            placeholder={tr(
              "O que mudar em {what}? Por exemplo: extraia a validação para um método e renomeie as variáveis.",
              { what: pending.scope },
            )}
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
