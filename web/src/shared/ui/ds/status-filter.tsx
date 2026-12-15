import { cn } from "../../lib/cn.ts";
import { SegGroup } from "./seg-group.tsx";
import type { CountBadgeTone } from "./shell-chrome.tsx";
import { STATUS_TONE } from "./tones.ts";

/** What a status chip stands for: everything, a decision for you, an error, an agent at work, done, or nothing going on. */
export type StatusFilterKind = "all" | "you" | "bad" | "agent" | "ok" | "idle";

const KIND_BADGE: Record<StatusFilterKind, CountBadgeTone> = {
  all: "status",
  you: "needs",
  bad: "error",
  agent: "status",
  ok: "done",
  idle: "status",
};

const KIND_BAR: Record<Exclude<StatusFilterKind, "all">, string> = {
  you: STATUS_TONE.you.dot,
  bad: STATUS_TONE.bad.dot,
  agent: STATUS_TONE.agent.dot,
  ok: STATUS_TONE.ok.dot,
  idle: STATUS_TONE.neutral.dot,
};

export type StatusFilterItem = { k: StatusFilterKind; label: string; count: number };

/**
 * The one status filter of the studio, the same on every list (projects, cards): a framed row of chips with a
 * coloured 3px marker and a filled count badge by meaning (amber needs you, red error, blue status, green done; an
 * empty chip is outline only). The labels belong to the list (projects say "Up to date", cards say "Shipped"); the
 * frame, the marker and the badge do not change. A long row scrolls inside its own frame.
 */
export function StatusFilter({
  label,
  value,
  onChange,
  items,
  className,
}: {
  label: string;
  value: StatusFilterKind;
  onChange: (k: StatusFilterKind) => void;
  items: StatusFilterItem[];
  className?: string;
}) {
  return (
    <SegGroup<StatusFilterKind>
      scroll
      label={label}
      value={value}
      onChange={onChange}
      className={cn(className)}
      items={items.map((item) => ({
        k: item.k,
        label: item.label,
        count: item.count,
        tone: KIND_BADGE[item.k],
        bar: item.k === "all" ? undefined : KIND_BAR[item.k],
      }))}
    />
  );
}
