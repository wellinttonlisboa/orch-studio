import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-grid min-w-5 place-items-center rounded-md border border-line-2 px-1.5 font-mono text-[11px] font-medium text-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}
