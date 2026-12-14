import { cn } from "../../lib/cn.ts";

type InputClassOptions = {
  sm?: boolean;
  textarea?: boolean;
};

/** Shared text field styles for inputs, textareas, and compact selects. */
export function inputClassName(className?: string, options?: InputClassOptions) {
  const base =
    "w-full rounded-[10px] border border-line-2 bg-rail text-text outline-none focus:border-[#4d5778] disabled:cursor-not-allowed disabled:opacity-55";
  const fieldHeight = "h-9 max-md:h-11 max-md:min-h-11";
  if (options?.textarea) {
    return cn(base, "min-h-[84px] resize-y px-3 py-2.5 text-[13.5px] leading-normal", className);
  }
  if (options?.sm) {
    return cn(base, fieldHeight, "px-2 text-xs", className);
  }
  return cn(base, fieldHeight, "px-3 text-[13.5px]", className);
}
