import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { FormEvent, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";
import { DsIcon } from "../icons/index.ts";
import { CloseButton } from "./close-button.tsx";
import { inputClassName } from "./input.tsx";

/** Outer padding for dialog and sheet footers (shared anatomy). */
export function dialogFooterShellClassName(className?: string) {
  return cn("shrink-0 border-t border-line px-4 py-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]", className);
}

/** Optional help or meta on the left (desktop); centered below actions on phone. */
export function DialogFooterHint({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "min-w-0 text-xs leading-[18px] text-faint max-md:order-3 max-md:w-full max-md:text-center md:mr-auto md:flex-1",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Cancel / primary (and optional extra) actions — one row on desktop, full width stacked on phone with primary on top. */
export function DialogFooterActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-end gap-2 max-md:order-1 max-md:w-full max-md:flex-col-reverse max-md:[&>*]:h-11 max-md:[&>*]:w-full",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Standard footer: optional leading slot (desktop left), hint, then right-aligned actions. */
export function DialogFooter({
  hint,
  leading,
  children,
  className,
}: {
  hint?: ReactNode;
  /** Extra controls kept on the left on desktop (e.g. copy branch); hidden on phone unless passed inside actions. */
  leading?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col gap-2 md:flex-row md:items-center md:gap-2", className)}>
      {leading ? <div className="hidden min-w-0 items-center gap-2 md:flex">{leading}</div> : null}
      {hint ? <DialogFooterHint>{hint}</DialogFooterHint> : <span className="hidden flex-1 md:block" aria-hidden />}
      <DialogFooterActions>{children}</DialogFooterActions>
    </div>
  );
}

/** Path (or search) field with the action glued inside the same border. */
export function DialogAttachedField({
  value,
  onChange,
  onSubmit,
  actionLabel,
  icon = "folder",
  inputAriaLabel,
  actionAriaLabel,
  mono,
  touch,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  actionLabel: string;
  icon?: "folder" | "search";
  inputAriaLabel: string;
  actionAriaLabel?: string;
  mono?: boolean;
  touch?: boolean;
}) {
  const h = touch ? "h-11" : "h-9";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form
      className={cn("flex items-stretch overflow-hidden rounded-[10px] border border-line-2 bg-rail", h)}
      onSubmit={submit}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-3">
        <DsIcon name={icon} size={16} className="shrink-0 text-muted" />
        <input
          className={cn(
            inputClassName("min-h-0 flex-1 border-0 bg-transparent p-0 shadow-none focus-visible:outline-none"),
            mono && "font-mono text-[13px]",
          )}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={inputAriaLabel}
        />
      </div>
      <button
        type="submit"
        aria-label={actionAriaLabel ?? actionLabel}
        className={cn(
          "inline-flex shrink-0 items-center gap-2 border-0 border-l border-line-2 bg-panel-2 px-3.5 text-[13px] font-semibold text-text-2",
          touch ? "min-h-11" : "h-9",
        )}
      >
        <DsIcon name="arrow" size={16} />
        {actionLabel}
      </button>
    </form>
  );
}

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
  /** Below md, the dialog becomes a bottom sheet with a drag handle. */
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
          className={cn(
            "fixed top-1/2 left-1/2 z-[61] flex max-h-[min(90vh,720px)] w-[min(480px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[10px] border border-line-2 bg-panel shadow-[0_18px_48px_-16px_#000000b3] outline-none",
            wide && "w-[min(920px,calc(100vw-2rem))]",
            drawer &&
              "max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-h-[min(92dvh,calc(100dvh-env(safe-area-inset-top)-12px))] max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none max-md:border-b-0 max-md:pb-[env(safe-area-inset-bottom)] max-md:shadow-[0_-18px_48px_-16px_#000000b3]",
            className,
          )}
          onEscapeKeyDown={onClose}
          onPointerDownOutside={onClose}
        >
          {drawer && (
            <span aria-hidden="true" className="mx-auto mt-2 hidden h-1 w-9 shrink-0 rounded-full bg-line-2 max-md:block" />
          )}
          <div className="flex items-start gap-3 border-b border-line py-3.5 pr-2 pl-4">
            {icon && (
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted [&_svg]:size-5">
                {icon}
              </span>
            )}
            <div className="flex min-h-9 min-w-0 flex-1 flex-col justify-center gap-0.5">
              <DialogPrimitive.Title className="text-[17px] font-semibold leading-6 text-text">{title}</DialogPrimitive.Title>
              {subtitle && (
                <DialogPrimitive.Description className="text-[12.5px] leading-[18px] text-muted">
                  {subtitle}
                </DialogPrimitive.Description>
              )}
            </div>
            <CloseButton label={t("ui.close")} className="shrink-0 max-md:size-11" onClick={onClose} />
          </div>
          <div className={cn("flex flex-1 flex-col gap-3 overflow-auto p-4", contentClassName)}>{children}</div>
          {footer && <div className={cn(dialogFooterShellClassName(), footerClassName)}>{footer}</div>}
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