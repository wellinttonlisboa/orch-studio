import type { ReactNode } from "react";
import { DsIcon, type DsIconName } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";

export function EmptyState({
  icon,
  title,
  text,
  children,
  className,
  fill = false,
}: {
  icon: DsIconName;
  title: string;
  text: string;
  children?: ReactNode;
  className?: string;
  /** Alone in a pane or page area (terminal, live, a viewer): the area is filled and the message sits in its middle. */
  fill?: boolean;
}) {
  const state = (
    <div
      className={cn(
        "flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-line-2 bg-panel px-6 py-10 text-center",
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-[14px] border border-line-2 bg-raised text-muted">
        <DsIcon name={icon} size={24} />
      </span>
      <div className="text-base font-semibold text-text">{title}</div>
      <div className="max-w-[460px] text-[13.5px] text-muted">{text}</div>
      {children && <div className="mt-1.5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
  if (!fill) return state;
  return (
    <div data-empty-pane="" className="flex min-h-0 w-full flex-1 items-center justify-center [&>*]:w-full">
      {state}
    </div>
  );
}
