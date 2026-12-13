import { useEffect, useMemo, useState } from "react";
import { buildTree, type FileContent, type FileTree, type Project } from "../../domain/project.ts";
import { highlightLines, languageFor } from "../code.ts";
import { useStudio } from "../context.tsx";
import { usePrefs } from "../prefs.ts";
import type { GitStatus } from "../../domain/git.ts";
import { FilesDesktopLayout, type FilesGitAt } from "./files/FilesDesktopLayout.tsx";
import { FilesMobileLayout } from "./files/FilesMobileLayout.tsx";
import { ancestors } from "./files/files-tree.tsx";

export type { FilesGitAt };
export { ancestors, Node } from "./files/files-tree.tsx";

export function FilesPage({ project, path, git }: { project: Project; path: string | null; git: FilesGitAt | null }) {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const studio = useStudio();
  const [tree, setTree] = useState<FileTree | null>(null);
  const [file, setFile] = useState<FileContent | null>(null);
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set(path ? ancestors(path) : ["specs"]));
  const [preview, setPreview] = useState(true);
  const { codeTheme } = usePrefs();
  const lines = useMemo(
    () => (file && !file.binary && !file.tooLarge ? highlightLines(file.text, languageFor(file.path)) : []),
    [file],
  );

  const loadTree = () =>
    studio.api
      .tree(project.id)
      .then(setTree)
      .catch(() => setTree(null));
  const loadGit = () =>
    studio.api
      .git(project.id)
      .then(setStatus)
      .catch(() => setStatus(null));
  const reloadGit = (next?: GitStatus) => {
    if (next) setStatus(next);
    else void loadGit();
    void loadTree();
  };
  const refreshAll = async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadTree(), loadGit()]);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadTree();
    void loadGit();
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => studio.watch(project.id, null), [project.id, studio]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!path) {
      setFile(null);
      return;
    }
    studio.api
      .file(project.id, path)
      .then(setFile)
      .catch(() => setFile(null));
    setOpen((o) => new Set([...o, ...ancestors(path)]));
  }, [project.id, path, studio]);

  const root = useMemo(() => {
    const files = tree?.files ?? [];
    const q = filter.trim().toLowerCase();
    return buildTree(q ? files.filter((f) => f.toLowerCase().includes(q)) : files, tree?.status ?? {});
  }, [tree, filter]);

  const toggle = (p: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });

  const shared = {
    project,
    path,
    git,
    status,
    tree,
    file,
    filter,
    setFilter,
    open,
    toggle,
    root,
    refreshing,
    onRefresh: refreshAll,
  };

  return (
    <>
      <FilesMobileLayout {...shared} />
      <FilesDesktopLayout
        {...shared}
        preview={preview}
        setPreview={setPreview}
        lines={lines}
        codeTheme={codeTheme}
        onOpenEditor={(filePath) => studio.openInEditor(project.id, filePath)}
        reloadGit={reloadGit}
      />
    </>
  );
}
