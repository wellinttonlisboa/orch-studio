// Board primitives shared by sprints and the project kanban.
import { locale, t } from "../i18n/index.ts";
import type { ReactNode } from "react";
import { STEP_KEYS, STEP_LABEL, stepIndex, type CardSummary, type Tone } from "../../domain/card.ts";
import {
  boardColumnClassName,
  boardColumnHeadClassName,
  stepBarClassName,
  stepBarGroupClassName,
  stepBarSegClassName,
  stepBarSegStyle,
} from "../../shared/ui/ds/board-ui.tsx";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

/** The four parts of the journey; the nine steps (STEP_KEYS) are drawn in these groups. */
export const STEP_GROUPS: { label: string; size: number }[] = [
  { label: "ui.definition", size: 1 },
  { label: "ui.planning", size: 3 },
  { label: "ui.build", size: 4 },
  { label: "ui.delivery", size: 1 },
];

export function relative(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const s = Math.round((then - now) / 1000);
  const fmt = new Intl.RelativeTimeFormat(locale(), { numeric: "auto", style: "short" });
  const abs = Math.abs(s);
  if (abs < 60) return fmt.format(Math.round(s), "second");
  if (abs < 3600) return fmt.format(Math.round(s / 60), "minute");
  if (abs < 86400) return fmt.format(Math.round(s / 3600), "hour");
  return fmt.format(Math.round(s / 86400), "day");
}

export function StepBar({ card, tone, tall }: { card: CardSummary; tone: Tone; tall?: boolean }) {
  const done = card.situation === "done";
  const at = stepIndex(card.phase);
  let i = 0;
  return (
    <div className={stepBarClassName()} aria-label={t("ui.of.steps", { n: at + 1, total: STEP_KEYS.length })}>
      {STEP_GROUPS.map((g) => (
        <span key={g.label} className={stepBarGroupClassName()} style={{ flex: g.size }} title={t(g.label)}>
          {Array.from({ length: g.size }, () => {
            const k = i++;
            const state: "" | "done" | "now" = done || k < at ? "done" : k === at ? "now" : "";
            return (
              <span
                key={k}
                className={stepBarSegClassName(state, tone, tall)}
                style={stepBarSegStyle(state, tone)}
                title={t(STEP_LABEL[STEP_KEYS[k]!])}
              />
            );
          })}
        </span>
      ))}
    </div>
  );
}

/** A column of a board (situations on Home/Sprints): shared head, background and empty line. */
export function BoardColumn({
  icon,
  color,
  title,
  count,
  empty,
  children,
}: {
  icon: DsIconName;
  color: string;
  title: string;
  count: number;
  empty: string;
  children: ReactNode;
}) {
  return (
    <div className={boardColumnClassName()}>
      <div className={boardColumnHeadClassName()}>
        <span style={{ color, display: "grid" }}>
          <DsIcon name={icon} size={16} />
        </span>
        {title}
        <span className="text-faint" style={{ fontWeight: 400 }}>
          {count}
        </span>
      </div>
      {children}
      {!count && <span className="column-empty text-faint">{empty}</span>}
    </div>
  );
}
