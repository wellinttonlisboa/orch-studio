import type { ReactNode } from "react";

export function SettingsField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold tracking-wide text-faint uppercase">{label}</span>
      {hint && <span className="text-xs text-faint">{hint}</span>}
      {children}
    </label>
  );
}
