import type { LegendItem } from "../../../shared/ui/ds/legend-button.tsx";
import type { HomeStrip } from "../../../domain/project.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";

export const HOME_LEGEND: LegendItem[] = [
  {
    color: STATUS_TONE.you.dot,
    ink: STATUS_TONE.you.ink,
    title: "Espera você",
    detail: "Há uma decisão pendente. O projeto precisa de você para seguir.",
  },
  {
    color: STATUS_TONE.bad.dot,
    ink: STATUS_TONE.bad.ink,
    title: "Com erro",
    detail: "Um agente parou com erro ou há pendência do doctor bloqueando o fluxo.",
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
    title: "Em dia",
    detail: "Projeto pronto, com sprint e sem pendência.",
  },
  {
    color: STATUS_TONE.neutral.dot,
    ink: STATUS_TONE.neutral.ink,
    title: "Parado ou sem atividade",
    detail: "Para iniciar, ou sem sprint hoje.",
  },
];

export const STRIP_COLOR: Record<HomeStrip, string> = {
  you: STATUS_TONE.you.dot,
  bad: STATUS_TONE.bad.dot,
  agent: STATUS_TONE.agent.dot,
  ok: STATUS_TONE.ok.dot,
  start: STATUS_TONE.neutral.dot,
  nosprint: STATUS_TONE.neutral.dot,
  gone: STATUS_TONE.bad.dot,
};

export const VIEW_KEY = "orch:projects-view";
export const ORDER_KEY = "orch:home-order";
