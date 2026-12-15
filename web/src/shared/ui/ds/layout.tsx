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

const CARD_SPLIT_NARROW = "card-split-narrow";
const CARD_SPLIT_WIDE = "card-split-wide";

/** Two-column card screen layout (main + sidebar). */
export function cardSplitClassName(className?: string) {
  return cn(
    "grid grid-cols-1 items-stretch gap-6",
    "min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]",
    `[&>.${CARD_SPLIT_NARROW}]:flex [&>.${CARD_SPLIT_NARROW}]:min-w-0 [&>.${CARD_SPLIT_NARROW}]:flex-col`,
    `[&>.${CARD_SPLIT_NARROW}>:last-child]:flex-[1_0_auto]`,
    `[&>.${CARD_SPLIT_WIDE}]:min-w-0`,
    `[&:has(>.${CARD_SPLIT_NARROW}:empty)]:min-[1101px]:grid-cols-1`,
    `[&>.${CARD_SPLIT_NARROW}:empty]:hidden`,
    `[&:has(>.${CARD_SPLIT_WIDE}>.doc:first-child)>.${CARD_SPLIT_NARROW}]:min-[1101px]:pt-[38px]`,
    `max-[1100px]:[&:has(>.${CARD_SPLIT_WIDE}>.doc:first-child)>.${CARD_SPLIT_NARROW}]:pt-0`,
    className,
  );
}

/** Primary column inside a card split. */
export function cardSplitWideClassName(className?: string) {
  return cn(CARD_SPLIT_WIDE, "min-w-0", className);
}

/** Sidebar column inside a card split. */
export function cardSplitNarrowClassName(className?: string) {
  return cn(CARD_SPLIT_NARROW, className);
}

/** Staging screen: validation (main) + 400px deploy sidebar at desktop; stacks with validation first. */
export function cardStagingSplitClassName(className?: string) {
  return cn("grid grid-cols-1 items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_400px]", className);
}
