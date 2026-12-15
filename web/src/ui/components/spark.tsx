import { useId } from "react";

/** A small smooth line of the last days, with a soft fill under it. Decorative: the number beside it says it. */
export function Spark({
  values,
  color,
  width = 96,
  height = 30,
  fill = true,
  fluid = false,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
  fill?: boolean;
  /** Fill the container width instead of the fixed pixel width, so the line never leaves its box. */
  fluid?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  if (values.length < 2) return <svg width={fluid ? "100%" : width} height={height} aria-hidden="true" />;
  const lo = Math.min(...values),
    hi = Math.max(...values),
    range = hi - lo || 1;
  const pts = values.map(
    (v, i) => [2 + (i * (width - 4)) / (values.length - 1), height - 4 - ((v - lo) * (height - 10)) / range] as const,
  );
  const flat = hi === lo;
  const line = pts
    .map(([x, y], i) => {
      const yy = flat ? height - 5 : y;
      if (i === 0) return `M${x.toFixed(1)},${yy.toFixed(1)}`;
      const [px, py] = pts[i - 1]!;
      const pyy = flat ? height - 5 : py;
      const mx = ((px + x) / 2).toFixed(1);
      return ` C${mx},${pyy.toFixed(1)} ${mx},${yy.toFixed(1)} ${x.toFixed(1)},${yy.toFixed(1)}`;
    })
    .join("");
  const last = pts[pts.length - 1]!,
    first = pts[0]!;
  return (
    <svg
      width={fluid ? "100%" : width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={fluid ? "none" : undefined}
      aria-hidden="true"
      className="spark"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0.35} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {fill && !flat && (
        <path d={`${line} L${last[0].toFixed(1)},${height} L${first[0].toFixed(1)},${height} Z`} fill={`url(#${id})`} />
      )}
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}
