import { useEffect, useMemo, useState } from "react";
import { cardDir, type CardDetail } from "../../../domain/card.ts";
import { buildTree, languageOf, type FileContent, type FileTree, type TreeNode } from "../../../domain/project.ts";
import { Empty, Markdown } from "../../components/common.tsx";
import { useStudio } from "../../context.tsx";
import { highlightLines, languageFor } from "../../code.ts";
import { t } from "../../i18n/index.ts";
import { codeLineClassName, codeLineGutterClassName, codeViewerClassName } from "../../../shared/ui/ds/code-viewer.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";

function underCard(path: string, root: string) {
  return path === root || path.startsWith(`${root}/`);
}

function Node({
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
      </button>
      {isOpen &&
        node.children.map((c) => (
          <Node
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

export function CardFilesReadOnlyPanel({ pid, card }: { pid: string; card: CardDetail }) {
  const studio = useStudio();
  const prefix = cardDir(card);
  const [tree, setTree] = useState<FileTree | null>(null);
  const [path, setPath] = useState<string | null>(null);
  const [file, setFile] = useState<FileContent | null>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set([prefix]));

  useEffect(() => {
    void studio.api
      .tree(pid)
      .then(setTree)
      .catch(() => setTree(null));
  }, [pid, studio]);

  useEffect(() => {
    if (!path) {
      setFile(null);
      return;
    }
    void studio.api
      .file(pid, path)
      .then(setFile)
      .catch(() => setFile(null));
  }, [pid, path, studio]);

  const root = useMemo(() => {
    const files = (tree?.files ?? []).filter((f) => underCard(f, prefix));
    return buildTree(files, tree?.status ?? {});
  }, [tree, prefix]);

  const lines = useMemo(
    () => (file && !file.binary && !file.tooLarge ? highlightLines(file.text, languageFor(file.path)) : []),
    [file],
  );

  const toggle = (p: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });

  if (!tree) {
    return <p className="py-10 text-center text-[13px] text-faint">{t("ui.loading")}</p>;
  }

  if (!root.children.length) {
    return <Empty icon="file" title={t("ui.files")} text={t("ui.files.show.up.here.once.this")} fill={false} />;
  }

  return (
    <div className="card-mobile-files flex flex-col gap-3" data-read-only="">
      {tree.branch && (
        <p className="m-0 flex items-center gap-2 text-[12px] text-muted">
          <DsIcon name="branch" size={16} />
          <span className="font-mono">{tree.branch}</span>
          <span className="text-faint">· {languageOf(prefix)}</span>
        </p>
      )}
      <div className="card-mobile-files-layout">
        <div className="card-mobile-files-tree" aria-label={t("ui.files")}>
          {root.children.map((n) => (
            <Node key={n.path} node={n} depth={0} open={open} toggle={toggle} selected={path} onPick={setPath} />
          ))}
        </div>
        <div className="card-mobile-files-viewer">
          {!file ? (
            <p className="p-4 text-center text-[13px] text-faint">{t("ui.pick.a.file")}</p>
          ) : file.binary || file.tooLarge ? (
            <p className="p-4 text-center text-[13px] text-faint">
              {file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")}
            </p>
          ) : file.path.endsWith(".md") ? (
            <div className="p-3">
              <Markdown text={file.text} />
            </div>
          ) : (
            <div
              className={codeViewerClassName("card-mobile-files-code")}
              role="region"
              aria-label={t("ui.contents.of", { path: file.path })}
            >
              {lines.map((html, i) => (
                <div className={codeLineClassName()} key={i}>
                  <span className={codeLineGutterClassName()}>{i + 1}</span>
                  <span dangerouslySetInnerHTML={{ __html: html || " " }} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
