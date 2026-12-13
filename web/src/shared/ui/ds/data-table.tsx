import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

export function DataTable({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("overflow-hidden rounded-2xl border border-line bg-panel", className)}>{children}</div>;
}

export function DataTableHead({ columns, className }: { columns: ReactNode[]; className?: string }) {
  return (
    <div
      className={cn(
        "grid h-10 items-center gap-3 border-b border-line px-4 text-[11.5px] font-semibold tracking-wide text-faint uppercase",
        className,
      )}
    >
      {columns.map((c, i) => (
        <span key={i}>{c}</span>
      ))}
    </div>
  );
}

export function DataTableRow({
  className,
  children,
  onClick,
}: {
  className?: string;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "grid min-h-[52px] items-center gap-3 border-t border-line px-4 text-text first:border-t-0 hover:bg-white/[0.03]",
        onClick && "cursor-pointer",
        className,
      )}
    >
      {children}
    </div>
  );
}
