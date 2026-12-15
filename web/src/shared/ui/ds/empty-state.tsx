import type { ReactNode } from "react";
import { DsIcon, type DsIconName } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";

/**
 * The empty state of a list or a section: a compact strip with a solid border and a 10px radius, a 40px icon tile,
 * the title and one line of text, and the action (if any) at the right end. It never grows into a big dashed box.
 */
export function EmptyState({
  icon,
  title,
  text,
  children,
  className,
  fill = false,
  compact = false,
}: {
  icon: DsIconName;
  title: string;
  text: string;
  children?: ReactNode;
  className?: string;
  /** Alone in a pane or page area (terminal, live, a viewer): the area is filled and the message sits in its middle. */
  fill?: boolean;
  /** A slim row for a list inside a settings or form column: solid border, radius 10, actions on the right. */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div
        className={cn(
          "flex flex-wrap items-center gap-3 rounded-[10px] border border-line bg-panel px-5 py-4",
          className,
        )}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
          <DsIcon name={icon} size={20} />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <div className="text-[15px] font-semibold text-text">{title}</div>
          <div className="text-[13px] leading-snug text-muted">{text}</div>
        </div>
        {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
      </div>
    );
  }
  const state = (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-[10px] border border-line bg-panel px-5 py-4",
        className,
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
        <DsIcon name={icon} size={20} />
      </span>
      <div className="min-w-0 flex-[1_1_240px]">
        <div className="text-[15px] font-semibold text-text">{title}</div>
        <div className="text-[13px] leading-[19px] text-muted">{text}</div>
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
  if (!fill) return state;
  return (
    <div data-empty-pane="" className="flex min-h-0 w-full flex-1 items-center justify-center [&>*]:w-full">
      {state}
    </div>
  );
}
