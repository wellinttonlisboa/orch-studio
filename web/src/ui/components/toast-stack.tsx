import { t } from "../i18n/index.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { cn } from "../../shared/lib/cn.ts";
import { IconButton } from "../../shared/ui/ds/icon-button.tsx";

export function ToastStack({ className }: { className?: string }) {
  const studio = useStudio();
  const toasts = useStudioState((s) => s.toasts);
  if (!toasts.length) return null;
  return (
    <div
      className={cn("fixed right-[18px] bottom-[18px] z-[80] flex max-w-[420px] flex-col gap-2", className)}
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            "flex gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] text-text shadow-[0_10px_30px_-8px_#000c]",
            toast.tone === "error" ? "border-bad-line bg-[#1a0f10]" : "border-line-2 bg-[#111832]",
          )}
        >
          <DsIcon
            name={toast.tone === "error" ? "alert" : "check"}
            size={14}
            className={toast.tone === "error" ? "text-bad-ink" : "text-ok-ink"}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span>{t(toast.text, toast.vars)}</span>
            {toast.detail?.slice(0, 6).map((d) => (
              <span key={d} className="font-mono text-[11.5px] text-faint">
                {d}
              </span>
            ))}
          </div>
          <IconButton
            icon="x"
            label={t("overlay.toast.dismiss")}
            size={32}
            onClick={() => studio.dismiss(toast.id)}
          />
        </div>
      ))}
    </div>
  );
}