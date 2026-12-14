import { cn } from "../../lib/cn.ts";
import { proseDocumentClassName } from "./prose-document.tsx";

export function documentReaderClassName(className?: string) {
  return cn("flex flex-col gap-[26px]", className);
}

export function documentReaderTitleClassName(className?: string) {
  return cn("m-0 text-[19px]", className);
}

export function documentReaderSectionClassName(className?: string) {
  return cn(
    "flex flex-col gap-3",
    "[&>.ds-prose]:text-sm [&>.ds-prose]:leading-relaxed",
    "[&>div>.ds-prose]:text-sm [&>div>.ds-prose]:leading-relaxed",
    className,
  );
}

export function documentReaderHeadingClassName(className?: string) {
  return cn(
    "m-0 flex items-center gap-2 border-b border-line pb-2 text-xs font-semibold uppercase tracking-[0.08em] text-faint",
    className,
  );
}

export function documentReaderCountClassName(className?: string) {
  return cn("rounded-[9px] bg-raised px-1.5 text-xs tracking-normal text-muted", className);
}

export function documentReaderOriginClassName(className?: string) {
  return cn(proseDocumentClassName(), "[&_blockquote]:mt-2 [&_blockquote]:mb-0 [&_pre]:mt-2 [&_pre]:mb-0", className);
}
