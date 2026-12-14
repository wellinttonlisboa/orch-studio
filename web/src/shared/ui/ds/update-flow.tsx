import { cn } from "../../lib/cn.ts";

export function updateBannerClassName(className?: string) {
  return cn(
    "flex flex-wrap items-center gap-4 rounded-[14px] border border-[#1e3a5f] bg-[#0d1522] px-5 py-[18px]",
    className,
  );
}

export function updateBannerMarkClassName(className?: string) {
  return cn("grid size-10 shrink-0 place-items-center rounded-[11px] bg-[#12253d] text-agent-ink", className);
}

export function updateVersionPillClassName(className?: string) {
  return cn("rounded-md bg-[#12253d] px-[7px] py-0.5 font-mono text-xs text-agent-ink", className);
}

export function updateNotesListClassName(className?: string) {
  return cn(
    "m-0 mt-1.5 flex max-h-[180px] min-w-0 list-none flex-col gap-1 overflow-auto p-0 text-[12.5px] text-text-2",
    className,
  );
}

export function updateNotesItemClassName(className?: string) {
  return cn("flex min-w-0 items-start gap-2 leading-snug", className);
}

export function updateBannerGhostButtonClassName(className?: string) {
  return cn("border border-[#2a3b55] bg-transparent text-text-2", className);
}

export function updateStepsListClassName(className?: string) {
  return cn("m-0 flex list-none flex-col gap-0.5 p-0", className);
}

export type UpdateStepStatus = "done" | "failed" | "running" | string;

export function updateStepRowClassName(status: UpdateStepStatus, className?: string) {
  return cn(
    "flex items-center gap-3 rounded-[10px] border border-transparent px-2.5 py-2 text-[13.5px] text-muted",
    (status === "done" || status === "failed") && "text-text",
    status === "running" && "border-[#1e3a5f] bg-[#0d1522] font-medium text-text",
    className,
  );
}

export function updateStepDotClassName(status: UpdateStepStatus, className?: string) {
  return cn(
    "grid size-[22px] shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-[#3a4468] box-border",
    status === "done" && "border-0 bg-[#14532d] text-ok-ink",
    status === "failed" && "border-0 bg-[#3b1515] text-bad-ink",
    status === "running" && "animate-spin border-[2.5px] border-solid border-[#1e3a5f] border-t-agent",
    className,
  );
}

export function updateStepBodyClassName(className?: string) {
  return cn("min-w-0 flex-1", className);
}

export function updateSkillsCalloutClassName(className?: string) {
  return cn(
    "flex items-start gap-2.5 rounded-[10px] border border-violet/20 bg-violet/[0.08] px-3 py-2.5 text-[12.5px] leading-normal text-muted",
    "[&_svg]:mt-0.5 [&_svg]:shrink-0 [&_svg]:text-[#c4b5fd]",
    className,
  );
}

/** A section label above its card (never a fieldset legend, which cuts into the card's border). */
export function updateSectionLabelClassName(className?: string) {
  return cn("px-0.5 text-xs font-semibold tracking-wide text-faint uppercase", className);
}

export function updateProjectsCardClassName(className?: string) {
  return cn("flex flex-col gap-2.5 rounded-xl border border-line bg-panel px-3.5 py-3", className);
}

export function updateProjectRowClassName(className?: string) {
  return cn("flex min-w-0 cursor-pointer flex-nowrap items-center gap-2.5 text-[13.5px]", className);
}

export function updateProjectNameClassName(className?: string) {
  return cn("min-w-0 flex-1", className);
}
