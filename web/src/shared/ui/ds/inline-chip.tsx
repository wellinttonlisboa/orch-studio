import { cn } from "../../lib/cn.ts";

export type InlineChipTone = "you" | "ok" | "bad" | "agent" | "adr";
export type InlineChipLevel = "unit" | "integration" | "e2e" | "contract" | "manual";

export type InlineChipOpts = {
  tone?: InlineChipTone;
  level?: InlineChipLevel;
  coverage?: boolean;
  traceTag?: boolean;
  link?: boolean;
  mono?: boolean;
};

const LEVEL_STYLES: Record<InlineChipLevel, string> = {
  unit: "border-[#1e3354] bg-[#0f1726] text-[#93c5fd]",
  integration: "border-[#3a2a5e] bg-[#1a1229] text-[#d8b4fe]",
  e2e: "border-[#164049] bg-[#0b1d21] text-[#67e8f9]",
  contract: "border-line-2 bg-raised text-text-2",
  manual: "border-line-2 bg-raised text-text-2",
};

export function inlineChipClassName(opts?: InlineChipOpts, className?: string) {
  const tone = opts?.tone;
  return cn(
    "inline-flex items-center whitespace-nowrap rounded-md border border-line-2 bg-raised px-2 py-0.5 text-xs text-text-2",
    opts?.mono && "font-mono",
    opts?.traceTag && "px-[7px] py-px text-xs",
    opts?.coverage && "h-5 font-mono text-xs",
    opts?.link && "inline-flex items-center gap-1.5 no-underline",
    tone === "you" && "border-[#33291a] bg-[#1c1810] text-you-ink",
    tone === "ok" && "border-[#173026] bg-ok-bg text-ok-ink",
    tone === "bad" && "border-bad-line bg-[#2a1517] text-bad-ink",
    tone === "agent" && "border-[#1e3150] bg-agent-bg text-agent-ink",
    tone === "adr" && "border-[#3b3470] bg-[#1e1b3a] text-[#c4b5fd]",
    opts?.level && cn("font-mono text-xs font-semibold tracking-wide", LEVEL_STYLES[opts.level] ?? LEVEL_STYLES.unit),
    className,
  );
}
