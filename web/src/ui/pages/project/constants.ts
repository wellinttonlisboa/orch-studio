import type { LegendItem } from "../../../shared/ui/ds/legend-button.tsx";
import type { I18nKey } from "../../i18n/index.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { t } from "../../i18n/index.ts";

const KANBAN_LEGEND_DEFS: { color: string; ink: string; titleKey: I18nKey; detailKey: I18nKey }[] = [
  {
    color: STATUS_TONE.you.dot,
    ink: STATUS_TONE.you.ink,
    titleKey: "ui.needs.you",
    detailKey: "ui.kanban.legend.you.detail",
  },
  {
    color: STATUS_TONE.bad.dot,
    ink: STATUS_TONE.bad.ink,
    titleKey: "ui.with.errors.2",
    detailKey: "ui.kanban.legend.bad.detail",
  },
  {
    color: STATUS_TONE.agent.dot,
    ink: STATUS_TONE.agent.ink,
    titleKey: "ui.agent.running",
    detailKey: "ui.kanban.legend.agent.detail",
  },
  {
    color: STATUS_TONE.ok.dot,
    ink: STATUS_TONE.ok.ink,
    titleKey: "ui.shipped",
    detailKey: "ui.kanban.legend.shipped.detail",
  },
  {
    color: STATUS_TONE.neutral.dot,
    ink: STATUS_TONE.neutral.ink,
    titleKey: "ui.idle.or.waiting",
    detailKey: "ui.kanban.legend.idle.detail",
  },
];

export function kanbanLegendItems(): LegendItem[] {
  return KANBAN_LEGEND_DEFS.map((d) => ({
    color: d.color,
    ink: d.ink,
    title: t(d.titleKey),
    detail: t(d.detailKey),
  }));
}

export const OWNER_KEY = "orch:kanban-owner";
export const VIEW_KEY = "orch:kanban-view";
export const GROUP_KEY = "orch:kanban-group";
