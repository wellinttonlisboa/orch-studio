import { useMemo, type ReactNode } from "react";
import { activities, agentTodos, touchedFiles, type Activity, type LiveEvent } from "../../../domain/live.ts";
import type { CardDetail } from "../../../domain/card.ts";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { RichText } from "../../components/blocks.tsx";
import { money, t, when } from "../../i18n/index.ts";
import { href, Link } from "../../router/index.ts";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";

function activityTone(act: Activity, running: boolean, index: number, total: number): StatusTone {
  const live = running && index === total - 1 && !act.result;
  if (live) return "agent";
  if (!act.result) return "neutral";
  return act.result.ok ? "ok" : "bad";
}

function activityChipContent(act: Activity, running: boolean, index: number, total: number): ReactNode {
  const isLive = running && index === total - 1 && !act.result;
  if (isLive) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="live-pulse-dot" aria-hidden />
        {t("ui.running.3")}
      </span>
    );
  }
  if (!act.result) return "…";
  if (act.result.ok) return t("ui.ok");
  return t("ui.failed");
}

export function LiveAgentTasksPanel({
  act,
  liveNow,
  hideWhenEmpty,
}: {
  act: Activity | undefined;
  liveNow: boolean;
  hideWhenEmpty?: boolean;
}) {
  const todos = useMemo(() => agentTodos(act?.events ?? []), [act]);
  if (todos.length === 0) {
    if (hideWhenEmpty) return null;
    return (
      <p className="m-0 rounded-2xl border border-line bg-panel p-4 text-[13px] text-muted" role="status">
        {t("ui.no.agent.tasks.in.this.run")}
      </p>
    );
  }
  return (
    <Panel
      title={t("ui.agent.s.tasks")}
      icon="checks"
      sub={t("ui.of.done", {
        done: todos.filter((x) => x.status === "completed").length,
        total: todos.length,
      })}
      className="[&>div:last-child]:px-2.5 [&>div:last-child]:py-2.5"
    >
      <div className="flex flex-col">
        {todos.map((todo, i) => (
          <TodoRow key={i} todo={todo} pulse={liveNow && todo.status === "in_progress"} />
        ))}
      </div>
    </Panel>
  );
}

export function LiveTouchedFilesPanel({ pid, root, act }: { pid: string; root: string; act: Activity | undefined }) {
  const files = useMemo(() => touchedFiles(act?.events ?? [], root), [act, root]);
  return (
    <Panel title={t("ui.files.touched")} icon="file" className="[&>div:last-child]:px-2.5 [&>div:last-child]:py-2.5">
      {files.length ? (
        <div className="flex flex-col">
          {files.map((f) => (
            <div key={f.path} className="grid h-7 grid-cols-[minmax(0,1fr)_56px] items-center gap-2 text-[12.5px]">
              <Link
                to={href.files(pid, f.path)}
                className="truncate font-mono text-text-2 hover:underline"
                title={f.path}
              >
                {f.path}
              </Link>
              <span className={`text-right ${f.kind === "edit" ? "text-text-2" : "text-faint"}`}>
                {f.kind === "edit" ? t("ui.edited") : t("ui.read")}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[12.5px] text-faint">{t("ui.no.files.yet")}</p>
      )}
    </Panel>
  );
}

export function LiveActivitiesPanel({
  pid: _pid,
  card,
  items,
  actIndex,
  onPickActivity,
  liveNow,
}: {
  pid: string;
  card: CardDetail;
  items: LiveEvent[];
  actIndex: number;
  onPickActivity: (i: number) => void;
  liveNow: boolean;
}) {
  const acts = useMemo(() => activities(items), [items]);
  const running = card.running || card.situation === "agent" || liveNow;

  return (
    <Panel title={t("ui.activities")} icon="history" className="[&>div:last-child]:px-2.5 [&>div:last-child]:py-2.5">
      <div className="flex flex-col gap-0.5">
        {acts.map((a, i) => {
          const tone = activityTone(a, running, i, acts.length);
          const started = a.started ? when(new Date(a.started).toISOString()) : "";
          return (
            <button
              key={i}
              type="button"
              className={`live-activity-row mobile-touch min-h-11 ${i === actIndex ? "live-activity-row--on" : ""}`}
              onClick={() => onPickActivity(i)}
            >
              <span className="truncate font-mono text-[12.5px]">{a.skill || t("ui.activity")}</span>
              <StatusChip tone={tone} className="shrink-0">
                {activityChipContent(a, running, i, acts.length)}
              </StatusChip>
              <span className="ml-auto shrink-0 font-mono text-xs text-faint tabular-nums">
                {a.result?.cost != null ? money(a.result.cost) : started}
              </span>
            </button>
          );
        })}
        {card.workflow.activities.length > 0 && (
          <>
            <p className="mt-2 px-1 text-xs font-semibold uppercase tracking-wide text-faint">{t("ui.earlier")}</p>
            {[...card.workflow.activities]
              .reverse()
              .slice(0, 6)
              .map((a, i) => (
                <div key={i} className="flex h-8 items-center gap-2 px-1 text-[12px]">
                  <DsIcon
                    name={a.ok === false ? "alert" : "check"}
                    size={12}
                    className={a.ok === false ? "text-bad-ink" : "text-ok-ink"}
                  />
                  <span className="truncate font-mono">{a.key}</span>
                  {a.cost != null && <span className="ml-auto text-faint tabular-nums">{money(a.cost)}</span>}
                </div>
              ))}
          </>
        )}
      </div>
    </Panel>
  );
}

export function LiveSidebar({
  pid,
  root,
  card,
  items,
  actIndex,
  onPickActivity,
  liveNow,
}: {
  pid: string;
  root: string;
  card: CardDetail;
  items: LiveEvent[];
  actIndex: number;
  onPickActivity: (i: number) => void;
  liveNow: boolean;
}) {
  const acts = useMemo(() => activities(items), [items]);
  const act = acts[actIndex];

  return (
    <aside className="live-sidebar">
      {agentTodos(act?.events ?? []).length > 0 && <LiveAgentTasksPanel act={act} liveNow={liveNow} hideWhenEmpty />}
      <LiveTouchedFilesPanel pid={pid} root={root} act={act} />
      <LiveActivitiesPanel
        pid={pid}
        card={card}
        items={items}
        actIndex={actIndex}
        onPickActivity={onPickActivity}
        liveNow={liveNow}
      />
    </aside>
  );
}

function TodoRow({
  todo,
  pulse,
}: {
  todo: { text: string; status: "pending" | "in_progress" | "completed" };
  pulse: boolean;
}) {
  const done = todo.status === "completed";
  const doing = todo.status === "in_progress";
  return (
    <div className="flex h-[30px] items-center gap-2.5 text-[13px]">
      <span className="grid w-4 shrink-0 place-items-center">
        {done ? (
          <DsIcon name="check" size={15} className="text-ok-ink" />
        ) : doing ? (
          <span className={pulse ? "live-pulse-dot" : "size-2.5 rounded-full bg-agent-ink/50"} aria-hidden />
        ) : (
          <span className="size-3 rounded-full border-[1.5px] border-faint" />
        )}
      </span>
      <span className={`min-w-0 truncate ${done ? "text-muted" : "text-text"}`}>
        <RichText inline text={todo.text} />
      </span>
    </div>
  );
}
