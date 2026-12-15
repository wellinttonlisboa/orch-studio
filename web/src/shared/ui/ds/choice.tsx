import { cn } from "../../lib/cn.ts";
import { selectedClassName, selectedWithChildrenClassName } from "./selected.ts";

/** Full-width selectable row for single-choice questions and verdict options. */
export function optionChoiceClassName(on: boolean, className?: string) {
  return cn(
    "flex w-full min-h-10 items-center gap-2.5 rounded-[9px] border px-3 py-2 text-left text-[13.5px]",
    "border-[#2e2617] bg-[#16140f] hover:border-[#5a4a2a]",
    on && cn(selectedWithChildrenClassName, "border-transparent"),
    className,
  );
}

/** Radio indicator shown at the start of an option row. */
export function radioChoiceClassName(on: boolean, className?: string) {
  return cn("size-3.5 shrink-0 rounded-full border-2 border-[#6b5f48]", on && "border-violet bg-violet", className);
}

/** Square toggle for multi-select checklists on card screens. */
export function checkChoiceClassName(on: boolean, className?: string) {
  return cn(
    "grid size-5 shrink-0 place-items-center rounded-[5px] border-[1.5px] border-[#4d5778] bg-transparent p-0",
    on && cn(selectedClassName, "border-transparent"),
    className,
  );
}

/** Selectable row in a card step list (prompts, tasks). */
export function stepListRowClassName(selected: boolean, className?: string) {
  return cn(
    "flex min-h-14 w-full items-start gap-3 rounded-[10px] border border-transparent p-3 text-left",
    selected ? selectedWithChildrenClassName : "hover:border-line-2 hover:bg-raised/60",
    className,
  );
}

/** Compact styled native `<select>` for toolbar filters. */
export function selectClassName(className?: string) {
  return cn("h-7 rounded-lg border border-line bg-panel px-2 text-xs text-text-2", className);
}
