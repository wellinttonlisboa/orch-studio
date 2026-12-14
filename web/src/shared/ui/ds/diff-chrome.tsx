import { cn } from "../../lib/cn.ts";

const STATUS_LETTER_TONE = {
  ok: "text-ok-ink",
  you: "text-you-ink",
  bad: "text-bad-ink",
} as const;

export type DiffStatusTone = keyof typeof STATUS_LETTER_TONE;

/** Git status letter in file change lists (A / M / D). */
export function statusLetterClassName(tone: DiffStatusTone, className?: string) {
  return cn("w-4 shrink-0 text-center font-mono text-xs font-bold", STATUS_LETTER_TONE[tone], className);
}

/** Added line count in diff summaries. */
export const diffAddedClassName = "text-ok";

/** Removed line count in diff summaries. */
export const diffRemovedClassName = "text-bad";
