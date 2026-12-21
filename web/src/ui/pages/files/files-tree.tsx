import type { TreeNode } from "../../../domain/project.ts";
import { cn } from "../../../shared/lib/cn.ts";
import { selectedWithChildrenClassName } from "../../../shared/ui/ds/selected.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { t } from "../../i18n/index.ts";

/** Git status letters on an explorer row (M, A, MM, …). */
export function FileStatusChip({ code, selected }: { code: string; selected?: boolean }) {
  const label = code.replace(/\s/g, "").slice(0, 2) || code.trim();
  if (!label) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-md px-1.5 font-mono text-xs font-bold",
        selected ? "bg-white/20 text-white" : "bg-you/15 text-you",
      )}
    >
      {label}
    </span>
  );
}

function folderChanged(node: TreeNode): boolean {
  return node.kind === "dir" && !!node.status;
}

export function ancestors(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"));
}

/** Desktop file tree row (legacy explorer). */
export function FilesTreeNode({
  node,
  depth,
  open,
  filter,
  toggle,
  selected,
  onPick,
}: {
  node: TreeNode;
  depth: number;
  open: Set<string>;
  filter: boolean;
  toggle: (p: string) => void;
  selected: string | null;
  onPick: (p: string) => void;
}) {
  const expanded = filter || open.has(node.path);
  const pad = { paddingLeft: 8 + depth * 14 };
  const rowClass = (on: boolean) =>
    cn(
      "flex h-9 w-full items-center gap-2 rounded-[10px] border-0 bg-transparent px-2.5 text-left text-sm text-text-2",
      on ? selectedWithChildrenClassName : "hover:bg-panel-2",
    );
  if (node.kind === "file") {
    const on = selected === node.path;
    return (
      <button type="button" className={rowClass(on)} style={pad} onClick={() => onPick(node.path)}>
        <span className="w-4 shrink-0" aria-hidden />
        <DsIcon name="file" size={16} className="shrink-0 text-muted" />
        <span className="min-w-0 truncate">{node.name}</span>
        <span className="min-w-2 flex-1" />
        {node.status && <FileStatusChip code={node.status} selected={on} />}
      </button>
    );
  }
  return (
    <>
      <button
        type="button"
        className={rowClass(false)}
        style={pad}
        onClick={() => toggle(node.path)}
        aria-expanded={expanded}
      >
        <DsIcon name={expanded ? "chevdown" : "chev"} size={16} className="shrink-0 text-muted" />
        <DsIcon name="folder" size={16} className="shrink-0 text-muted" />
        <span className="min-w-0 truncate">{node.name}</span>
        <span className="min-w-2 flex-1" />
        {folderChanged(node) && (
          <span className="size-2 shrink-0 rounded-full bg-you" aria-label={t("ui.sessions.legend.changed.folder")} />
        )}
      </button>
      {expanded &&
        node.children.map((c) => (
          <FilesTreeNode
            key={c.path}
            node={c}
            depth={depth + 1}
            open={open}
            filter={filter}
            toggle={toggle}
            selected={selected}
            onPick={onPick}
          />
        ))}
    </>
  );
}

/** Mobile file tree row (touch targets, Tailwind card-mobile styles). */
/** @deprecated Use FilesTreeNode; kept for Sessions sidebar import. */
export { FilesTreeNode as Node };

export function FilesMobileTreeNode({
  node,
  depth,
  open,
  toggle,
  selected,
  onPick,
}: {
  node: TreeNode;
  depth: number;
  open: Set<string>;
  toggle: (p: string) => void;
  selected: string | null;
  onPick: (p: string) => void;
}) {
  const pad = depth * 14 + 8;
  if (node.kind === "file") {
    return (
      <button
        type="button"
        className={`card-mobile-file-row mobile-touch ${selected === node.path ? "card-mobile-file-row--on" : ""}`}
        style={{ paddingLeft: pad }}
        onClick={() => onPick(node.path)}
      >
        <DsIcon name="file" size={16} />
        <span className="min-w-0 truncate font-mono text-[12px]">{node.name}</span>
        <span className="min-w-2 flex-1" />
        {node.status && <FileStatusChip code={node.status} selected={selected === node.path} />}
      </button>
    );
  }
  const isOpen = open.has(node.path) || depth === 0;
  return (
    <div>
      <button
        type="button"
        className="card-mobile-file-row mobile-touch"
        style={{ paddingLeft: pad }}
        onClick={() => toggle(node.path)}
      >
        <DsIcon name={isOpen ? "chevdown" : "chev"} size={16} />
        <span className="min-w-0 truncate text-[12.5px] font-semibold text-text-2">{node.name}</span>
        <span className="min-w-2 flex-1" />
        {folderChanged(node) && (
          <span className="size-2 shrink-0 rounded-full bg-you" aria-label={t("ui.sessions.legend.changed.folder")} />
        )}
      </button>
      {isOpen &&
        node.children.map((c) => (
          <FilesMobileTreeNode
            key={c.path}
            node={c}
            depth={depth + 1}
            open={open}
            toggle={toggle}
            selected={selected}
            onPick={onPick}
          />
        ))}
    </div>
  );
}
