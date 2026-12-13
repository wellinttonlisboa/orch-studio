import { useEffect, type ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { Button } from "./button.tsx";

export function Dialog({
  title,
  subtitle,
  icon,
  onClose,
  footer,
  children,
  wide,
  className,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/55 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "flex max-h-[min(90vh,720px)] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel shadow-[0_18px_48px_-16px_#000000b3]",
          wide && "max-w-[920px]",
          className,
        )}
      >
        <div className="flex items-start gap-3 border-b border-line px-4 py-3.5">
          {icon && (
            <span className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-line-2 bg-raised text-muted">
              {icon}
            </span>
          )}
          <div className="flex min-h-[34px] min-w-0 flex-1 flex-col justify-center gap-0.5">
            <h2 className="text-[17px] font-semibold text-text">{title}</h2>
            {subtitle && <span className="text-[12.5px] text-muted">{subtitle}</span>}
          </div>
          <Button
            type="button"
            variant="ghost"
            size={32}
            className="shrink-0"
            onClick={onClose}
            aria-label="Fechar"
            icon="x"
          />
        </div>
        <div className="flex flex-1 flex-col gap-3 overflow-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function DialogField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11.5px] font-semibold tracking-wide text-faint uppercase">{label}</span>
      {children}
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </label>
  );
}
