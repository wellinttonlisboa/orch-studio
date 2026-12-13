import type { ReactNode } from "react";
import { DsIcon, type DsIconName } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";

export function Panel({
  title,
  sub,
  icon,
  children,
  className,
}: {
  title: string;
  sub?: string;
  icon?: DsIconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-line bg-panel", className)}>
      <header className="flex min-h-[52px] items-center gap-2.5 border-b border-line px-4 py-3">
        {icon && (
          <span className="grid size-9 place-items-center rounded-[11px] border border-line-2 bg-raised text-muted">
            <DsIcon name={icon} size={18} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-text">{title}</div>
          {sub && <div className="text-xs text-faint">{sub}</div>}
        </div>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
