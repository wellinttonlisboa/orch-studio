import type { ReactNode } from "react";

/**
 * Settings form field: label on top, the control, then the helper text below the control,
 * so controls placed side by side always line up even when a helper wraps.
 * Inside a SettingsFieldGrid the three rows follow the grid rows (subgrid).
 */
export function SettingsField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="settings-field grid grid-rows-[auto_auto_1fr] content-start gap-2 sm:row-span-3 sm:grid-rows-subgrid">
      <span className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</span>
      <div className="flex min-w-0 flex-col justify-start">{children}</div>
      <span className="text-xs text-faint">{hint}</span>
    </label>
  );
}

/** Side-by-side settings fields: two columns from the sm breakpoint, 8 px gaps. */
export function SettingsFieldGrid({ children }: { children: ReactNode }) {
  return (
    <div className="settings-field-grid grid grid-cols-1 gap-2 sm:grid-cols-2 sm:grid-rows-[auto_auto_auto]">
      {children}
    </div>
  );
}
