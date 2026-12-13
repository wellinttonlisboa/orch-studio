import type { LegendItem } from "../../../shared/ui/ds/legend-button.tsx";
import type { HomeStrip } from "../../../domain/project.ts";
import type { I18nKey } from "../../i18n/index.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { t } from "../../i18n/index.ts";

const HOME_LEGEND_DEFS: { color: string; ink: string; titleKey: I18nKey; detailKey: I18nKey }[] = [
  {
    color: STATUS_TONE.you.dot,
    ink: STATUS_TONE.you.ink,
    titleKey: "ui.waiting.on.you.2",
    detailKey: "ui.home.legend.you.detail",
  },
  {
    color: STATUS_TONE.bad.dot,
    ink: STATUS_TONE.bad.ink,
    titleKey: "ui.with.errors.2",
    detailKey: "ui.home.legend.bad.detail",
  },
  {
    color: STATUS_TONE.agent.dot,
    ink: STATUS_TONE.agent.ink,
    titleKey: "ui.agent.running",
    detailKey: "ui.home.legend.agent.detail",
  },
  {
    color: STATUS_TONE.ok.dot,
    ink: STATUS_TONE.ok.ink,
    titleKey: "ui.up.to.date",
    detailKey: "ui.home.legend.ok.detail",
  },
  {
    color: STATUS_TONE.neutral.dot,
    ink: STATUS_TONE.neutral.ink,
    titleKey: "ui.idle.or.waiting",
    detailKey: "ui.home.legend.neutral.detail",
  },
];

export function homeLegendItems(): LegendItem[] {
  return HOME_LEGEND_DEFS.map((d) => ({
    color: d.color,
    ink: d.ink,
    title: t(d.titleKey),
    detail: t(d.detailKey),
  }));
}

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
