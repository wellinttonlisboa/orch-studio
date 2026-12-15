import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { Button } from "./button.tsx";
import type { DsIconName } from "../icons/index.ts";

/**
 * The summary line above the first item of a list: what the list holds on the left (a blue dot and a short text such
 * as "3 unread") and the one bulk action of the list on the right, as a text-style neutral button. Show it only when
 * there is something to act on; never render the action disabled. 36px high, 44px on touch.
 */
export function ListSummaryRow({
  summary,
  actionLabel,
  onAction,
  actionIcon,
  busy,
  className,
  children,
}: {
  summary: ReactNode;
  actionLabel: string;
  onAction: () => void;
  actionIcon?: DsIconName;
  /** True while the action runs: the click is ignored and the row is announced as busy; the button is not disabled. */
  busy?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      aria-busy={busy || undefined}
      className={cn(
        "flex min-h-9 items-center gap-2 rounded-[10px] border border-line bg-white/[0.02] py-0 pl-2.5 pr-1 max-md:min-h-11",
        className,
      )}
      data-list-summary=""
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-agent-ink" />
      <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-text-2">{summary}</span>
      {children}
      <Button
        variant="ghost"
        size={36}
        icon={actionIcon}
        className="mobile-touch px-2"
        onClick={() => {
          if (!busy) onAction();
        }}
      >
        {actionLabel}
      </Button>
    </div>
  );
}
