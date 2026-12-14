import { cn } from "../../lib/cn.ts";
import { selectedClassName, selectedWithChildrenClassName } from "./selected.ts";

/** Chevron pointing back (wizard footer). */
export function chevronFlipClassName(className?: string) {
  return cn("rotate-180", className);
}

/** Chevron rotated when a disclosure is open. */
export function chevronRotClassName(open?: boolean, className?: string) {
  return cn("transition-transform duration-150", open && "rotate-90", className);
}

export type NextStepTone = "you" | "agent" | "ok" | "bad" | string;

/** Card at the top of specify/plan/refine screens. */
export function nextStepClassName(tone: NextStepTone, className?: string) {
  return cn(
    "flex items-center gap-3.5 rounded-[14px] border border-line bg-panel px-[18px] py-3.5",
    tone === "you" && "border-you-line bg-gradient-to-r from-you-bg from-0% to-panel to-[70%]",
    tone === "agent" && "border-[#1e3150] bg-gradient-to-r from-agent-bg from-0% to-panel to-[70%]",
    tone === "ok" && "border-[#173026] bg-gradient-to-r from-ok-bg from-0% to-panel to-[70%]",
    className,
  );
}

export function nextStepIconClassName(tone: NextStepTone) {
  return cn(
    "grid size-9 shrink-0 place-items-center rounded-[11px] bg-raised text-text-2",
    tone === "you" && "bg-[#2a2213] text-you-ink",
    tone === "agent" && "bg-[#14223a] text-[#93c5fd]",
    tone === "ok" && "bg-[#12261d] text-ok-ink",
  );
}

export function refineWizardClassName(className?: string) {
  return cn("flex flex-col overflow-hidden", className);
}

export function refineWizardHeadClassName(className?: string) {
  return cn("flex flex-col gap-3 px-[22px] pt-4", className);
}

export function refineWizardStepsClassName(className?: string) {
  return cn("flex flex-wrap gap-1.5", className);
}

export function refineWizardDotClassName(opts: { on?: boolean; done?: boolean }, className?: string) {
  return cn(
    "grid size-[26px] place-items-center rounded-lg border border-line-2 bg-panel-2 text-xs text-muted",
    "hover:border-[#4d5778] hover:text-text",
    opts.done && "border-[#1d3a2b] bg-[#12261d] text-ok-ink",
    opts.on && cn(selectedClassName, "border-transparent shadow-[0_0_0_3px_rgba(139,123,255,0.2)]"),
    className,
  );
}

export function refineWizardBarClassName(className?: string) {
  return cn("-mx-[22px] h-[3px] bg-[#18203d]", className);
}

export function refineWizardBarFillClassName(className?: string) {
  return cn("block h-full bg-gradient-to-r from-you to-[#fbbf24] transition-[width] duration-300 ease-out", className);
}

export function refineWizardBodyClassName(className?: string) {
  return cn("flex flex-col gap-3.5 px-[22px] pt-[22px] pb-[18px]", className);
}

export function refineWizardQuestionClassName(className?: string) {
  return cn(
    "[&_.ds-prose]:text-[17px] [&_.ds-prose]:leading-normal [&_.ds-prose]:text-text [&_.ds-prose_p]:m-0",
    className,
  );
}

export function refineChoiceClassName(on?: boolean, className?: string) {
  return cn(
    "flex w-full items-center gap-3 rounded-xl border border-line-2 bg-panel-2 p-3 text-left text-text-2",
    "transition-[border-color,background] duration-[120ms] hover:border-[#4d5778] hover:text-text",
    on && cn(selectedWithChildrenClassName, "border-transparent shadow-[0_0_0_3px_rgba(139,123,255,0.15)]"),
    className,
  );
}

export function refineChoiceTextClassName(className?: string) {
  return cn("min-w-0 flex-1 [&_.ds-prose]:text-sm [&_.ds-prose]:leading-snug [&_.ds-prose_p]:m-0", className);
}

export function refineChoiceKbdClassName(on?: boolean, className?: string) {
  return cn("h-[22px] min-w-[22px] opacity-100 text-muted", on && "border-white/50 text-white", className);
}

export function wizardAnswerClassName(className?: string) {
  return cn(
    "flex gap-2.5 rounded-xl border border-[#173026] bg-ok-bg p-3 text-ok-ink",
    "[&_.ds-prose]:text-sm [&_.ds-prose]:text-text [&_.ds-prose_p]:m-0",
    className,
  );
}

export function refineWizardFootClassName(className?: string) {
  return cn("flex items-center gap-2.5 border-t border-line bg-panel-2 px-[22px] py-3", className);
}

export function refineWizardFootHintClassName(className?: string) {
  return cn("mx-auto text-xs text-faint max-[760px]:hidden", className);
}

export function reviewListClassName(className?: string) {
  return cn("overflow-hidden", className);
}

export function reviewItemClassName(className?: string) {
  return cn("border-t border-line", className);
}

export function reviewToggleClassName(className?: string) {
  return cn(
    "flex w-full items-center gap-2.5 border-0 bg-transparent px-[18px] py-3 text-left text-[13.5px] font-medium text-text hover:bg-panel-2",
    className,
  );
}

export function reviewBodyClassName(className?: string) {
  return cn("flex flex-col gap-1.5 pb-3.5 pl-[41px] pr-[18px] [&_.ds-prose]:text-[13.5px]", className);
}
