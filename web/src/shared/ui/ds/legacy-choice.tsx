import { cn } from "../../lib/cn.ts";

/** Card / question single-choice row (legacy `.option`). */
export function optionChoiceClassName(on: boolean, className?: string) {
  return cn(
    "flex w-full min-h-10 items-center gap-2.5 rounded-[9px] border px-3 py-2 text-left text-[13.5px]",
    "border-[#2e2617] bg-[#16140f] hover:border-[#5a4a2a]",
    on && "border-you bg-[#2a2213]",
    className,
  );
}

/** Radio dot inside an option row (legacy `.radio`). */
export function radioChoiceClassName(on: boolean, className?: string) {
  return cn("size-3.5 shrink-0 rounded-full border-2 border-[#6b5f48]", on && "border-you bg-you", className);
}

/** Square checklist control (legacy `.check`). */
export function checkChoiceClassName(on: boolean, className?: string) {
  return cn(
    "grid size-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px] border-[#4d5778] bg-transparent p-0",
    on && "border-text bg-text text-bg",
    className,
  );
}

/** Compact native select (legacy `.select`). */
export function selectClassName(className?: string) {
  return cn("h-7 rounded-lg border border-line bg-panel px-2 text-xs text-text-2", className);
}
