import { SearchInput } from "../../components/search-input.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { languageOf, type FileContent, type FileTree, type Project, type TreeNode } from "../../../domain/project.ts";
import { Empty, Markdown } from "../../components/common.tsx";
import { href, navigate } from "../../router/index.ts";
import { CODE_THEMES, prefs, type CodeTheme } from "../../prefs.ts";
import { GitPanel, GitViewer } from "../../components/git.tsx";
import { pendingCount, type GitStatus } from "../../../domain/git.ts";
import { t } from "../../i18n/index.ts";
import { FilesTreeNode } from "./files-tree.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { selectClassName } from "../../../shared/ui/ds/choice.tsx";
import { codeLineClassName, codeLineGutterClassName, codeViewerClassName } from "../../../shared/ui/ds/code-viewer.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";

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
  const pending = pendingCount(status);

  return (
    <div className="hidden h-full min-h-0 lg:grid lg:grid-cols-[290px_minmax(0,1fr)]" data-testid="files-desktop">
      <aside
        className="flex min-h-0 flex-col overflow-auto border-r border-line bg-rail/80 pb-10 pt-2"
        aria-label={t("ui.files")}
      >
        <div className="flex min-h-[52px] items-center gap-2 border-b border-line px-3 pb-2">
          <SegGroup<"files" | "git">
            tabRole
            className="mb-0 min-w-0 flex-1 [&_button]:flex-1"
            label={t("ui.files.and.git")}
            value={git ? "git" : "files"}
            onChange={(v) =>
              navigate(v === "git" ? href.git(project.id) : href.files(project.id, path ?? undefined), true)
            }
            items={[
              { k: "files", icon: <DsIcon name="tree" size={16} />, label: t("ui.files") },
              {
                k: "git",
                icon: <DsIcon name="branch" size={16} />,
                label: t("ui.git"),
                count: pending > 0 ? pending : undefined,
              },
            ]}
          />
          <IconButton
            icon="refresh"
            label={t("ui.refresh")}
            size={32}
            title={t("ui.refresh.the.file.list")}
            onClick={() => void onRefresh()}
            className={refreshing ? "[&_svg]:animate-spin" : undefined}
          />
          <IconButton icon="code" label={t("ui.open.project.in.editor")} size={32} onClick={() => onOpenEditor()} />
        </div>
        <div className="flex items-center gap-2 px-3 py-2 text-xs">
          <span className="font-semibold text-text">{project.name}</span>
          {tree?.branch && (
            <span className="flex min-w-0 items-center gap-1 text-faint">
              <DsIcon name="branch" size={16} />
              <span className="truncate font-mono">{tree.branch}</span>
            </span>
          )}
        </div>
        {git ? (
          <GitPanel pid={project.id} status={status} reload={reloadGit} selected={git} />
        ) : (
          <>
            <div className="border-b border-line px-2.5 py-2.5">
              <SearchInput value={filter} onChange={setFilter} placeholder={t("ui.filter.files.2")} />
            </div>
            <div className="flex flex-col px-1.5 pt-1 text-[13px]">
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
            </div>
            {tree?.truncated && (
              <p className="px-3 py-2 text-xs text-faint">{t("ui.list.truncated.filter.to.find.the")}</p>
            )}
          </>
        )}
      </aside>
      <section className="flex min-h-0 min-w-0 flex-col">
        {git ? (
          <div className="h-full overflow-auto p-[18px]">
            <GitViewer pid={project.id} at={git} status={status} />
          </div>
        ) : file ? (
          <>
            <div className="flex min-h-[52px] flex-wrap items-center gap-2 border-b border-line px-[18px] py-2">
              <DsIcon name="file" size={16} className="shrink-0 text-muted" />
              <span className="min-w-0 truncate font-mono text-[12.5px]">{file.path}</span>
              <span className="text-xs text-faint">
                {languageOf(file.path)} · {(file.size / 1024).toFixed(1)} KB
              </span>
              {tree?.status[file.path] && (
                <span className="rounded-md border border-you/40 bg-you/10 px-1.5 py-0.5 text-xs font-semibold text-you-ink">
                  {tree.status[file.path]}
                </span>
              )}
              <span className="flex-1" />
              {file.path.endsWith(".md") && (
                <SegGroup<"read" | "code">
                  tabRole
                  label={t("ui.how.to.show")}
                  value={preview ? "read" : "code"}
                  onChange={(v) => setPreview(v === "read")}
                  items={[
                    { k: "read", icon: <DsIcon name="filetext" size={16} />, label: t("ui.reading") },
                    { k: "code", icon: <DsIcon name="code" size={16} />, label: t("ui.code") },
                  ]}
                />
              )}
              <select
                className={selectClassName("h-9 border-line-2")}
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
              <Button variant="neutral" size={32} onClick={() => navigator.clipboard?.writeText(file.path)}>
                {t("ui.copy.path")}
              </Button>
              <Button variant="neutral" size={32} icon="code" onClick={() => onOpenEditor(file.path)}>
                {t("ui.open.in.editor")}
              </Button>
            </div>
            {file.binary || file.tooLarge ? (
              <Empty
                fill
                icon="file"
                title={file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")}
                action={
                  <Button variant="primary" size={36} onClick={() => onOpenEditor(file.path)}>
                    {t("ui.open.in.editor")}
                  </Button>
                }
              />
            ) : markdown ? (
              <div className="max-w-[900px] overflow-auto px-7 py-[18px]">
                <Markdown text={file.text} />
              </div>
            ) : (
              <div
                className={codeViewerClassName("min-h-0")}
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
          </>
        ) : (
          <Empty fill icon="file" title={t("ui.pick.a.file")} text={t("ui.content.shows.here.to.edit.open")} />
        )}
      </section>
    </div>
  );
}
