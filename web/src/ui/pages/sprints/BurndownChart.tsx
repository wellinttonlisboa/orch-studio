import { useLayoutEffect, useRef, useState } from "react";
import type { SprintNumbers } from "../../../domain/sprint.ts";
import { t } from "../../i18n/index.ts";

const shortDay = (iso: string) => Number(iso.slice(8));

export function BurndownChart({ sprint, height = 150 }: { sprint: SprintNumbers; height?: number }) {
  const points = sprint.burndown ?? [];
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => setWidth(Math.max(1, el.clientWidth));
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!points.length) return null;

  const chartW = width || 1;
  const max = Math.max(1, sprint.cards, ...points.map((p) => p.open ?? 0));
  const X = (i: number) => 30 + (i * (chartW - 40)) / Math.max(1, points.length - 1);
  const Y = (v: number) => 12 + ((max - v) * (height - 34)) / max;
  const real = points.filter((p) => p.open !== null);
  const last = real[real.length - 1];
  const openToday = last?.open ?? sprint.cards;

  return (
    <div className="sprints-burndown">
      <div className="sprints-burndown-legend">
        <span>
          <i className="real" aria-hidden /> {t("ui.actual")}
        </span>
        <span>
          <i className="ideal" aria-hidden /> {t("ui.ideal")}
        </span>
      </div>
      <div ref={wrapRef} className="sprints-burndown-canvas">
        {width > 0 ? (
          <svg
            width={chartW}
            height={height}
            viewBox={`0 0 ${chartW} ${height}`}
            role="img"
            aria-label={t("ui.open.cards.per.day.today.of", { n: openToday, total: sprint.cards })}
            className="block max-w-full"
          >
            {[0, Math.round(max / 2), max].map((v) => (
              <g key={v}>
                <line x1={30} x2={chartW - 10} y1={Y(v)} y2={Y(v)} stroke="var(--color-line)" />
                <text
                  x={22}
                  y={Y(v) + 4}
                  textAnchor="end"
                  fontSize={12}
                  fill="var(--color-faint)"
                  className="font-sans"
                >
                  {v}
                </text>
              </g>
            ))}
            {points.map((p, i) => (
              <text
                key={p.day}
                x={X(i)}
                y={height - 4}
                textAnchor="middle"
                fontSize={12}
                fill="var(--color-faint)"
                className="font-sans"
              >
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
        ) : null}
      </div>
    </div>
  );
}
