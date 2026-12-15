import type { CSSProperties } from "react";
import { cn } from "../../lib/cn.ts";
import { STATUS_TONE, type StatusTone } from "./tones.ts";

export type CardSurfaceOpts = { pad?: boolean; you?: boolean; list?: boolean; stripe?: StatusTone };

export function cardSurfaceStripeStyle(stripe?: StatusTone): CSSProperties | undefined {
  if (!stripe) return undefined;
  return { boxShadow: `inset 3px 0 0 ${STATUS_TONE[stripe].dot}` };
}

/** Default bordered panel surface for screens, gates, and side panels. */
export function cardClassName(opts?: CardSurfaceOpts, className?: string) {
  return cn(
    "rounded-[14px] border border-line bg-panel",
    opts?.pad && "px-[18px] py-4",
    opts?.you && "border-you-line bg-you-bg",
    opts?.list && "[&>*+*]:border-t [&>*+*]:border-[#151c36]",
    className,
  );
}

/** Bordered panel whose direct children are separated by horizontal rules. */
export function cardListClassName(className?: string) {
  return cardClassName({ list: true }, className);
}

export type VerdictKey = "approved" | "approved_with_caveats" | "conditional" | "rejected" | "none" | string;

export function verdictHeroClassName(verdict: VerdictKey, className?: string) {
  return cn(
    "flex items-center gap-4 rounded-2xl border border-line bg-panel px-5 py-[18px]",
    verdict === "approved" && "border-[#173026] bg-gradient-to-r from-ok-bg from-0% to-panel to-[70%]",
    (verdict === "approved_with_caveats" || verdict === "conditional") &&
      "border-you-line bg-gradient-to-r from-you-bg from-0% to-panel to-[70%]",
    verdict === "rejected" && "border-[#4a1d20] bg-gradient-to-r from-[#2a1517] from-0% to-panel to-[70%]",
    className,
  );
}

export function verdictIconClassName(verdict: VerdictKey, className?: string) {
  return cn(
    "grid size-10 shrink-0 place-items-center rounded-xl bg-raised",
    verdict === "approved" && "bg-[#12261d] text-ok-ink",
    className,
  );
}

export function verdictCtaLinkClassName(className?: string) {
  return cardClassName(
    { pad: true, you: true },
    cn("flex flex-col gap-1 border-you-line hover:bg-[#1c1810]", className),
  );
}
