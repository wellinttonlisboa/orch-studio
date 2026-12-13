import { SearchInput } from "../../components/search-input.tsx";
import { Segmented } from "../../components/segmented.tsx";
import { languageOf, type FileContent, type FileTree, type Project, type TreeNode } from "../../../domain/project.ts";
import { Empty, Markdown } from "../../components/common.tsx";
import { Icon } from "../../icons.tsx";
import { href, navigate } from "../../router/index.ts";
import { CODE_THEMES, prefs, type CodeTheme } from "../../prefs.ts";
import { GitPanel, GitViewer } from "../../components/git.tsx";
import { pendingCount, type GitStatus } from "../../../domain/git.ts";
import { t } from "../../i18n/index.ts";
import { FilesTreeNode } from "./files-tree.tsx";

export type FilesGitAt = { change: string | null; commit: string | null };

export type FilesDesktopLayoutProps = {
  project: Project;
  path: string | null;
  git: FilesGitAt | null;
  status: GitStatus | null;
  tree: FileTree | null;
  file: FileContent | null;
  filter: string;
  setFilter: (v: string) => void;
  open: Set<string>;
  toggle: (p: string) => void;
  preview: boolean;
  setPreview: (v: boolean) => void;
  lines: string[];
  codeTheme: CodeTheme;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenEditor: (path?: string) => void;
  reloadGit: (next?: GitStatus) => void;
  root: TreeNode;
};

export function FilesDesktopLayout({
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
  preview,
  setPreview,
  lines,
  codeTheme,
  refreshing,
  onRefresh,
  onOpenEditor,
  reloadGit,
  root,
}: FilesDesktopLayoutProps) {
  const markdown = file?.path.endsWith(".md") && preview;

  return (
    <div className="files hidden lg:grid">
      <aside className="tree" aria-label={t("ui.files")}>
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
            onClick={() => void onRefresh()}
            title={t("ui.refresh.the.file.list")}
            aria-label={t("ui.refresh")}
          >
            <Icon name="refresh" size={15} className={refreshing ? "spin" : undefined} />
          </button>
          <button
            className="icon-btn"
            onClick={() => onOpenEditor()}
            title={t("ui.open.project.in.editor")}
            aria-label={t("ui.open.project.in.editor")}
          >
            <Icon name="editor" size={16} />
          </button>
        </div>
        <Segmented
          tabs
          className="aside-tabs"
          label={t("ui.files.and.git")}
          value={git ? "git" : "files"}
          onChange={(v) =>
            navigate(v === "git" ? href.git(project.id) : href.files(project.id, path ?? undefined), true)
          }
          options={[
            { value: "files", icon: "nav-files", label: t("ui.files") },
            {
              value: "git",
              icon: "branch",
              label: t("ui.git"),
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
              placeholder={t("ui.filter.files.2")}
            />
            {root.children.map((n) => (
              <FilesTreeNode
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
                {t("ui.list.truncated.filter.to.find.the")}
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
                    label={t("ui.how.to.show")}
                    value={preview ? "read" : "code"}
                    onChange={(v) => setPreview(v === "read")}
                    options={[
                      { value: "read", icon: "read", label: t("ui.reading") },
                      { value: "code", icon: "code", label: t("ui.code") },
                    ]}
                  />
                )}
                <select
                  className="select"
                  aria-label={t("ui.code.theme")}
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
                  {t("ui.copy.path")}
                </button>
                <button className="btn sm primary" onClick={() => onOpenEditor(file.path)}>
                  <Icon name="editor" size={13} />
                  {t("ui.open.in.editor")}
                </button>
              </div>
            </div>
            {file.binary || file.tooLarge ? (
              <Empty
                fill
                icon="files"
                title={file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")}
                action={
                  <button className="btn" onClick={() => onOpenEditor(file.path)}>
                    {t("ui.open.in.editor")}
                  </button>
                }
              />
            ) : markdown ? (
              <div style={{ padding: "18px 28px", overflow: "auto", maxWidth: 900 }}>
                <Markdown text={file.text} />
              </div>
            ) : (
              <div className="code" role="region" aria-label={t("ui.contents.of", { path: file.path })}>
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
          <Empty fill icon="files" title={t("ui.pick.a.file")} text={t("ui.content.shows.here.to.edit.open")} />
        )}
      </section>
    </div>
  );
}
