import type { LegendItem } from "../../../shared/ui/ds/legend-button.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";

export const KANBAN_LEGEND: LegendItem[] = [
  {
    color: STATUS_TONE.you.dot,
    ink: STATUS_TONE.you.ink,
    title: "ui.needs.you",
    detail: "ui.kanban.legend.you.detail",
  },
  {
    color: STATUS_TONE.bad.dot,
    ink: STATUS_TONE.bad.ink,
    title: "ui.with.errors",
    detail: "ui.kanban.legend.bad.detail",
  },
  {
    color: STATUS_TONE.agent.dot,
    ink: STATUS_TONE.agent.ink,
    title: "ui.agent.running",
    detail: "ui.kanban.legend.agent.detail",
  },
  {
    color: STATUS_TONE.ok.dot,
    ink: STATUS_TONE.ok.ink,
    title: "ui.shipped",
    detail: "ui.kanban.legend.shipped.detail",
  },
  {
    color: STATUS_TONE.neutral.dot,
    ink: STATUS_TONE.neutral.ink,
    title: "ui.idle.or.waiting",
    detail: "ui.kanban.legend.idle.detail",
  },
];

export const OWNER_KEY = "orch:kanban-owner";
export const VIEW_KEY = "orch:kanban-view";
export const GROUP_KEY = "orch:kanban-group";
