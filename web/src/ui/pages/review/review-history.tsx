import { historyByDay, type CardReview, type HistoryFilter, type TimelineRow } from "../../../domain/review.ts";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { RichText } from "../../components/blocks.tsx";
import { locale, money, t as tr } from "../../i18n/index.ts";
import { useState } from "react";
import { CommitList } from "./review-shared.tsx";

const ARTIFACT_LABEL: Record<string, string> = {
  feature: "Card refinado",
  bug: "Diagnóstico do bug",
  analysis: "Análise técnica",
  test_design: "Plano de testes",
  tasks: "Plano de desenvolvimento",
  prompts: "Prompts",
  review: "Code review",
  test_report: "Relatório de testes",
  signoff: "Parecer de finalização",
  release: "Release",
  postmortem: "Postmortem",
};
const artifactLabel = (a: string) => tr(ARTIFACT_LABEL[a.replace(/-/g, "_")] ?? a);

function describe(r: TimelineRow): { text: string; detail: string; note?: boolean } {
  const a = r.args;
  const s = (k: string) => String(a[k] ?? "");
  const who = s("who");
  switch (r.event) {
    case "activity":
      return {
        text: tr(a.ok ? "{key} terminou" : "{key} falhou", { key: s("key") }),
        detail: Number(a.cost) ? money(Number(a.cost)) : "",
      };
    case "blocked":
      return { text: tr("Bloqueado"), detail: s("message") };
    case "waiting":
      return { text: tr("Esperando o desenvolvedor"), detail: s("gate") ? artifactLabel(s("gate")) : s("message") };
    case "approve":
      return {
        text: tr("{who} aprovou {what}", { who: who || "—", what: artifactLabel(s("artifact")) }),
        detail: s("note"),
        note: true,
      };
    case "reject":
      return {
        text: tr("{who} devolveu {what}", { who: who || "—", what: artifactLabel(s("artifact")) }),
        detail: s("note"),
        note: true,
      };
    case "question_answered":
      return { text: tr("{who} respondeu {id}", { who: who || "—", id: s("question") }), detail: "" };
    case "answers_complete":
      return { text: tr("Dúvidas respondidas"), detail: "" };
    case "finding_accepted":
      return { text: tr("{who} aceitou {id}", { who: who || "—", id: s("finding") }), detail: s("note"), note: true };
    case "fix_requested":
      return {
        text: tr("{who} pediu correção de {ids}", { who: who || "—", ids: s("findings") }),
        detail: s("note"),
        note: true,
      };
    case "verdict":
      return { text: tr("{who} registrou o veredito", { who: who || "—" }), detail: s("verdict") };
    case "create":
      return { text: tr("Card criado"), detail: s("via") };
    default:
      return { text: r.event, detail: "" };
  }
}

const timelineTone = (k: TimelineRow["kind"]): StatusTone => {
  if (k === "fail") return "bad";
  if (k === "wait") return "you";
  if (k === "developer") return "ok";
  return "neutral";
};

export function History({ review }: { review: CardReview }) {
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const days = historyByDay(review.timeline, filter);

  return (
    <div className="flex flex-col gap-4">
      {review.commits.length > 0 && (
        <Panel title={tr("Commits")} icon="commit" className="[&>div:last-child]:p-0">
          <CommitList commits={review.commits} />
        </Panel>
      )}

      <HistoryFilterBar filter={filter} onFilter={setFilter} />

      {!days.length ? (
        <EmptyState icon="clock" title={tr("Nada registrado ainda")} text={tr("Os eventos do card aparecem aqui.")} />
      ) : (
        <Panel title={tr("Linha do tempo")} icon="history" sub={tr("Quem fez o quê, do card criado à entrega")}>
          {days.map(({ day, rows }) => (
            <div key={day} className="mb-4 last:mb-0">
              <div className="mb-2 text-[11px] font-semibold tracking-wide text-faint uppercase">
                {day === "—"
                  ? day
                  : new Date(`${day}T12:00:00`).toLocaleDateString(locale(), {
                      weekday: "short",
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
              </div>
              {rows.map((r, i) => {
                const d = describe(r);
                const tone = timelineTone(r.kind);
                return (
                  <div
                    key={`${r.ts}${i}`}
                    className="grid min-h-[50px] grid-cols-[52px_20px_minmax(0,1fr)] items-start gap-2.5"
                  >
                    <span className="pt-0.5 font-mono text-xs text-faint">{r.ts.slice(11, 16)}</span>
                    <span className="flex flex-col items-center">
                      <span className="mt-1 size-2.5 rounded-full" style={{ background: STATUS_TONE[tone].dot }} />
                      {i < rows.length - 1 && <span className="mt-1 w-px flex-1 bg-line-2" />}
                    </span>
                    <span className="min-w-0 pb-3">
                      <div className="text-[13.5px] font-semibold text-text">{d.text}</div>
                      {d.detail && !d.note && <div className="text-xs text-faint">{d.detail}</div>}
                      {d.note && d.detail && <RichText text={d.detail} />}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
}

function HistoryFilterBar({ filter, onFilter }: { filter: HistoryFilter; onFilter: (f: HistoryFilter) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <SegGroup<HistoryFilter>
        label={tr("O que mostrar")}
        value={filter}
        onChange={onFilter}
        items={(["all", "developer", "agent", "wait"] as HistoryFilter[]).map((f) => ({
          k: f,
          label: tr({ all: "Tudo", developer: "Decisões", agent: "Agentes", wait: "Esperas" }[f]),
          icon: (
            <DsIcon
              name={({ all: "list", developer: "user", agent: "sparkle", wait: "clock" } as const)[f]}
              size={15}
            />
          ),
        }))}
      />
    </div>
  );
}
