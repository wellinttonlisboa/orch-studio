import { cn } from "../../lib/cn.ts";

/** Default scrollable page padding and vertical rhythm (app shell content). */
export function pageClassName(className?: string) {
  return cn("flex flex-col gap-[22px] px-8 pb-[120px] pt-6 max-[900px]:px-4 max-[900px]:pt-[18px]", className);
}

/** Three-column form grid on card deploy screens. */
export function grid3ClassName(className?: string) {
  return cn("grid grid-cols-3 gap-2.5 max-[900px]:grid-cols-2", className);
}

/** Four-up KPI grid on quality screen. */
export function grid4ClassName(className?: string) {
  return cn("grid grid-cols-4 gap-3 max-[900px]:grid-cols-2", className);
}
