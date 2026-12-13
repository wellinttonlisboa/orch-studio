import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

export function PageHead({
  title,
  sub,
  eyebrow,
  children,
  className,
}: {
  title: string;
  sub?: string;
  eyebrow?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end gap-3", className)}>
      <div className="min-w-0 flex-[1_1_300px]">
        {eyebrow && <div className="text-xs font-medium text-muted">{eyebrow}</div>}
        <h2 className="m-0 text-[28px] font-bold tracking-tight text-text">{title}</h2>
        {sub && <div className="text-[13.5px] text-muted">{sub}</div>}
      </div>
      {children}
    </div>
  );
}
