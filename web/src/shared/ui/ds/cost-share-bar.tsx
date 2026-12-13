import { cn } from "../../lib/cn.ts";

/** Barra de custo com segmento de primeira passada e retrabalho (proposta Revisão). */
export function CostShareBar({
  label,
  cost,
  share,
  rework,
  costLabel,
  title,
  className,
}: {
  label: string;
  cost: number;
  share: number;
  rework: number;
  costLabel: string;
  title?: string;
  className?: string;
}) {
  const widthPct = Math.max(share * 100, cost ? 1.5 : 0);
  const reworkPct = cost ? (rework / cost) * 100 : 0;
  return (
    <div
      className={cn("grid h-7 grid-cols-[150px_minmax(0,1fr)_70px] items-center gap-2.5 text-[13px]", className)}
      title={title}
    >
      <span className="truncate text-text">{label}</span>
      <span className="flex h-2.5 overflow-hidden rounded-md bg-rail">
        <span className="flex h-full justify-end rounded-md bg-violet" style={{ width: `${widthPct}%` }}>
          {rework > 0 && (
            <span className="h-full bg-you shadow-[-2px_0_0_var(--raised)]" style={{ width: `${reworkPct}%` }} />
          )}
        </span>
      </span>
      <span className="text-right font-mono text-xs tabular-nums text-text">{costLabel}</span>
    </div>
  );
}
