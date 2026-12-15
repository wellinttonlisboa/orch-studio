import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

/**
 * The header of every page: title and description on the left, page actions on the right.
 * `children` are the page actions (things that apply to the whole page, such as creating): they are right-aligned on
 * the title row, secondary (neutral outline) first and the one primary (violet) last, 8px apart. A page without page
 * actions passes no children. Filters, search and view menus do not belong here: they go in a `ListToolbar`.
 */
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
      {children ? (
        <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">{children}</div>
      ) : null}
    </div>
  );
}
