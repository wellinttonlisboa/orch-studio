import { DsIcon } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";

const TYPE_ICONS = { feature: "sparkle", bug: "bug", hotfix: "bolt" } as const;

export type CardType = keyof typeof TYPE_ICONS;

export function TypeChip({ type, label = true, className }: { type: CardType; label?: boolean; className?: string }) {
  const icon = TYPE_ICONS[type];
  return (
    <span
      title={`Tipo: ${type}`}
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-md border border-line-2 text-[11.5px] font-semibold whitespace-nowrap text-muted",
        label ? "px-[7px] pl-[5px]" : "px-1",
        className,
      )}
    >
      <DsIcon name={icon} size={12} />
      {label ? type : null}
    </span>
  );
}
