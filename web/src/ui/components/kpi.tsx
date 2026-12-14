// The numbers of the studio in one shape. Kpi: the big indicator of a screen (Home, Sprints, the quality step);
// Stat: the small tile inside a panel (card details, review). Same names, colors and click behavior everywhere.
import type { ReactNode } from "react";
import { cn } from "../../shared/lib/cn.ts";
import { Link } from "../router/index.ts";
import { statusDotClassName } from "../../shared/ui/ds/indicator.tsx";
import {
  kpiTileClassName,
  kpiTileInteractiveClassName,
  kpiTileLabelClassName,
  kpiTileSubClassName,
  kpiTileValueClassName,
} from "../../shared/ui/ds/kpi-tile.tsx";
import {
  statLabelClassName,
  statLinkClassName,
  statRingClassName,
  statSubClassName,
  statTileClassName,
  statValueClassName,
  type StatTileTone,
} from "../../shared/ui/ds/kpi-stat.tsx";

export type KpiTone = "you" | "agent" | "ok" | "bad" | "staging" | "muted";

const DOT: Record<KpiTone, string> = {
  you: "var(--you)",
  agent: "var(--agent)",
  ok: "var(--ok)",
  bad: "#f87171",
  staging: "#c4b5fd",
  muted: "#52525b",
};

export function Kpi({
  label,
  value,
  sub,
  tone,
  dot,
  extra,
  to,
  onClick,
  hint,
  compact,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: KpiTone;
  dot?: KpiTone;
  extra?: ReactNode;
  to?: string;
  onClick?: () => void;
  hint?: string;
  compact?: boolean; // compact: a phrase as the value
}) {
  const body = (
    <>
      <span className={kpiTileLabelClassName()}>
        {dot && <span className={statusDotClassName()} style={{ background: DOT[dot] }} />}
        {label}
      </span>
      <span className={kpiTileValueClassName(tone, compact)}>{value}</span>
      {sub !== undefined && sub !== "" && <span className={kpiTileSubClassName()}>{sub}</span>}
      {extra}
    </>
  );
  if (to)
    return (
      <Link to={to} className={kpiTileInteractiveClassName()} data-hint={hint}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={kpiTileInteractiveClassName()} onClick={onClick} data-hint={hint}>
        {body}
      </button>
    );
  return (
    <div className={kpiTileClassName()} data-hint={hint}>
      {body}
    </div>
  );
}

/** A small tile: label, value, a line under it and, for progress, a ring. Clickable only when there is something
 * to open (`to` or `onClick`); without it, it never looks like a button. */
export function Stat({
  label,
  value,
  sub,
  tone,
  ring,
  hint,
  to,
  onClick,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: KpiTone;
  ring?: { done: number; total: number };
  hint?: string;
  to?: string;
  onClick?: () => void;
}) {
  const r = 15,
    c = 2 * Math.PI * r;
  const complete = !!ring && ring.total > 0 && ring.done >= ring.total;
  const body = (
    <>
      {ring && ring.total > 0 && (
        <svg className={statRingClassName(complete)} width="36" height="36" viewBox="0 0 38 38" aria-hidden="true">
          <circle cx="19" cy="19" r={r} fill="none" stroke="#2a2a30" strokeWidth="4" />
          <circle
            cx="19"
            cy="19"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={c.toFixed(1)}
            strokeDashoffset={(c * (1 - ring.done / ring.total)).toFixed(1)}
            transform="rotate(-90 19 19)"
          />
        </svg>
      )}
      <span className={statLabelClassName()}>{label}</span>
      <span className={statValueClassName(complete, tone as StatTileTone | undefined)}>{value}</span>
      {sub !== undefined && sub !== "" && <span className={statSubClassName()}>{sub}</span>}
    </>
  );
  const cls = cn(statTileClassName(), (to || onClick) && statLinkClassName());
  if (to)
    return (
      <Link to={to} className={cls} data-hint={hint} onClick={onClick}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={cls} data-hint={hint} onClick={onClick}>
        {body}
      </button>
    );
  return (
    <div className={cls} data-hint={hint}>
      {body}
    </div>
  );
}
