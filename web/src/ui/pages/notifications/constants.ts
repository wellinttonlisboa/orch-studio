import type { LegendItem } from "../../../shared/ui/ds/legend-button.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";

/** Amber / red / blue / green meanings for notification stripes and tabs. */
export const NOTIFICATION_LEGEND: LegendItem[] = [
  {
    color: STATUS_TONE.you.dot,
    ink: STATUS_TONE.you.ink,
    title: "ui.notifications.legend.you.title",
    detail: "ui.notifications.legend.you.detail",
  },
  {
    color: STATUS_TONE.bad.dot,
    ink: STATUS_TONE.bad.ink,
    title: "ui.notifications.legend.bad.title",
    detail: "ui.notifications.legend.bad.detail",
  },
  {
    color: STATUS_TONE.agent.dot,
    ink: STATUS_TONE.agent.ink,
    title: "ui.notifications.legend.agent.title",
    detail: "ui.notifications.legend.agent.detail",
  },
  {
    color: STATUS_TONE.ok.dot,
    ink: STATUS_TONE.ok.ink,
    title: "ui.notifications.legend.ok.title",
    detail: "ui.notifications.legend.ok.detail",
  },
];
