import type { TreeNode } from "../../../domain/project.ts";
import { cn } from "../../../shared/lib/cn.ts";
import { selectedWithChildrenClassName } from "../../../shared/ui/ds/selected.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";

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
      "flex h-[30px] w-full items-center gap-1.5 rounded-md border-0 bg-transparent px-2 text-left text-[12.5px] text-text-2",
      on ? selectedWithChildrenClassName : "hover:bg-panel-2",
    );
  if (node.kind === "file") {
    return (
      <button className={rowClass(selected === node.path)} style={pad} onClick={() => onPick(node.path)}>
        <DsIcon name="file" size={16} />
        <span className="min-w-0 truncate">{node.name}</span>
        {node.status && <span className="ml-auto font-mono text-xs font-bold text-you">{node.status}</span>}
      </button>
    );
  }
  return (
    <>
      <button className={rowClass(false)} style={pad} onClick={() => toggle(node.path)} aria-expanded={expanded}>
        <DsIcon name={expanded ? "chevdown" : "chev"} size={16} />
        {node.name}
        {node.status && <span className="ml-auto text-xs text-you-ink">{node.status}</span>}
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
        <span className="truncate font-mono text-[12px]">{node.name}</span>
        {node.status && <span className="ml-auto font-mono text-xs text-you">{node.status}</span>}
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
        <span className="truncate text-[12.5px] font-semibold text-text-2">{node.name}</span>
        {node.status && <span className="ml-auto text-xs text-you">{node.status}</span>}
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
