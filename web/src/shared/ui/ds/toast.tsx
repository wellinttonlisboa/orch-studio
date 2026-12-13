import { DsIcon } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";

export function Toast({ text, className }: { text: string; className?: string }) {
  if (!text) return null;
  return (
    <div
      role="status"
      className={cn(
        "inline-flex min-h-9 max-w-[calc(100%-2rem)] items-center gap-2 rounded-[10px] border border-line-2 bg-raised px-3 py-2 text-[12.5px] text-text shadow-[0_10px_30px_-8px_#000c]",
        className,
      )}
    >
      <DsIcon name="check" size={14} className="text-ok-ink" />
      {text}
    </div>
  );
}
