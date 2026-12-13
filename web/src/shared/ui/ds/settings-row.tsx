import type { ReactNode } from "react";
import { DsIcon, type DsIconName } from "../icons/index.ts";

export function SettingsRow({
  icon,
  title,
  description,
  children,
}: {
  icon: DsIconName;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="settings-row flex items-center gap-3 rounded-[14px] border border-line bg-panel px-4 py-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-line-2 bg-raised text-muted">
        <DsIcon name={icon} size={16} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[13.5px] font-semibold text-text">{title}</b>
        <span className="text-xs leading-snug text-faint">{description}</span>
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </section>
  );
}
