import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";
import { CloseButton } from "./close-button.tsx";

export function Dialog({
  title,
  subtitle,
  icon,
  onClose,
  footer,
  children,
  wide,
  drawer,
  className,
  footerClassName,
  contentClassName,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** On a phone the dialog is a drawer glued to the bottom edge, with a handle on top. */
  drawer?: boolean;
  className?: string;
  footerClassName?: string;
  contentClassName?: string;
}) {
  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/55 data-[state=open]:animate-in data-[state=closed]:animate-out" />
        <DialogPrimitive.Content
          aria-label={title}
          data-orch-dialog-host=""
          className={cn(
            "relative fixed top-1/2 left-1/2 z-[61] flex max-h-[min(90vh,720px)] w-[min(480px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[10px] border border-line-2 bg-panel shadow-[0_18px_48px_-16px_#000000b3] outline-none",
            wide && "w-[min(920px,calc(100vw-2rem))]",
            drawer &&
              "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]",
            className,
          )}
          onEscapeKeyDown={onClose}
          onPointerDownOutside={onClose}
        >
          {drawer && (
            <span aria-hidden="true" className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-2 sm:hidden" />
          )}
          <div className="flex items-start gap-3 border-b border-line py-3 pr-2 pl-4">
            {icon && (
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
                {icon}
              </span>
            )}
            <div className="flex min-h-[34px] min-w-0 flex-1 flex-col justify-center gap-0.5">
              <DialogPrimitive.Title className="text-[17px] font-semibold text-text">{title}</DialogPrimitive.Title>
              {subtitle && (
                <DialogPrimitive.Description className="text-[12.5px] text-muted">
                  {subtitle}
                </DialogPrimitive.Description>
              )}
            </div>
            <CloseButton label={t("ui.close")} className="shrink-0" onClick={onClose} />
          </div>
          <div className={cn("flex flex-1 flex-col gap-3 overflow-auto p-4", contentClassName)}>{children}</div>
          {footer && (
            <div className={cn("flex flex-wrap items-center gap-2 border-t border-line px-4 py-3", footerClassName)}>
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function DialogField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold tracking-wide text-faint uppercase">{label}</span>
      {children}
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </label>
  );
}
