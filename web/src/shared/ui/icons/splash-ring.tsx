import { useId, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

/** Stroke width of the progress ring, in px. */
export const RING_STROKE = 3;

export type RingSize = {
  /** Outer size of the ring, in px. */
  ring: number;
  /** Size of the app icon inside the ring, in px. */
  mark: number;
};

export type SplashRingProps = {
  size: RingSize;
  /** Filled share of the ring, 0 to 100. */
  pct: number;
  failed?: boolean;
  /** Slow glow behind the ring, only while loading. */
  glow?: boolean;
  /** Progressbar semantics, set only while booting. */
  aria?: HTMLAttributes<HTMLDivElement>;
  children: ReactNode;
};

/** Progress ring around the app icon. The icon is centred and never touches the ring (see ringClearance). */
export function SplashRing({ size, pct, failed = false, glow = false, aria, children }: SplashRingProps) {
  const gradient = `splash-ring-${useId().replace(/:/g, "")}`;
  const centre = size.ring / 2;
  const radius = centre - RING_STROKE / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      className={cn("splash-ring", failed && "splash-ring-failed")}
      style={{ width: size.ring, height: size.ring }}
      {...aria}
    >
      {glow && <span className="splash-ring-glow" aria-hidden="true" />}
      <svg
        className="splash-ring-svg"
        width={size.ring}
        height={size.ring}
        viewBox={`0 0 ${size.ring} ${size.ring}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: "var(--color-violet)" }} />
            <stop offset="1" style={{ stopColor: "var(--color-violet-2)" }} />
          </linearGradient>
        </defs>
        <circle
          className="splash-ring-track"
          cx={centre}
          cy={centre}
          r={radius}
          fill="none"
          strokeWidth={RING_STROKE}
        />
        <circle
          className="splash-ring-fill"
          data-testid="splash-ring-fill"
          data-pct={pct}
          data-failed={failed}
          cx={centre}
          cy={centre}
          r={radius}
          fill="none"
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct / 100)}
          transform={`rotate(-90 ${centre} ${centre})`}
          style={{ stroke: failed ? "var(--color-bad-ink)" : `url(#${gradient})`, opacity: pct > 0 ? 1 : 0 }}
        />
      </svg>
      {children}
    </div>
  );
}
