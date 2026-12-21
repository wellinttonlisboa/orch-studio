import * as DialogPrimitive from "@radix-ui/react-dialog";
import { isValidElement, type FormEvent, type ReactNode, useId } from "react";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";
import { DsIcon } from "../icons/index.ts";
import { CloseButton } from "./close-button.tsx";
import { FieldSelect } from "./form-controls.tsx";
import { inputClassName } from "./input.tsx";
import { SegGroup } from "./seg-group.tsx";
import { flexColumnBodyClass, ScrollFadeColumn } from "./scroll-fade-column.tsx";

export type DialogSize = 480 | 640 | 920;

const SIZE_CLASS: Record<DialogSize, string> = {
  480: "w-[min(480px,calc(100vw-2rem))]",
  640: "w-[min(640px,calc(100vw-2rem))]",
  920: "w-[min(920px,calc(100vw-2rem))]",
};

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
export function DialogFooterActions({
  children,
  className,
  mobileOrder = 1,
}: {
  children: ReactNode;
  className?: string;
  /** Flex order below md; use 2 when a leading row should appear above actions on phone. */
  mobileOrder?: 1 | 2;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-end gap-2 max-md:w-full max-md:flex-col-reverse max-md:[&>*]:h-11 max-md:[&>*]:w-full",
        mobileOrder === 1 ? "max-md:order-1" : "max-md:order-2",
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
  showLeadingOnMobile,
  children,
  className,
}: {
  hint?: ReactNode;
  /** Extra controls kept on the left on desktop (e.g. copy branch); hidden on phone unless showLeadingOnMobile. */
  leading?: ReactNode;
  /** Keeps the leading slot visible on phone (above footer actions when mobileOrder is 2). */
  showLeadingOnMobile?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col gap-2 md:flex-row md:items-center md:gap-2", className)}>
      {leading ? (
        <div
          className={cn(
            "flex min-w-0 items-center gap-2",
            showLeadingOnMobile
              ? "max-md:order-1 max-md:w-full max-md:flex-wrap max-md:[&>*]:min-h-11 max-md:[&>*]:flex-1"
              : "hidden md:flex",
          )}
        >
          {leading}
        </div>
      ) : null}
      {hint ? <DialogFooterHint>{hint}</DialogFooterHint> : <span className="hidden flex-1 md:block" aria-hidden />}
      <DialogFooterActions mobileOrder={showLeadingOnMobile ? 2 : 1}>{children}</DialogFooterActions>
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

function dialogChildIsSelector(children: ReactNode): boolean {
  if (!isValidElement(children)) return false;
  return children.type === SegGroup || children.type === FieldSelect;
}

function DialogScrollBody({
  scrollFade,
  className,
  children,
}: {
  scrollFade?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (!scrollFade) {
    return <div className={cn("flex flex-1 flex-col gap-3 overflow-auto p-4", className)}>{children}</div>;
  }

  return (
    <ScrollFadeColumn scrollFade className={cn("flex min-h-0 flex-1 p-4", flexColumnBodyClass, className)}>
      {children}
    </ScrollFadeColumn>
  );
}

export function Dialog({
  title,
  subtitle,
  icon,
  onClose,
  footer,
  children,
  size = 480,
  wide,
  drawer,
  className,
  footerClassName,
  contentClassName,
  scrollFade,
  shellClassName,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  size?: DialogSize;
  /** @deprecated use size={920} */
  wide?: boolean;
  /** Below md, the dialog becomes a bottom sheet with a drag handle. */
  drawer?: boolean;
  className?: string;
  footerClassName?: string;
  contentClassName?: string;
  /** Bottom fade when the body can scroll further. */
  scrollFade?: boolean;
  /** Sets container-type for nested layout (e.g. new-card). */
  shellClassName?: string;
}) {
  const resolvedSize: DialogSize = wide ? 920 : size;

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
            "fixed top-1/2 left-1/2 z-[61] flex max-h-[min(90vh,720px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[10px] border border-line-2 bg-panel shadow-[0_18px_48px_-16px_#000000b3] outline-none",
            SIZE_CLASS[resolvedSize],
            drawer &&
              "max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-h-[min(92dvh,calc(100dvh-env(safe-area-inset-top)-12px))] max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none max-md:border-b-0 max-md:pb-[env(safe-area-inset-bottom)] max-md:shadow-[0_-18px_48px_-16px_#000000b3]",
            shellClassName,
            className,
          )}
          onEscapeKeyDown={onClose}
          onPointerDownOutside={onClose}
        >
          {drawer && (
            <span
              aria-hidden="true"
              className="mx-auto mt-2 hidden h-1 w-9 shrink-0 rounded-full bg-line-2 max-md:block"
            />
          )}
          <div className="flex items-start gap-3 border-b border-line py-3.5 pr-2 pl-4">
            {icon && (
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted [&_svg]:size-5">
                {icon}
              </span>
            )}
            <div className="flex min-h-9 min-w-0 flex-1 flex-col justify-center gap-0.5">
              <DialogPrimitive.Title className="text-[17px] font-semibold leading-6 text-text">
                {title}
              </DialogPrimitive.Title>
              {subtitle && (
                <DialogPrimitive.Description className="text-[12.5px] leading-[18px] text-muted">
                  {subtitle}
                </DialogPrimitive.Description>
              )}
            </div>
            <CloseButton label={t("ui.close")} className="shrink-0 max-md:size-11" onClick={onClose} />
          </div>
          <DialogScrollBody scrollFade={scrollFade} className={contentClassName}>
            {children}
          </DialogScrollBody>
          {footer && <div className={cn(dialogFooterShellClassName(), footerClassName)}>{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function DialogField({
  label,
  hint,
  group,
  children,
}: {
  label: string;
  hint?: string;
  /** A field holding buttons or several controls: a labelled group, not a <label> that names (and clicks) them all. */
  group?: boolean;
  children: ReactNode;
}) {
  const labelId = useId();
  const asGroup = group || dialogChildIsSelector(children);
  const labelEl = (
    <span id={asGroup ? labelId : undefined} className="text-xs font-semibold tracking-wide text-faint uppercase">
      {label}
    </span>
  );

  if (asGroup) {
    return (
      <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-1.5">
        {labelEl}
        {children}
        {hint && <span className="text-xs text-faint">{hint}</span>}
      </div>
    );
  }

  return (
    <label className="flex flex-col gap-1.5">
      {labelEl}
      {children}
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </label>
  );
}
