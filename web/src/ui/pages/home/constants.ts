import type { LegendItem } from "../../../shared/ui/ds/legend-button.tsx";
import type { HomeStrip } from "../../../domain/project.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";

export const HOME_LEGEND: LegendItem[] = [
  {
    color: STATUS_TONE.you.dot,
    ink: STATUS_TONE.you.ink,
    title: "ui.home.legend.you.title",
    detail: "ui.home.legend.you.detail",
  },
  {
    color: STATUS_TONE.bad.dot,
    ink: STATUS_TONE.bad.ink,
    title: "ui.with.errors",
    detail: "ui.home.legend.bad.detail",
  },
  {
    color: STATUS_TONE.agent.dot,
    ink: STATUS_TONE.agent.ink,
    title: "ui.agent.working.2",
    detail: "ui.home.legend.agent.detail",
  },
  {
    color: STATUS_TONE.ok.dot,
    ink: STATUS_TONE.ok.ink,
    title: "ui.up.to.date",
    detail: "ui.home.legend.ok.detail",
  },
  {
    color: STATUS_TONE.neutral.dot,
    ink: STATUS_TONE.neutral.ink,
    title: "ui.home.legend.neutral.title",
    detail: "ui.home.legend.neutral.detail",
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
