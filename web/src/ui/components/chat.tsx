// A chat with an agent outside the flow of skills: the developer asks, the agent changes the code, the developer reads the
// diff and commits. Used to adjust a task before its commit and for direct changes without a card (SESSION-n).
import { money, t, when } from "../i18n/index.ts";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { turns, type ChatItem, type SessionView } from "../../domain/session.ts";
import type { LiveEvent } from "../../domain/live.ts";
import { useStudio } from "../context.tsx";
import { RefChip, RichText } from "./blocks.tsx";
import { LiveToolBlock } from "../pages/live/live-tool-block.tsx";
import { useWorkBlock } from "./new-menu.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { Banner } from "../../shared/ui/ds/banner.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import {
  chatAskClassName,
  chatBubbleClassName,
  chatClosedClassName,
  chatEmptyClassName,
  chatEndClassName,
  chatHeadClassName,
  chatInputClassName,
  chatMarkClassName,
  chatMetaClassName,
  chatPanelClassName,
  sessionsChatColumnClassName,
  sessionsChatPanelClassName,
  chatRefClassName,
  chatRefsClassName,
  chatScrollClassName,
  chatTitleClassName,
} from "../../shared/ui/ds/chat-panel.tsx";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { cn } from "../../shared/lib/cn.ts";

interface Props {
  pid: string;
  root: string;
  session: string | null; // null: the first message opens it
  start?: { card?: string; task?: string; title?: string };
  placeholder?: string;
  onOpened?: (id: string) => void;
  onTurn?: (view: SessionView) => void; // a turn ended: whoever shows the diff reloads it
  onClose?: () => void;
  compact?: boolean;
  refs?: ChatRef[]; // files (or lines) the developer cited: they go with the message
  onRefsChange?: (refs: ChatRef[]) => void;
  draft?: { text: string; n: number }; // text put in the box from outside (n changes on each request)
  hideHead?: boolean;
  empty?: ReactNode; // what an empty chat shows
  /** Centers the welcome empty state (sessions desktop, no file open). */
  centerEmpty?: boolean;
  /** Docked sessions layout: no floating card, optional 720px reading column. */
  sessionsDock?: boolean | "center";
  composerText?: string;
  onComposerTextChange?: (value: string) => void;
}

/** A file, or a range of its lines, cited in the chat. */
export interface ChatRef {
  path: string;
  from?: number;
  to?: number;
}

export function refLabel(r: ChatRef): string {
  const name = r.path.split("/").pop() ?? r.path;
  return r.from ? `${name} · L${r.from}${r.to && r.to !== r.from ? `–${r.to}` : ""}` : name;
}

/** A session's title: the first line the developer typed, without the cited files that go with it. */
function titleOf(text: string): string {
  const line = text.trim().split("\n")[0]!.replace(/\s+/g, " ");
  return line.length > 70 ? `${line.slice(0, 69)}…` : line;
}

function withRefs(message: string, refs: ChatRef[]): string {
  if (!refs.length) return message;
  const lines = refs.map(
    (r) => `- ${r.path}${r.from ? ` (linhas ${r.from}${r.to && r.to !== r.from ? `–${r.to}` : ""})` : ""}`,
  );
  return `${message}\n\nArquivos citados:\n${lines.join("\n")}`;
}

export function ChatPanel({
  pid,
  root,
  session,
  start,
  placeholder,
  onOpened,
  onTurn,
  onClose,
  compact,
  refs = [],
  onRefsChange,
  draft,
  hideHead,
  empty,
  centerEmpty,
  sessionsDock,
  composerText,
  onComposerTextChange,
}: Props) {
  const studio = useStudio();
  const [view, setView] = useState<SessionView | null>(null);
  const [localText, setLocalText] = useState("");
  const controlled = onComposerTextChange !== undefined;
  const text = controlled ? (composerText ?? "") : localText;
  const setText = controlled ? onComposerTextChange : setLocalText;
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const turnsSeen = useRef(-1);
  useEffect(() => {
    if (!draft) return;
    setText(draft.text);
    requestAnimationFrame(() => {
      const el = input.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  }, [draft?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // poll the session: fast while the agent works, slowly otherwise
  useEffect(() => {
    if (!session) {
      setView(null);
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const next = await studio.api.chatSession(pid, session);
        if (!alive) return;
        setView(next);
        if (turnsSeen.current >= 0 && next.turns !== turnsSeen.current) onTurn?.(next);
        turnsSeen.current = next.turns;
        timer = setTimeout(load, next.running ? 1000 : 6000);
      } catch {
        if (alive) timer = setTimeout(load, 4000);
      }
    };
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [pid, session, studio]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = [
    ...(view?.chat ?? []),
    ...(view?.running ? view.live.map((i) => ({ ...i, role: "agent" as const })) : []),
  ];
  useEffect(() => {
    const el = box.current;
    if (el && items.length) el.scrollTop = el.scrollHeight;
  }, [items.length, view?.running]);

  const blocked = useWorkBlock(session ? null : pid); // a new session waits while the project is blocked
  const send = async () => {
    const message = withRefs(text.trim(), refs);
    if (!text.trim() || busy || view?.running || blocked) return;
    setBusy(true);
    try {
      const next = session
        ? await studio.api.sessionAction(pid, session, "say", { text: message })
        : await studio.api.openSession(pid, { ...start, title: start?.title || titleOf(text), text: message });
      setText("");
      onRefsChange?.([]);
      setView({ ...next, running: true });
      if (!session) onOpened?.(next.id);
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    if (session) setView(await studio.api.sessionAction(pid, session, "stop"));
  };

  const docked = !!sessionsDock;
  const centerColumn = sessionsDock === "center" || (sessionsDock === true && centerEmpty);

  return (
    <section
      className={docked ? sessionsChatPanelClassName() : chatPanelClassName({ compact, headless: hideHead })}
      data-sessions-chat-dock={docked || undefined}
    >
      {!hideHead && !docked && (
        <header className={chatHeadClassName()}>
          <span className={chatMarkClassName()}>
            <DsIcon name="sparkle" size={16} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className={chatTitleClassName()}>{view?.title || start?.title || t("ui.chat.with.the.agent")}</b>
            <span className="flex flex-wrap items-center gap-1.5 text-xs text-faint">
              {view ? (
                <span className="font-mono">{view.id}</span>
              ) : (
                <span>{t("ui.the.session.opens.with.the.first")}</span>
              )}
              {(view?.card || start?.card) && (
                <>
                  · {t("ui.card")} <span className="font-mono">{view?.card || start?.card}</span>
                </>
              )}
              {(view?.task || start?.task) && <RefChip id={(view?.task || start?.task)!} />}
              {view && view.turns > 0 && <>· {money(view.cost)}</>}
            </span>
          </div>
          {onClose && (
            <button
              className={actionButtonClassName({ variant: "ghost", size: "sm" })}
              onClick={onClose}
              aria-label={t("ui.close")}
            >
              <DsIcon name="x" size={16} />
            </button>
          )}
        </header>
      )}

      <div className={sessionsChatColumnClassName(!!centerColumn)}>
        <div
          className={chatScrollClassName(cn(centerEmpty && centerColumn && "flex flex-col items-stretch"))}
          ref={box}
        >
          {!items.length && empty && (
            <div className={centerEmpty ? "flex w-full flex-1 flex-col px-2 py-2 md:px-0" : undefined}>{empty}</div>
          )}
          {!items.length && !empty && (
            <div className={chatEmptyClassName("text-faint")}>
              <DsIcon name="sparkle" size={16} />
              <span>{placeholder ?? t("ui.say.what.you.want.to.change")}</span>
            </div>
          )}
          {turns(items).map((turn, i, all) => (
            <Fragment key={i}>
              {turn.ask && (
                <div className={chatAskClassName()}>
                  <div className={chatBubbleClassName()}>
                    <RichText text={String(turn.ask.text ?? "")} />
                  </div>
                  <span className={chatMetaClassName("text-faint")}>
                    {[turn.ask.by, when(String(turn.ask.ts ?? ""))].filter(Boolean).join(" · ")}
                  </span>
                </div>
              )}
              <AgentTurn items={turn.agent} pid={pid} root={root} live={!!view?.running && i === all.length - 1} />
              {turn.end && (
                <div className={chatEndClassName(turn.end.ok === false)}>
                  <DsIcon name={turn.end.ok === false ? "alert" : "check"} size={16} />
                  {turn.end.ok === false ? t("ui.the.agent.stopped.with.an.error") : t("ui.done.5")}
                  {typeof turn.end.cost === "number" && turn.end.cost > 0 && <span>· {money(turn.end.cost)}</span>}
                </div>
              )}
            </Fragment>
          ))}
          {view?.running && (
            <div className="chat-agent-typing" aria-label={t("ui.the.agent.is.working")}>
              <span />
              <span />
              <span />
            </div>
          )}
        </div>

        {view?.status === "closed" ? (
          <div className={chatClosedClassName("text-faint")}>{t("ui.session.closed")}</div>
        ) : (
          <form
            className={chatInputClassName(docked ? "mt-auto shrink-0" : undefined)}
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            {blocked && (
              <Banner
                tone="you"
                icon="lock"
                actions={
                  <Button
                    type="button"
                    variant="you"
                    icon="sparkle"
                    className="h-9 min-h-9 max-lg:mobile-touch max-lg:min-h-11"
                    onClick={() =>
                      void studio.api
                        .analyzeProject(pid)
                        .then(() => studio.toast("ok", t("ui.project.analysis.started")))
                    }
                  >
                    {t("ui.analyze")}
                  </Button>
                }
              >
                {blocked}
              </Banner>
            )}
            {refs.length > 0 && (
              <div className={chatRefsClassName()}>
                {refs.map((r, i) => (
                  <span key={`${r.path}-${r.from ?? 0}-${i}`} className={chatRefClassName("font-mono")} title={r.path}>
                    @ {refLabel(r)}
                    <button
                      type="button"
                      aria-label={t("ui.remove.from.the.message", { name: refLabel(r) })}
                      onClick={() => onRefsChange?.(refs.filter((_, j) => j !== i))}
                    >
                      <DsIcon name="x" size={16} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <textarea
              ref={input}
              className={inputClassName("min-h-[54px] resize-y text-[13px]")}
              rows={compact ? 2 : 3}
              value={text}
              disabled={view?.running || !!blocked}
              placeholder={
                view?.running
                  ? t("ui.the.agent.is.working.2")
                  : placeholder && hideHead
                    ? placeholder
                    : t("ui.write.your.request.sends")
              }
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              {blocked ? (
                <span className="text-xs text-muted">{t("ui.sessions.compose.hint")}</span>
              ) : (
                <span className="text-xs text-faint">{t("ui.the.agent.never.commits")}</span>
              )}
              {view?.running ? (
                <button
                  type="button"
                  className={actionButtonClassName({ variant: "danger", size: "sm" }, "ml-auto")}
                  onClick={() => void stop()}
                >
                  <DsIcon name="stop" size={16} />
                  {t("ui.stop")}
                </button>
              ) : (
                <button
                  type="submit"
                  className={actionButtonClassName(
                    { variant: "primary", size: docked ? "md" : "sm" },
                    cn("ml-auto", docked && "h-9 min-h-9 max-lg:mobile-touch max-lg:min-h-11"),
                  )}
                  disabled={!text.trim() || busy || !!blocked}
                >
                  <DsIcon name="send" size={16} />
                  {t("ui.send")}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function AgentTurn({ items, pid, root, live }: { items: ChatItem[]; pid: string; root: string; live: boolean }) {
  const blocks: (ChatItem | ChatItem[])[] = [];
  for (const e of items) {
    if (e.event === "init" || e.event === "todo") continue;
    const last = blocks[blocks.length - 1];
    if (e.event === "tool" || e.event === "tool_error") {
      if (Array.isArray(last)) last.push(e);
      else blocks.push([e]);
    } else blocks.push(e);
  }
  const texts = blocks.filter((b) => !Array.isArray(b) && b.event === "text").length;
  return (
    <>
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <LiveToolBlock
            key={i}
            events={b as LiveEvent[]}
            pid={pid}
            root={root}
            open={live && i === blocks.length - 1}
            compact
          />
        ) : b.event === "text" || (b.event === "result" && !texts && String(b.text ?? "").trim()) ? (
          <div key={i} className="chat-agent-msg">
            <span className="chat-agent-avatar">C</span>
            <div className="chat-agent-bubble">
              <RichText text={String(b.text ?? "")} />
            </div>
          </div>
        ) : null,
      )}
    </>
  );
}
