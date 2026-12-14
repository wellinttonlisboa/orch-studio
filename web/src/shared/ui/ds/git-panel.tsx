import { cn } from "../../lib/cn.ts";
import { selectedWithChildrenClassName } from "./selected.ts";

export function gitPanelClassName(className?: string) {
  return cn("flex flex-col gap-1.5", className);
}

export function gitCountClassName(className?: string) {
  return cn(
    "inline-flex h-4 min-w-[18px] items-center justify-center rounded-full bg-line-2 px-1.5 text-xs leading-4 text-text-2",
    className,
  );
}

export function gitBranchRowClassName(className?: string) {
  return cn("flex items-center gap-1.5 px-2 pb-1 pt-0.5 text-[12.5px] text-text-2", className);
}

export function gitBranchNameClassName(className?: string) {
  return cn("min-w-0 truncate text-text", className);
}

export function gitToolsClassName(className?: string) {
  return cn("ml-auto inline-flex gap-0.5", className);
}

export function gitCommitFormClassName(className?: string) {
  return cn("flex flex-col gap-1.5 px-1 pb-1.5 [&_.btn]:justify-center", className);
}

export function gitMessageWrapClassName(className?: string) {
  return cn("relative", className);
}

export function gitMessageTextareaClassName(className?: string) {
  return cn("min-h-[52px] w-full resize-y !pr-[34px] text-[12.5px]", className);
}

export function gitSparkleButtonClassName(className?: string) {
  return cn(
    "absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-md border-0 bg-transparent text-[#c4b5fd]",
    "cursor-pointer hover:bg-[#1b2342] hover:text-[#ddd6fe] disabled:cursor-default disabled:opacity-40",
    className,
  );
}

export function gitGroupClassName(className?: string) {
  return cn("flex flex-col", className);
}

export function gitGroupHeadClassName(className?: string) {
  return cn("group/head flex h-[26px] items-center pr-1", className);
}

export function gitGroupToggleClassName(className?: string) {
  return cn(
    "flex h-[26px] flex-1 items-center gap-1.5 border-0 bg-transparent px-1.5 text-left text-xs font-semibold uppercase tracking-wide text-muted",
    "hover:text-text-2",
    className,
  );
}

export function gitActionsClassName(visible?: boolean, className?: string) {
  return cn(
    "inline-flex gap-0.5 opacity-0 transition-opacity duration-[120ms]",
    "group-hover/head:opacity-100 group-focus-within/head:opacity-100",
    "group-hover/row:opacity-100 group-focus-within/row:opacity-100",
    visible && "opacity-100",
    className,
  );
}

export function gitIconButtonClassName(className?: string) {
  return cn(
    "grid size-[22px] place-items-center rounded-[5px] border-0 bg-transparent text-muted hover:bg-line-2 hover:text-text",
    className,
  );
}

export function gitRowClassName(opts?: { selected?: boolean; nested?: boolean }, className?: string) {
  return cn(
    "group/row flex h-[26px] items-center gap-1 rounded-md px-1.5 pl-[22px] hover:bg-[#131a33]",
    opts?.selected && selectedWithChildrenClassName,
    opts?.nested && "pl-9",
    className,
  );
}

export function gitRowOpenButtonClassName(selected?: boolean, className?: string) {
  return cn(
    "flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden border-0 bg-transparent p-0 text-left whitespace-nowrap text-text-2",
    selected && "text-text",
    className,
  );
}

export function gitFileNameClassName(className?: string) {
  return cn("shrink-0", className);
}

export function gitFolderClassName(className?: string) {
  return cn("min-w-0 truncate text-xs text-muted", className);
}

export function gitDirRowClassName(className?: string) {
  return cn("flex h-6 items-center gap-1.5 pl-[22px] pr-2 text-xs text-faint", className);
}

const FILE_ICON_TONE: Record<string, string> = {
  "t-java": "text-[#f89820]",
  "t-ts": "text-[#3b82f6]",
  "t-js": "text-[#facc15]",
  "t-py": "text-[#60a5fa]",
  "t-md": "text-[#a78bfa]",
  "t-json": "text-[#fbbf24]",
  "t-yml": "text-[#f472b6]",
  "t-xml": "text-[#fb923c]",
  "t-css": "text-[#38bdf8]",
  "t-sql": "text-[#34d399]",
  "t-sh": "text-[#4ade80]",
  "t-swift": "text-[#fb7185]",
  "t-git": "text-[#f87171]",
};

export function gitFileIconClassName(tone: string, className?: string) {
  return cn("grid w-3.5 shrink-0 place-items-center text-faint", FILE_ICON_TONE[tone], className);
}

const CODE_TONE: Record<string, string> = {
  M: "text-[#d7b46a]",
  A: "text-ok-ink",
  U: "text-ok-ink",
  D: "text-[#e07a7a]",
  R: "text-[#8fb4e8]",
  C: "text-[#8fb4e8]",
};

export function gitChangeCodeClassName(code: string, className?: string) {
  return cn("w-3.5 shrink-0 text-center font-mono text-xs font-semibold", CODE_TONE[code] ?? "text-muted", className);
}

export function gitCommitRowClassName(selected?: boolean, className?: string) {
  return cn(
    "flex w-full flex-col gap-0.5 rounded-md border-0 bg-transparent py-1.5 pr-2 pl-[22px] text-left text-text-2 hover:bg-[#131a33]",
    selected && selectedWithChildrenClassName,
    className,
  );
}

export function gitCommitSubjectClassName(className?: string) {
  return cn("truncate text-[12.5px]", className);
}

export function gitCommitMetaClassName(className?: string) {
  return cn("flex min-w-0 items-center gap-1.5 text-xs text-muted", className);
}

export function gitRefClassName(card?: boolean, className?: string) {
  return cn(
    "max-w-[110px] truncate rounded border px-1.5 text-xs whitespace-nowrap",
    card ? "border-[#33291a] bg-[#1c1810] text-you-ink" : "border-[#262b36] bg-[#1a1d24] text-[#9db4d8]",
    className,
  );
}

export function gitViewerHeadClassName(className?: string) {
  return cn("flex items-start gap-2.5 border-b border-line px-0.5 pb-2.5 pt-0.5", className);
}
