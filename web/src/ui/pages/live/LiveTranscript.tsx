import { modelLabel } from "../../../domain/models.ts";
import { Fragment, useEffect, useRef, useState } from "react";
import { agentTodos, type Activity, type LiveEvent } from "../../../domain/live.ts";
import type { blockNotice } from "../../../domain/card.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { RichText } from "../../components/blocks.tsx";
import { locale, money, t } from "../../i18n/index.ts";
import { LiveToolBlock } from "./live-tool-block.tsx";
import { LIMIT_TEXT } from "./live-shared.ts";

type Limit = ReturnType<typeof blockNotice>;

function repeats(blocks: (LiveEvent | LiveEvent[])[], at: number): boolean {
  const result = String((blocks[at] as LiveEvent).text ?? "").trim();
  for (let i = at - 1; i >= 0; i--) {
    const b = blocks[i]!;
    if (Array.isArray(b)) continue;
    if (b.event !== "text") return false;
    const said = String(b.text ?? "").trim();
    return !!said && (said === result || result.startsWith(said) || said.startsWith(result));
  }
  return false;
}

function todoNote(events: LiveEvent[], at: LiveEvent): string {
  const upTo = events.slice(0, events.indexOf(at) + 1);
  const list = agentTodos(upTo);
  return list.length
    ? ` · ${t("ui.of.done", { done: list.filter((t) => t.status === "completed").length, total: list.length })}`
    : "";
}

function timeLabel(ms: number | null, live: boolean): string {
  if (!ms) return live ? t("ui.now") : "";
  return new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
}

export function LiveTranscript({
  act,
  live,
  pid,
  root,
  limit,
  mobile,
}: {
  act: Activity | undefined;
  live: boolean;
  pid: string;
  root: string;
  limit: Limit;
  mobile?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const count = act?.events.length ?? 0;

  useEffect(() => {
    const el = box.current;
    if (el && follow) el.scrollTop = el.scrollHeight;
  }, [count, follow, act, live]);

  if (!act) return null;

  const blocks: (LiveEvent | LiveEvent[])[] = [];
  for (const e of act.events) {
    const last = blocks[blocks.length - 1];
    if (e.event === "tool" || e.event === "tool_error") {
      if (Array.isArray(last)) last.push(e);
      else blocks.push([e]);
    } else blocks.push(e);
  }

  return (
    <Panel
      title={t("ui.transcript")}
      icon="scroll"
      sub={t("ui.what.the.agent.does.step.by")}
      className="live-transcript [&>div:last-child]:p-0"
    >
      <div className={`relative flex flex-col ${mobile ? "min-h-[240px]" : "min-h-[380px]"}`}>
        <div
          ref={box}
          className={
            mobile
              ? "live-transcript-scroll live-transcript-scroll--mobile max-h-[min(52vh,520px)] min-h-[240px] overflow-auto"
              : "live-transcript-scroll max-h-[calc(100vh-340px)] min-h-[380px] overflow-auto"
          }
          onScroll={(e) => {
            const el = e.currentTarget;
            setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
          }}
        >
          {blocks.map((b, i) => (
            <Fragment key={i}>
              {Array.isArray(b) ? (
                <div className="border-t border-line px-4 py-3 first:border-t-0">
                  <LiveToolBlock events={b} pid={pid} root={root} open={live && i === blocks.length - 1} />
                </div>
              ) : b.event === "text" && limit && LIMIT_TEXT.test(String(b.text ?? "")) ? null : b.event === "text" ? (
                <div className="grid grid-cols-[48px_30px_minmax(0,1fr)] items-start gap-2.5 border-t border-line px-4 py-3 first:border-t-0">
                  <span className="pt-1 font-mono text-xs text-faint">{timeLabel(act.started, false)}</span>
                  <span className="grid size-7 place-items-center rounded-lg border border-line bg-rail text-text-2">
                    <DsIcon name="bot" size={16} />
                  </span>
                  <div className="min-w-0 text-[13.5px]">
                    <RichText text={String(b.text ?? "")} />
                  </div>
                </div>
              ) : b.event === "todo" ? (
                <div className="grid grid-cols-[48px_30px_minmax(0,1fr)] items-center gap-2.5 border-t border-line px-4 py-3 text-[12.5px] text-faint first:border-t-0">
                  <span className="font-mono text-xs">{timeLabel(act.started, false)}</span>
                  <DsIcon name="checks" size={16} className="justify-self-center text-muted" />
                  <span>
                    {t("ui.updated.its.tasks")}
                    {todoNote(act.events, b)}
                  </span>
                </div>
              ) : b.event === "init" ? (
                <div className="grid grid-cols-[48px_30px_minmax(0,1fr)] items-start gap-2.5 border-t border-line px-4 py-3 first:border-t-0">
                  <span className="pt-1 font-mono text-xs text-faint">{timeLabel(act.started, false)}</span>
                  <span className="grid size-7 place-items-center rounded-lg border border-line bg-rail">
                    <DsIcon name="bot" size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-text">{t("ui.claude.session.started")}</div>
                    <div className="text-[12.5px] text-faint">
                      {[act.skill, act.task, b.model ? modelLabel(String(b.model)) : act.model]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                </div>
              ) : b.event === "result" ? (
                <div className="grid grid-cols-[48px_30px_minmax(0,1fr)] items-start gap-2.5 border-t border-line px-4 py-3 first:border-t-0">
                  <span className="pt-1 font-mono text-xs text-faint">{timeLabel(act.started, false)}</span>
                  <span className="grid justify-self-center text-bad-ink">
                    <DsIcon name={b.ok ? "check" : limit ? "clock" : "alert"} size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className={`text-[13.5px] font-semibold ${b.ok ? "text-ok-ink" : "text-bad-ink"}`}>
                      {b.ok
                        ? t("ui.activity.finished")
                        : limit
                          ? t(limit.title.id, limit.title.vars)
                          : t("ui.activity.ended.with.an.error")}
                    </div>
                    <div className="text-[12.5px] text-faint">
                      {[
                        typeof b.cost === "number" ? money(b.cost) : "",
                        b.turns ? t("ui.turns", { n: String(b.turns) }) : "",
                        String(b.text ?? "").trim() && !repeats(blocks, i) ? String(b.text) : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    {!b.ok && limit && (
                      <p className="mt-1 text-[12.5px] text-faint">{t("ui.nothing.was.lost.when.the.limit")}</p>
                    )}
                  </div>
                </div>
              ) : null}
            </Fragment>
          ))}
          {live && (
            <div className="grid grid-cols-[48px_30px_minmax(0,1fr)] items-center gap-2.5 border-t border-line px-4 py-3">
              <span className="font-mono text-xs text-faint">{t("ui.now")}</span>
              <span className="live-pulse-dot justify-self-center" aria-hidden />
              <span className="text-[13px] text-agent-ink">{t("ui.the.agent.is.thinking.2")}</span>
            </div>
          )}
        </div>
        {!follow && (
          <Button
            variant="neutral"
            size={32}
            icon="chevdown"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-lg"
            onClick={() => setFollow(true)}
          >
            {t("ui.jump.to.now")}
          </Button>
        )}
      </div>
    </Panel>
  );
}
