import type { CSSProperties } from "react";
import type { Tone } from "../../../domain/card.ts";
import { cn } from "../../lib/cn.ts";

const STEP_NOW_BG: Record<Tone, string> = {
  you: "#f59e0b",
  agent: "#3b82f6",
  ready: "#a3a9c2",
  bad: "#ef4444",
  homolog: "#a78bfa",
  ok: "#22c55e",
};

export function stepBarClassName(className?: string) {
  return cn("flex gap-1.5 self-center", className);
}

export function stepBarGroupClassName(className?: string) {
  return cn("flex gap-0.5", className);
}

export function stepBarSegClassName(state: "" | "done" | "now", _tone: Tone, tall?: boolean, className?: string) {
  return cn(
    "stepbar-seg flex-1 bg-line-2",
    tall ? "h-1.5 rounded-[3px]" : "h-1 rounded-[2px]",
    state === "done" && "bg-[#4d5778]",
    state === "now" && "shadow-[0_0_8px_color-mix(in_srgb,currentColor_60%,transparent)]",
    className,
  );
}

export function stepBarSegStyle(state: "" | "done" | "now", tone: Tone): CSSProperties | undefined {
  if (state !== "now") return undefined;
  const bg = STEP_NOW_BG[tone] ?? STEP_NOW_BG.ready;
  return { background: bg, color: bg };
}

export function boardColumnClassName(className?: string) {
  return cn("flex min-h-[180px] flex-col gap-2 rounded-[14px] border border-line bg-panel p-2.5", className);
}

export function boardColumnHeadClassName(className?: string) {
  return cn("flex items-center gap-2 px-1 pb-1.5 pt-1 text-xs font-semibold", className);
}
