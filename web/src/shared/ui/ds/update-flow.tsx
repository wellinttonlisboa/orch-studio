import { cn } from "../../lib/cn.ts";
import type { StatusTone } from "./tones.ts";

/** The 36px mark of a state (up to date, new version, error): neutral box, the icon coloured by meaning. */
export function updateStateMarkClassName(tone: StatusTone, className?: string) {
  return cn(
    "grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised",
    tone === "ok" && "text-ok-ink",
    tone === "agent" && "text-agent-ink",
    tone === "bad" && "text-bad-ink",
    tone === "neutral" && "text-text-2",
    className,
  );
}

/** The meta rows (last check, automatic check, origin) under the state, as a label and a value. */
export function updateMetaListClassName(className?: string) {
  return cn("m-0 flex flex-col gap-1 border-t border-line pt-3", className);
}

export function updateMetaRowClassName(className?: string) {
  return cn("grid min-h-9 grid-cols-[132px_minmax(0,1fr)] items-center gap-3", className);
}

export function updateMetaLabelClassName(className?: string) {
  return cn("text-xs font-semibold text-faint", className);
}

export function updateMetaValueClassName(className?: string) {
  return cn("m-0 flex min-w-0 items-center gap-2 text-[12.5px] text-text-2", className);
}

/** What's new: a neutral marker for each change; green is for what is done, not for what is listed. */
export function updateNotesListClassName(className?: string) {
  return cn(
    "m-0 flex max-h-[180px] min-w-0 list-none flex-col gap-1.5 overflow-auto p-0 text-[13px] text-text-2",
    className,
  );
}

export function updateNotesItemClassName(className?: string) {
  return cn(
    "flex min-w-0 items-start gap-2 leading-snug before:mt-px before:h-4 before:w-[3px] before:shrink-0 before:rounded-sm before:bg-line-2 before:content-['']",
    className,
  );
}

export function updateFooterHelperClassName(className?: string) {
  return cn("mr-auto min-w-[160px] flex-1 text-xs leading-normal text-faint max-sm:w-full max-sm:flex-none", className);
}

/** @deprecated Prefer `DialogFooter` / `DialogFooterActions` from `dialog.tsx`. */
export function updateFooterActionsClassName(className?: string) {
  return cn(
    "flex shrink-0 items-center justify-end gap-2 max-md:w-full max-md:flex-col-reverse max-md:[&>*]:h-11 max-md:[&>*]:w-full",
    className,
  );
}

export type UpdateStepStatus = "done" | "failed" | "running" | "pending" | "skipped" | string;

export function updateStepsListClassName(className?: string) {
  return cn("m-0 flex list-none flex-col gap-0.5 p-0", className);
}

/** A step of the progress: blue while it runs, green when done, red when it failed. */
export function updateStepRowClassName(status: UpdateStepStatus, className?: string) {
  return cn(
    "flex min-h-10 items-center gap-3 rounded-[10px] border border-transparent px-3 py-1.5 text-[13.5px] text-faint",
    status === "done" && "text-text-2",
    status === "running" && "border-agent/35 bg-agent/10 font-medium text-text",
    status === "failed" && "border-bad/30 bg-bad/10 text-text",
    className,
  );
}

export function updateStepDotClassName(status: UpdateStepStatus, className?: string) {
  return cn(
    "box-border grid size-[22px] shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-2",
    status === "done" && "border-solid border-ok text-ok-ink",
    status === "running" && "border-solid border-agent text-agent-ink",
    status === "failed" && "border-solid border-bad text-bad-ink",
    className,
  );
}

export function updateStepBodyClassName(className?: string) {
  return cn("min-w-0 flex-1", className);
}

export function updateStepTimeClassName(className?: string) {
  return cn("text-xs tabular-nums text-faint", className);
}

/** A section label above its card (never a fieldset legend, which cuts into the card's border). */
export function updateSectionLabelClassName(className?: string) {
  return cn("px-0.5 text-xs font-semibold tracking-wide text-faint uppercase", className);
}

export function updateCardClassName(className?: string) {
  return cn("flex flex-col gap-1 rounded-[10px] border border-line bg-panel-2 px-3.5 py-3", className);
}

export function updateProjectRowClassName(className?: string) {
  return cn("flex min-w-0 flex-nowrap items-center gap-3", className);
}

export function updateProjectNameClassName(className?: string) {
  return cn("min-w-0 flex-1 truncate", className);
}
