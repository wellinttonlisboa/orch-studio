import type { SprintNumbers } from "../../../domain/sprint.ts";
import { t as tr } from "../../i18n/index.ts";

const shortDay = (iso: string) => Number(iso.slice(8));

export function BurndownChart({
  sprint,
  height = 150,
  width = 420,
}: {
  sprint: SprintNumbers;
  height?: number;
  width?: number;
}) {
  const points = sprint.burndown ?? [];
  if (!points.length) return null;
  const max = Math.max(1, sprint.cards, ...points.map((p) => p.open ?? 0));
  const X = (i: number) => 30 + (i * (width - 40)) / Math.max(1, points.length - 1);
  const Y = (v: number) => 12 + ((max - v) * (height - 34)) / max;
  const real = points.filter((p) => p.open !== null);
  const last = real[real.length - 1];
  const openToday = last?.open ?? sprint.cards;

  return (
    <div className="sprints-burndown">
      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={tr("Cards abertos por dia: hoje {n} de {total}", { n: openToday, total: sprint.cards })}
      >
        {[0, Math.round(max / 2), max].map((v) => (
          <g key={v}>
            <line x1={30} x2={width - 10} y1={Y(v)} y2={Y(v)} stroke="var(--color-line)" />
            <text x={22} y={Y(v) + 4} textAnchor="end" fontSize={10} fill="var(--color-faint)">
              {v}
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <text key={p.day} x={X(i)} y={height - 4} textAnchor="middle" fontSize={10} fill="var(--color-faint)">
            {shortDay(p.day)}
          </text>
        ))}
        <polyline
          points={points.map((p, i) => `${X(i)},${Y(p.ideal)}`).join(" ")}
          fill="none"
          stroke="var(--color-faint)"
          strokeWidth={1.5}
          strokeDasharray="5 5"
        />
        <polyline
          points={real.map((p, i) => `${X(i)},${Y(p.open ?? 0)}`).join(" ")}
          fill="none"
          stroke="var(--color-violet)"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {real.length > 0 && (
          <circle
            cx={X(real.length - 1)}
            cy={Y(real[real.length - 1]!.open ?? 0)}
            r={5}
            fill="var(--color-violet)"
            stroke="var(--color-bg)"
            strokeWidth={2}
          />
        )}
      </svg>
      <div className="sprints-burndown-legend">
        <span>
          <i className="real" /> {tr("real")}
        </span>
        <span>
          <i className="ideal" /> {tr("ideal")}
        </span>
      </div>
    </div>
  );
}
