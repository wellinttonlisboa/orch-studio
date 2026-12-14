import { useMemo } from "react";
import { cn } from "../../../shared/lib/cn.ts";
import { selectedWithChildrenClassName } from "../../../shared/ui/ds/selected.ts";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { languageOf, type FileContent, type FileTree, type Project, type TreeNode } from "../../../domain/project.ts";
import type { GitFile, GitStatus } from "../../../domain/git.ts";
import { pendingCount } from "../../../domain/git.ts";
import { Empty, Markdown } from "../../components/common.tsx";
import { GitViewer } from "../../components/git.tsx";
import { Icon } from "../../icons.tsx";
import { href, navigate } from "../../router/index.ts";
import { highlightLines, languageFor } from "../../code.ts";
import { t } from "../../i18n/index.ts";
import { codeLineClassName, codeLineGutterClassName, codeViewerClassName } from "../../../shared/ui/ds/code-viewer.tsx";
import { FilesMobileTreeNode } from "./files-tree.tsx";
import type { FilesGitAt } from "./FilesDesktopLayout.tsx";

export type FilesMobileLayoutProps = {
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
  root: TreeNode;
  onRefresh: () => void;
  refreshing: boolean;
};

function ReadOnlyBanner() {
  return (
    <div
      className="flex gap-3 rounded-xl border border-line border-l-[3px] border-l-faint bg-panel px-3.5 py-3"
      role="status"
      data-testid="files-mobile-readonly-banner"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
        <DsIcon name="monitor" size={18} />
      </span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-semibold text-text">{t("ui.files.mobile.commit_on_desktop.title")}</div>
        <div className="mt-0.5 text-[12.5px] leading-snug text-muted">
          {t("ui.files.mobile.commit_on_desktop.text")}
        </div>
      </div>
    </div>
  );
}

function gitWorkingFiles(status: GitStatus): GitFile[] {
  const paths = new Set<string>();
  const out: GitFile[] = [];
  for (const f of [...status.staged, ...status.changed, ...status.untracked]) {
    if (paths.has(f.path)) continue;
    paths.add(f.path);
    out.push(f);
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

function GitChangeRow({ file, selected, onOpen }: { file: GitFile; selected: boolean; onOpen: () => void }) {
  const name = file.path.split("/").pop() ?? file.path;
  return (
    <button
      type="button"
      className={cn(
        "mobile-touch flex min-h-11 w-full items-center gap-2.5 border-b border-line/60 px-3 py-2 text-left last:border-b-0",
        selected && selectedWithChildrenClassName,
      )}
      onClick={onOpen}
    >
      <span className="font-mono text-xs font-bold text-you">{file.code}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-text-2">{file.path}</span>
      <span className="truncate text-[12px] text-muted max-[380px]:hidden">{name}</span>
      <Icon name="chevron" size={14} className="shrink-0 text-faint" />
    </button>
  );
}

function FileViewer({ file, lines }: { file: FileContent; lines: string[] }) {
  if (file.binary || file.tooLarge) {
    return (
      <p className="p-4 text-center text-[13px] text-faint">
        {file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")}
      </p>
    );
  }
  if (file.path.endsWith(".md")) {
    return (
      <div className="p-3">
        <Markdown text={file.text} />
      </div>
    );
  }
  return (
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
  );
}

function FilesTab({
  project,
  path,
  tree,
  file,
  filter,
  setFilter,
  open,
  toggle,
  root,
  onRefresh,
  refreshing,
}: Pick<
  FilesMobileLayoutProps,
  | "project"
  | "path"
  | "tree"
  | "file"
  | "filter"
  | "setFilter"
  | "open"
  | "toggle"
  | "root"
  | "onRefresh"
  | "refreshing"
>) {
  const lines = useMemo(
    () => (file && !file.binary && !file.tooLarge ? highlightLines(file.text, languageFor(file.path)) : []),
    [file],
  );

  return (
    <div className="flex flex-col gap-3" data-read-only="">
      <div className="flex items-center gap-2">
        {tree?.branch && (
          <p className="m-0 flex min-w-0 flex-1 items-center gap-2 text-[12px] text-muted">
            <Icon name="branch" size={12} />
            <span className="truncate font-mono">{tree.branch}</span>
          </p>
        )}
        <button
          type="button"
          className="mobile-touch grid size-11 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-panel text-text"
          onClick={() => void onRefresh()}
          aria-label={t("ui.refresh")}
          title={t("ui.refresh.the.file.list")}
        >
          <Icon name="refresh" size={16} className={refreshing ? "animate-spin" : undefined} />
        </button>
      </div>
      <FilterField
        value={filter}
        onValue={setFilter}
        placeholder={t("ui.search.or.filter")}
        label={t("ui.filter.files")}
        sections={[]}
        tokens={[]}
        onClear={() => setFilter("")}
      />
      {!tree ? (
        <p className="py-8 text-center text-[13px] text-faint">{t("ui.loading")}</p>
      ) : !root.children.length ? (
        <EmptyState icon="file" title={t("ui.files")} text={t("ui.pick.a.file")} />
      ) : (
        <div className="card-mobile-files-layout">
          <div className="card-mobile-files-tree" aria-label={t("ui.files")}>
            {root.children.map((n) => (
              <FilesMobileTreeNode
                key={n.path}
                node={n}
                depth={0}
                open={open}
                toggle={toggle}
                selected={path}
                onPick={(p) => navigate(href.files(project.id, p), true)}
              />
            ))}
          </div>
          <div className="card-mobile-files-viewer">
            {!file ? (
              <p className="p-4 text-center text-[13px] text-faint">{t("ui.pick.a.file")}</p>
            ) : (
              <>
                <p className="border-b border-line px-3 py-2 font-mono text-xs text-muted">
                  {file.path}
                  <span className="text-faint"> · {languageOf(file.path)}</span>
                </p>
                <FileViewer file={file} lines={lines} />
              </>
            )}
          </div>
        </div>
      )}
      {tree?.truncated && <p className="m-0 text-[12px] text-faint">{t("ui.list.truncated.filter.to.find.the")}</p>}
    </div>
  );
}

function GitTab({ project, git, status }: { project: Project; git: FilesGitAt | null; status: GitStatus | null }) {
  if (!status) {
    return <p className="py-8 text-center text-[13px] text-faint">{t("ui.loading")}</p>;
  }

  const files = gitWorkingFiles(status);
  const at = git ?? { change: null, commit: null };

  return (
    <div className="flex flex-col gap-3" data-read-only="" data-testid="files-mobile-git">
      <ReadOnlyBanner />
      <p className="m-0 flex items-center gap-2 text-[12px] text-muted">
        <Icon name="branch" size={12} />
        <span className="font-mono">{status.branch}</span>
        {status.upstream && (
          <span className="text-faint">
            ↑{status.ahead} ↓{status.behind}
          </span>
        )}
      </p>
      {!at.commit && (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">
          {files.length === 0 ? (
            <Empty icon="branch" title={t("ui.changes")} text={t("ui.files.up.to.date")} fill={false} />
          ) : (
            files.map((f) => (
              <GitChangeRow
                key={f.path}
                file={f}
                selected={at.change === f.path}
                onOpen={() => navigate(href.git(project.id, { change: f.path }), true)}
              />
            ))
          )}
        </div>
      )}
      {(at.change || at.commit) && (
        <div className="min-h-[200px] overflow-auto rounded-xl border border-line bg-panel p-3">
          <GitViewer pid={project.id} at={at} status={status} />
        </div>
      )}
    </div>
  );
}

export function FilesMobileLayout(props: FilesMobileLayoutProps) {
  const { project, path, git } = props;
  const tab = git ? "git" : "files";
  const pending = pendingCount(props.status);

  const onTab = (key: string) => {
    if (key === "git")
      navigate(
        href.git(project.id, {
          change: git?.change ?? undefined,
          commit: git?.commit ?? undefined,
        }),
        true,
      );
    else navigate(href.files(project.id, path ?? undefined), true);
  };

  return (
    <div className="files-mobile flex flex-col px-4 pb-24 pt-3 lg:hidden" data-testid="files-mobile">
      <SwipeTabs
        label={t("ui.files.and.git")}
        value={tab}
        onChange={onTab}
        stretch
        mobileShell
        items={[
          { key: "files", label: t("ui.files"), panel: <FilesTab {...props} project={project} path={path} /> },
          {
            key: "git",
            label: t("ui.files.changes.tab"),
            count: pending > 0 ? pending : undefined,
            tone: pending > 0 ? "agent" : undefined,
            panel: <GitTab project={project} git={git} status={props.status} />,
          },
        ]}
      />
    </div>
  );
}
