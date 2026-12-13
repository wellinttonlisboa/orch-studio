import { cn } from "../../lib/cn.ts";

type InputClassOptions = {
  sm?: boolean;
  textarea?: boolean;
};

/** Tailwind replacement for legacy `.input` / `textarea.input` / `.input.sm`. */
export function inputClassName(className?: string, options?: InputClassOptions) {
  const base =
    "w-full rounded-[10px] border border-line-2 bg-rail outline-none focus:border-[#4d5778] disabled:cursor-not-allowed disabled:opacity-55";
  if (options?.textarea) {
    return cn(base, "min-h-[84px] resize-y px-3 py-2.5 text-[13.5px] leading-normal", className);
  }
  if (options?.sm) {
    return cn(base, "h-7 px-2 text-xs", className);
  }
  return cn(base, "h-[38px] px-3 text-[13.5px]", className);
}
