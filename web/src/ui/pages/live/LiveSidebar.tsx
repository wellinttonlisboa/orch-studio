import { useMemo } from "react";
import { activities, agentTodos, touchedFiles, type Activity, type LiveEvent } from "../../../domain/live.ts";
import type { CardDetail } from "../../../domain/card.ts";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { RichText } from "../../components/blocks.tsx";
import { money, t as tr, when } from "../../i18n/index.ts";
import { href, Link } from "../../router/index.ts";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";

function activityTone(act: Activity, running: boolean, index: number, total: number): StatusTone {
  const live = running && index === total - 1 && !act.result;
  if (live) return "agent";
  if (!act.result) return "neutral";
  return act.result.ok ? "ok" : "bad";
}

function activityLabel(act: Activity, running: boolean, index: number, total: number): string {
  const live = running && index === total - 1 && !act.result;
  if (live) return "rodando";
  if (!act.result) return "…";
  return act.result.ok ? "ok" : "falhou";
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
  const todos = useMemo(() => agentTodos(act?.events ?? []), [act]);
  const files = useMemo(() => touchedFiles(act?.events ?? [], root), [act, root]);
  const running = card.running || card.situation === "agent";

  return (
    <aside className="live-sidebar">
      {todos.length > 0 && (
        <Panel
          title={tr("Tarefas do agente")}
          icon="checks"
          sub={tr("{done} de {total} feitas", {
            done: todos.filter((t) => t.status === "completed").length,
            total: todos.length,
          })}
          className="[&>div:last-child]:px-2.5 [&>div:last-child]:py-2.5"
        >
          <div className="flex flex-col">
            {todos.map((t, i) => (
              <TodoRow key={i} todo={t} pulse={liveNow && t.status === "in_progress"} />
            ))}
          </div>
        </Panel>
      )}
      <Panel title={tr("Arquivos tocados")} icon="file" className="[&>div:last-child]:px-2.5 [&>div:last-child]:py-2.5">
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
                  {f.kind === "edit" ? tr("editou") : tr("leu")}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12.5px] text-faint">{tr("Nenhum arquivo ainda")}</p>
        )}
      </Panel>
      <Panel title={tr("Atividades")} icon="history" className="[&>div:last-child]:px-2.5 [&>div:last-child]:py-2.5">
        <div className="flex flex-col gap-0.5">
          {acts.map((a, i) => {
            const tone = activityTone(a, running, i, acts.length);
            const label = activityLabel(a, running, i, acts.length);
            const started = a.started ? when(new Date(a.started).toISOString()) : "";
            return (
              <button
                key={i}
                type="button"
                className={`live-activity-row ${i === actIndex ? "live-activity-row--on" : ""}`}
                onClick={() => onPickActivity(i)}
              >
                <span className="truncate font-mono text-[12.5px]">{a.skill || tr("atividade")}</span>
                <StatusChip tone={tone} className="shrink-0">
                  {label === "rodando" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="live-pulse-dot" aria-hidden />
                      {tr("rodando")}
                    </span>
                  ) : (
                    label
                  )}
                </StatusChip>
                <span className="ml-auto shrink-0 font-mono text-xs text-faint tabular-nums">
                  {a.result?.cost != null ? money(a.result.cost) : started}
                </span>
              </button>
            );
          })}
          {card.workflow.activities.length > 0 && (
            <>
              <p className="mt-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-faint">
                {tr("Antes desta tela")}
              </p>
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
