import { criterionTraceRows, type CardReview, type TraceTone } from "../../../domain/review.ts";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { STATUS_TONE, type StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { href, navigate } from "../../router/index.ts";
import { t as tr } from "../../i18n/index.ts";

function toneOf(t: TraceTone): StatusTone {
  if (t === "ok") return "ok";
  if (t === "bad") return "bad";
  if (t === "you") return "you";
  return "neutral";
}

function TraceNode({
  id,
  title,
  tone,
}: {
  id: string;
  title: string;
  tone: TraceTone;
}) {
  const t = STATUS_TONE[toneOf(tone)];
  return (
    <div
      className="flex min-w-0 flex-col gap-0.5 rounded-[10px] border border-line bg-panel px-3 py-2"
      style={{ boxShadow: `inset 3px 0 0 ${t.dot}` }}
    >
      <span className="font-mono text-[11.5px] text-faint">{id}</span>
      <span className="truncate text-[13px] font-semibold text-text">{title}</span>
    </div>
  );
}

export function TraceSection({
  pid,
  cardId,
  review,
}: {
  pid: string;
  cardId: string;
  review: CardReview;
}) {
  const rows = criterionTraceRows(review);
  if (!rows.length) {
    return (
      <Panel title={tr("Grafo de rastreio")} icon="route" sub={tr("Critério → task → teste")}>
        <p className="m-0 text-[13px] text-muted">{tr("Ainda não há critérios ou tasks no plano.")}</p>
      </Panel>
    );
  }

  const openTask = (taskId: string) => {
    if (taskId === "—") return;
    navigate(href.review(pid, cardId, { s: "guided", layer: taskId }), true);
  };

  return (
    <Panel
      title={tr("Grafo de rastreio")}
      icon="route"
      sub={tr("Critério → task → teste. Passe o mouse para ver a corrente; clique para abrir.")}
      className="[&>div:last-child]:p-0"
    >
      <DataTable className="border-0">
        <DataTableHead
          className="grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)_24px_minmax(0,1fr)] normal-case"
          columns={[tr("Critério"), "", tr("Task"), "", tr("Teste")]}
        />
        {rows.map((r, i) => (
          <DataTableRow
            key={`${r.criterionId}-${r.taskId}-${i}`}
            className="grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)_24px_minmax(0,1fr)]"
            onClick={() => openTask(r.taskId)}
          >
            <TraceNode id={r.criterionId} title={r.criterionTitle} tone={r.criterionTone} />
            <span className="grid place-items-center text-faint" aria-hidden>
              <DsIcon name="arrow" size={16} />
            </span>
            <TraceNode id={r.taskId} title={r.taskTitle} tone={r.taskTone} />
            <span className="grid place-items-center text-faint" aria-hidden>
              <DsIcon name="arrow" size={16} />
            </span>
            <div className="min-w-0">
              <TraceNode id={r.testLabel} title={r.testDetail} tone={r.testTone} />
            </div>
          </DataTableRow>
        ))}
      </DataTable>
    </Panel>
  );
}