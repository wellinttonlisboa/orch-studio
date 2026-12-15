import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";
import { CloseButton } from "../ds/close-button.tsx";
import { ScrollFadeColumn } from "../ds/scroll-fade-column.tsx";

export function Sheet({
  open,
  onOpenChange,
  title,
  subtitle,
  icon,
  footer,
  children,
  className,
  bodyClassName,
  footerClassName,
  scrollFade,
  fullScreen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  footerClassName?: string;
  /** Bottom fade when the body can scroll further. */
  scrollFade?: boolean;
  /** Bottom drawer on phone: full viewport height. */
  fullScreen?: boolean;
}) {
  const bodyPad = cn(
    "min-h-0 flex-1 px-4 pb-4",
    !footer && "pb-[max(1rem,env(safe-area-inset-bottom))]",
    bodyClassName,
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-[#02040bcc] data-[state=open]:animate-in data-[state=closed]:animate-out md:bg-black/60" />
        <DialogPrimitive.Content
          aria-label={title}
          data-orch-sheet-content=""
          className={cn(
            "relative fixed z-[71] flex flex-col overflow-hidden border border-line-2 bg-panel text-text outline-none",
            "max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[min(92dvh,calc(100dvh-env(safe-area-inset-top)-12px))] max-md:rounded-t-[22px] max-md:border-b-0 max-md:pb-[env(safe-area-inset-bottom)] max-md:shadow-[0_-20px_50px_-20px_#000]",
            fullScreen && "max-md:top-0 max-md:max-h-none max-md:rounded-none max-md:border-t-0",
            "md:top-1/2 md:left-1/2 md:max-h-[min(85vh,720px)] md:w-[min(560px,calc(100vw-2rem))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[14px] md:shadow-[0_24px_60px_-12px_#000c]",
            className,
          )}
        >
          {!fullScreen && (
            <div
              className="mx-auto mt-2 hidden h-[5px] w-[38px] shrink-0 rounded-[3px] bg-line-2 max-md:block"
              aria-hidden
            />
          )}
          <div className="flex items-start gap-2.5 px-4 pb-2 pt-3">
            {icon && (
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
                {icon}
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <DialogPrimitive.Title className="truncate text-[16.5px] font-semibold text-text">
                {title}
              </DialogPrimitive.Title>
              {subtitle && (
                <DialogPrimitive.Description className="line-clamp-2 text-[12.5px] text-faint">
                  {subtitle}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close asChild>
              <CloseButton label={t("ui.close")} size={44} className="shrink-0" />
            </DialogPrimitive.Close>
          </div>
          <ScrollFadeColumn scrollFade={scrollFade} className={bodyPad}>
            {children}
          </ScrollFadeColumn>
          {footer && (
            <div
              className={cn(
                "flex shrink-0 gap-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
                footerClassName,
              )}
            >
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
