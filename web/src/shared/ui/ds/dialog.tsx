import * as DialogPrimitive from "@radix-ui/react-dialog";
import { isValidElement, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";
import { CloseButton } from "./close-button.tsx";
import { FieldSelect } from "./form-controls.tsx";
import { SegGroup } from "./seg-group.tsx";

export type DialogSize = 480 | 640 | 920;

const SIZE_CLASS: Record<DialogSize, string> = {
  480: "w-[min(480px,calc(100vw-2rem))]",
  640: "w-[min(640px,calc(100vw-2rem))]",
  920: "w-[min(920px,calc(100vw-2rem))]",
};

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
  const ref = useRef<HTMLDivElement>(null);
  const [showFade, setShowFade] = useState(false);

  useEffect(() => {
    if (!scrollFade) return;
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const overflow = el.scrollHeight > el.clientHeight + 1;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      setShowFade(overflow && !atEnd);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const RO = typeof ResizeObserver !== "undefined" ? ResizeObserver : null;
    const ro = RO ? new RO(update) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [scrollFade, children]);

  if (!scrollFade) {
    return <div className={cn("flex flex-1 flex-col gap-3 overflow-auto p-4", className)}>{children}</div>;
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={ref} className={cn("flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4", className)}>
        {children}
      </div>
      {showFade && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-panel to-transparent"
        />
      )}
    </div>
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
  /** On a phone the dialog is a drawer glued to the bottom edge, with a handle on top. */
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
          className={cn(
            "fixed top-1/2 left-1/2 z-[61] flex max-h-[min(90vh,720px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[10px] border border-line-2 bg-panel shadow-[0_18px_48px_-16px_#000000b3] outline-none",
            SIZE_CLASS[resolvedSize],
            drawer &&
              "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]",
            shellClassName,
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
          <DialogScrollBody scrollFade={scrollFade} className={contentClassName}>
            {children}
          </DialogScrollBody>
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
  const labelId = useId();
  const asGroup = dialogChildIsSelector(children);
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
