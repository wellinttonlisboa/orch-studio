import type { LegendItem } from "../../../shared/ui/ds/legend-button.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";

export const KANBAN_LEGEND: LegendItem[] = [
  {
    color: STATUS_TONE.you.dot,
    ink: STATUS_TONE.you.ink,
    title: "Precisa de você",
    detail: "Há uma decisão ou ação pendente. O card precisa de você para seguir.",
  },
  {
    color: STATUS_TONE.bad.dot,
    ink: STATUS_TONE.bad.ink,
    title: "Com erro",
    detail: "Um agente parou com erro e ninguém retomou.",
  },
  {
    color: STATUS_TONE.agent.dot,
    ink: STATUS_TONE.agent.ink,
    title: "Agente rodando",
    detail: "Há agentes trabalhando e nada espera você.",
  },
  {
    color: STATUS_TONE.ok.dot,
    ink: STATUS_TONE.ok.ink,
    title: "Entregue",
    detail: "Card concluído e entregue.",
  },
  {
    color: STATUS_TONE.neutral.dot,
    ink: STATUS_TONE.neutral.ink,
    title: "Parado ou aguardando",
    detail: "Sem atividade agora, na fila ou aguardando.",
  },
];

export const OWNER_KEY = "orch:kanban-owner";
export const VIEW_KEY = "orch:kanban-view";
export const GROUP_KEY = "orch:kanban-group";
