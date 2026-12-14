import { cn } from "../../lib/cn.ts";

/** Block markdown (headings, lists, tables, code blocks). */
export function proseDocumentClassName(className?: string) {
  return cn(
    "ds-prose overflow-x-auto text-[14.5px] leading-[1.65] text-text-2 [overflow-wrap:anywhere]",
    "[&_h1]:my-2 [&_h1]:text-[20px]",
    "[&_h2]:mt-[22px] [&_h2]:mb-2 [&_h2]:text-xs [&_h2]:font-normal [&_h2]:uppercase [&_h2]:tracking-wide [&_h2]:text-muted",
    "[&_h3]:my-4 [&_h3]:mt-4 [&_h3]:mb-1.5",
    "[&_p]:mb-2.5 [&_p:last-child]:mb-0",
    "[&_ul]:mb-2.5 [&_ul]:pl-[22px] [&_ol]:mb-2.5 [&_ol]:pl-[22px]",
    "[&_code]:rounded-[5px] [&_code]:bg-raised [&_code]:px-[5px] [&_code]:py-px [&_code]:font-mono [&_code]:text-[12.5px]",
    "[&_pre]:overflow-x-auto [&_pre]:rounded-[10px] [&_pre]:border [&_pre]:border-line [&_pre]:bg-rail [&_pre]:px-3.5 [&_pre]:py-3",
    "[&_pre_code]:bg-transparent [&_pre_code]:p-0",
    "[&_table]:my-2 [&_table]:mb-3.5 [&_table]:w-full [&_table]:border-collapse [&_table]:text-[13px]",
    "[&_th]:border [&_th]:border-line [&_th]:bg-panel-2 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:align-top [&_th]:font-semibold [&_th]:text-text-2",
    "[&_td]:border [&_td]:border-line [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-left [&_td]:align-top",
    "[&_blockquote]:mb-2.5 [&_blockquote]:rounded-[10px] [&_blockquote]:border [&_blockquote]:border-line [&_blockquote]:bg-panel [&_blockquote]:px-3.5 [&_blockquote]:py-2.5",
    className,
  );
}

/** One-line / inline markdown (no paragraph wrapper). */
export function proseInlineClassName(className?: string) {
  return cn(
    "ds-prose-inline",
    "[&_code]:rounded-[5px] [&_code]:border [&_code]:border-line-2 [&_code]:bg-line [&_code]:px-[5px] [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.88em] [&_code]:text-[#d3d7e6]",
    className,
  );
}

/** Rich document text with trace ids and clickable file paths. */
export function proseRichClassName(inline?: boolean, className?: string) {
  return cn(
    inline ? proseInlineClassName() : proseDocumentClassName(),
    "ds-prose-rich",
    "[&_.file-link]:cursor-pointer",
    "[&_.file-link_code]:border-[#2c4a7a] [&_.file-link_code]:text-[#bfdbfe]",
    "hover:[&_.file-link_code]:bg-[#13213a] hover:[&_.file-link_code]:underline hover:[&_.file-link_code]:underline-offset-2",
    className,
  );
}
