import type { I18nKey } from "../ui/i18n/index.ts";
import { t } from "../ui/i18n/index.ts";
import type { CardType } from "./card.ts";

export type NewCardSource = "write" | "tracker";
export type NewCardSeverity = "auto" | "S1" | "S2" | "S3" | "S4";

export const SEVERITY_LABELS: Record<NewCardSeverity, I18nKey> = {
  auto: "ui.let.the.model.choose",
  S1: "ui.domain.severity.critical",
  S2: "ui.high.need",
  S3: "ui.medium.need",
  S4: "ui.low.need",
};

export interface TrackerSearchItem {
  id: string;
  key: string;
  title: string;
  type: CardType;
}

export function suggestCardId(existing: string[], trackerKey: string | null, pattern = /(\d{2,})/): string {
  if (trackerKey) {
    const match = trackerKey.match(pattern);
    if (match?.[1]) return match[1];
    const safe = trackerKey.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
    if (safe) return safe;
  }
  const nums = existing.map((c) => Number.parseInt(c, 10)).filter((n) => Number.isFinite(n));
  return String((nums.length ? Math.max(...nums) : 0) + 1);
}

export function sprintEndHint(end: string): string {
  if (!end) return "";
  const [y, m, d] = end.split("-");
  return y && m && d ? t("ui.domain.sprint.endsOn", { day: d, month: m }) : "";
}
