import { t as tr } from "../i18n/index.ts";
import { useEffect, useMemo, useState } from "react";
import { SearchInput } from "../components/search-input.tsx";
import { Segmented } from "../components/segmented.tsx";
import {
  buildTree,
  languageOf,
  type FileContent,
  type FileTree,
  type Project,
  type TreeNode,
} from "../../domain/project.ts";
import { Empty, Markdown } from "../components/common.tsx";
import { useStudio } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { href, navigate } from "../router/index.ts";
import { highlightLines, languageFor } from "../code.ts";
import { CODE_THEMES, prefs, usePrefs, type CodeTheme } from "../prefs.ts";
import { GitPanel, GitViewer } from "../components/git.tsx";
import { pendingCount, type GitStatus } from "../../domain/git.ts";

type GitAt = { change: string | null; commit: string | null };

export function FilesPage({ project, path, git }: { project: Project; path: string | null; git: GitAt | null }) {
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
  const markdown = file?.path.endsWith(".md") && preview;

  return (
    <div className="files">
      <aside className="tree" aria-label={tr("Arquivos")}>
        <div className="row" style={{ padding: "6px 8px 10px", gap: 8 }}>
          <span style={{ fontWeight: 600 }}>{project.name}</span>
          {tree?.branch && (
            <span className="faint row" style={{ gap: 4, fontSize: 12 }}>
              <Icon name="branch" size={12} />
              {tree.branch}
            </span>
          )}
          <button
            className="icon-btn spacer"
            onClick={async () => {
              setRefreshing(true);
              try {
                await Promise.all([loadTree(), loadGit()]);
              } finally {
                setRefreshing(false);
              }
            }}
            title={tr("Atualizar a lista de arquivos")}
            aria-label={tr("Atualizar")}
          >
            <Icon name="refresh" size={15} className={refreshing ? "spin" : undefined} />
          </button>
          <button
            className="icon-btn"
            onClick={() => studio.openInEditor(project.id)}
            title={tr("Abrir o projeto no editor")}
            aria-label={tr("Abrir o projeto no editor")}
          >
            <Icon name="editor" size={16} />
          </button>
        </div>
        <Segmented
          tabs
          className="aside-tabs"
          label={tr("Arquivos e Git")}
          value={git ? "git" : "files"}
          onChange={(v) =>
            navigate(v === "git" ? href.git(project.id) : href.files(project.id, path ?? undefined), true)
          }
          options={[
            { value: "files", icon: "nav-files", label: tr("Arquivos") },
            {
              value: "git",
              icon: "branch",
              label: tr("Git"),
              after: pendingCount(status) > 0 ? <span className="git-count">{pendingCount(status)}</span> : null,
            },
          ]}
        />
        {git ? (
          <GitPanel pid={project.id} status={status} reload={reloadGit} selected={git} />
        ) : (
          <>
            <SearchInput
              className="tree-filter"
              value={filter}
              onChange={setFilter}
              placeholder={tr("Filtrar arquivos…")}
            />
            {root.children.map((n) => (
              <Node
                key={n.path}
                node={n}
                depth={0}
                open={open}
                filter={!!filter}
                toggle={toggle}
                selected={path}
                onPick={(p) => navigate(href.files(project.id, p))}
              />
            ))}
            {tree?.truncated && (
              <div className="faint" style={{ fontSize: 12, padding: 8 }}>
                {tr("Lista cortada: filtre para achar o arquivo.")}
              </div>
            )}
          </>
        )}
      </aside>
      <section className="viewer">
        {git ? (
          <div style={{ padding: 18, overflow: "auto", height: "100%" }}>
            <GitViewer pid={project.id} at={git} status={status} />
          </div>
        ) : file ? (
          <>
            <div className="row" style={{ padding: "10px 18px", borderBottom: "1px solid var(--line)", gap: 10 }}>
              <span className="mono" style={{ fontSize: 12.5 }}>
                {file.path}
              </span>
              <span className="faint" style={{ fontSize: 12 }}>
                {languageOf(file.path)} · {(file.size / 1024).toFixed(1)} KB
              </span>
              {tree?.status[file.path] && <span className="chip you">{tree.status[file.path]}</span>}
              <div className="spacer row" style={{ gap: 6 }}>
                {file.path.endsWith(".md") && (
                  <Segmented
                    tabs
                    label={tr("Como mostrar")}
                    value={preview ? "read" : "code"}
                    onChange={(v) => setPreview(v === "read")}
                    options={[
                      { value: "read", icon: "read", label: tr("Leitura") },
                      { value: "code", icon: "code", label: tr("Código") },
                    ]}
                  />
                )}
                <select
                  className="select"
                  aria-label={tr("Tema do código")}
                  value={codeTheme}
                  onChange={(e) => prefs.setCodeTheme(e.target.value as CodeTheme)}
                >
                  {CODE_THEMES.map((th) => (
                    <option key={th.key} value={th.key}>
                      {th.label}
                    </option>
                  ))}
                </select>
                <button className="btn sm" onClick={() => navigator.clipboard?.writeText(file.path)}>
                  {tr("Copiar caminho")}
                </button>
                <button className="btn sm primary" onClick={() => studio.openInEditor(project.id, file.path)}>
                  <Icon name="editor" size={13} />
                  {tr("Abrir no editor")}
                </button>
              </div>
            </div>
            {file.binary || file.tooLarge ? (
              <Empty
                fill
                icon="files"
                title={file.binary ? tr("Arquivo binário") : tr("Arquivo grande demais para mostrar aqui")}
                action={
                  <button className="btn" onClick={() => studio.openInEditor(project.id, file.path)}>
                    {tr("Abrir no editor")}
                  </button>
                }
              />
            ) : markdown ? (
              <div style={{ padding: "18px 28px", overflow: "auto", maxWidth: 900 }}>
                <Markdown text={file.text} />
              </div>
            ) : (
              <div className="code" role="region" aria-label={tr("Conteúdo de {path}", { path: file.path })}>
                {lines.map((html, i) => (
                  <div className="code-line" key={i}>
                    <span className="n">{i + 1}</span>
                    <span dangerouslySetInnerHTML={{ __html: html || " " }} />
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <Empty
            fill
            icon="files"
            title={tr("Escolha um arquivo")}
            text={tr("O conteúdo aparece aqui; para editar, abra no seu editor.")}
          />
        )}
      </section>
    </div>
  );
}

export function Node({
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
  if (node.kind === "file") {
    return (
      <button
        className={`tree-row ${selected === node.path ? "on" : ""}`}
        style={pad}
        onClick={() => onPick(node.path)}
      >
        <Icon name="files" size={13} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{node.name}</span>
        {node.status && (
          <span className="you mono" style={{ marginLeft: "auto", fontSize: 11 }}>
            {node.status}
          </span>
        )}
      </button>
    );
  }
  return (
    <>
      <button className="tree-row" style={pad} onClick={() => toggle(node.path)} aria-expanded={expanded}>
        <Icon name={expanded ? "down" : "chevron"} size={12} />
        {node.name}
        {node.status && (
          <span className="you" style={{ marginLeft: "auto", fontSize: 11 }}>
            {node.status}
          </span>
        )}
      </button>
      {expanded &&
        node.children.map((c) => (
          <Node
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

export function ancestors(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"));
}
