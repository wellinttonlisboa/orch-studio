import { cn } from "../../lib/cn.ts";

export function scenarioStepsClassName(opts?: { compact?: boolean }, className?: string) {
  return cn(
    "scenario-steps m-0 grid items-baseline",
    opts?.compact
      ? "grid-cols-[58px_minmax(0,1fr)] gap-x-2 gap-y-1"
      : "grid-cols-[70px_minmax(0,1fr)] gap-x-3 gap-y-[7px]",
    className,
  );
}

export function scenarioStepLabelClassName(then?: boolean, className?: string) {
  return cn(
    "text-right text-xs font-semibold uppercase tracking-[0.06em] text-faint",
    then && "text-ok-ink",
    className,
  );
}

export function scenarioStepBodyClassName(then?: boolean, compact?: boolean, className?: string) {
  return cn(
    "m-0 text-muted",
    compact ? "text-[12.5px] leading-snug" : "text-[13.5px] leading-normal",
    then && "text-text",
    className,
  );
}

export function criterionMiniClassName(className?: string) {
  return cn("flex items-start gap-[9px] border-t border-line py-1.5 first-of-type:border-t-0", className);
}

export function criterionIndexClassName(sm?: boolean, className?: string) {
  return cn(
    "grid shrink-0 place-items-center rounded-md bg-[#1c2a22] font-semibold text-ok-ink",
    sm ? "size-[18px] rounded-md text-xs" : "size-[22px] rounded-[7px] text-xs",
    className,
  );
}

export function criterionGistButtonClassName(className?: string) {
  return cn(
    "box-border flex min-w-0 flex-1 cursor-pointer items-start gap-1.5 rounded-md border-0 bg-transparent p-0 text-left text-[12.5px] leading-snug text-muted",
    "hover:text-text-2",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agent",
    className,
  );
}

export function criterionGistTextClassName(open?: boolean, className?: string) {
  return cn(
    "min-w-0 flex-1",
    !open && "line-clamp-2",
    open &&
      "[&_.scenario-steps]:grid-cols-[58px_minmax(0,1fr)] [&_.scenario-steps]:gap-x-2 [&_.scenario-steps]:gap-y-1",
    className,
  );
}

export function criterionGistChevronClassName(open?: boolean, className?: string) {
  return cn("mt-0.5 shrink-0 opacity-60", open ? "-rotate-90" : "rotate-90", className);
}

export function traceRationaleClassName(className?: string) {
  return cn(
    "flex items-baseline gap-2.5 rounded-lg bg-[#111832] px-2.5 py-2 text-[13px] leading-normal text-muted",
    className,
  );
}

export function traceRationaleLabelClassName(className?: string) {
  return cn("shrink-0 text-xs font-semibold uppercase tracking-[0.06em] text-faint", className);
}
