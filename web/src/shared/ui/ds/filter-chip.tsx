import { DsIcon } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";

/** An active filter, removable: "Project: calculator ×". */
export function FilterChip({
  label,
  onRemove,
  className,
}: {
  label: string;
  onRemove: () => void;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 max-w-[280px] items-center gap-1 rounded-lg border border-line-2 bg-raised pl-2.5 pr-1 text-[12.5px] text-text-2",
        className,
      )}
    >
      <span className="truncate">{label}</span>
      <button
        type="button"
        aria-label={t("ui.remove.filter", { name: label })}
        onClick={onRemove}
        className="grid size-5 shrink-0 place-items-center rounded-md border-0 bg-transparent p-0 text-muted hover:bg-white/[0.06] hover:text-text"
      >
        <DsIcon name="x" size={16} />
      </button>
    </span>
  );
}
