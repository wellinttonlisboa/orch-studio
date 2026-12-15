import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { buildPaletteItems, type PaletteAction, type PaletteItem } from "../../../domain/command-palette.ts";
import type { Project } from "../../../domain/project.ts";
import { commandPaletteSearchQueryOptions } from "../../../infrastructure/query/options.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Kbd } from "../../../shared/ui/ds/kbd.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { cn } from "../../../shared/lib/cn.ts";
import { useAttention, useBoard, useProjects, useSessionVersion, useStudio } from "../../context.tsx";
import { useViewportTier } from "../../shell/viewport.ts";
import { startNew, useWorkBlock } from "../new-menu.tsx";
import { t } from "../../i18n/index.ts";
import { navigate } from "../../router/index.ts";

function runItem(
  item: PaletteItem,
  ctx: {
    pid: string | null;
    studio: ReturnType<typeof useStudio>;
    onClose: () => void;
    onSettings: () => void;
  },
): void {
  if (item.lock) return;
  if (item.href) {
    navigate(item.href);
    ctx.onClose();
    return;
  }
  const action = item.action as PaletteAction | undefined;
  if (!action) return;
  switch (action) {
    case "settings":
      ctx.onClose();
      ctx.onSettings();
      break;
    case "new-card":
      if (ctx.pid) {
        ctx.onClose();
        startNew(ctx.pid, "card");
      }
      break;
    case "new-session":
      if (ctx.pid) {
        ctx.onClose();
        startNew(ctx.pid, "session");
      }
      break;
    case "editor":
      if (ctx.pid) {
        void ctx.studio.openInEditor(ctx.pid);
        ctx.onClose();
      }
      break;
    case "open-projects":
      navigate("/?open=1");
      ctx.onClose();
      break;
    default:
      break;
  }
}

function PaletteRow({
  item,
  active,
  touch,
  onPick,
  onHover,
}: {
  item: PaletteItem;
  active: boolean;
  touch?: boolean;
  onPick: () => void;
  onHover: () => void;
}) {
  const tone = item.tone ? STATUS_TONE[item.tone] : null;
  const locked = Boolean(item.lock);
  const hint = locked ? item.lock : item.hint;
  const hintClass = locked ? "text-you-ink" : tone ? "" : "text-faint";
  return (
    <div role="presentation">
      <button
        type="button"
        role="option"
        aria-selected={active}
        aria-disabled={locked || undefined}
        className={cn("cmd-pal-row", active && "cmd-pal-row-on", touch && "mobile-touch cmd-pal-row-touch")}
        style={{ opacity: locked ? 0.6 : 1 }}
        onMouseEnter={onHover}
        onClick={onPick}
      >
        <span
          className="cmd-pal-row-icon"
          style={
            tone ? { color: tone.ink, background: tone.bg } : { color: "var(--color-muted)", background: "transparent" }
          }
        >
          <DsIcon name={locked ? "lock" : item.icon} size={16} />
        </span>
        <span className="cmd-pal-row-label">{item.label}</span>
        {hint ? (
          <span className={`cmd-pal-row-hint ${hintClass}`} data-mono={item.monoHint ? true : undefined}>
            {hint}
          </span>
        ) : (
          <span />
        )}
      </button>
    </div>
  );
}

function CommandPaletteBody({
  mobile,
  version,
  query,
  setQuery,
  inputRef,
  showError,
  showLoading,
  searching,
  items,
  index,
  setIndex,
  onKeyDown,
  pick,
  searchQ,
}: {
  mobile: boolean;
  version: string;
  query: string;
  setQuery: (q: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  showError: boolean;
  showLoading: boolean;
  searching: boolean;
  items: PaletteItem[];
  index: number;
  setIndex: (n: number | ((i: number) => number)) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  pick: (item: PaletteItem) => void;
  searchQ: { refetch: () => unknown };
}) {
  let lastGroup = "";

  const list = (
    <div className="cmd-pal-list" role="listbox">
      {showLoading && items.length === 0 && <div className="cmd-pal-empty">{t("ui.searching.2")}</div>}
      {searching && !showLoading && items.length === 0 && !showError && (
        <div className="cmd-pal-empty">
          <p>{t("ui.nothing.found.for", { q: query.trim() })}</p>
          <p className="cmd-pal-empty-sub">{t("ui.search.by.card.number.file.or")}</p>
        </div>
      )}
      {items.map((item, i) => {
        const head = item.group !== lastGroup;
        lastGroup = item.group;
        return (
          <div key={item.id}>
            {head && (
              <div className={`cmd-pal-group ${item.groupTone === "you" ? "cmd-pal-group-you" : ""}`}>{item.group}</div>
            )}
            <PaletteRow
              item={item}
              active={i === index}
              touch={mobile}
              onPick={() => pick(item)}
              onHover={() => setIndex(i)}
            />
          </div>
        );
      })}
    </div>
  );

  const inner = (
    <>
      <div className="cmd-pal-head">
        <DsIcon name="search" size={20} className="text-muted shrink-0" />
        <input
          ref={inputRef}
          className="cmd-pal-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("ui.search.card.file.project.or.action")}
          aria-label={t("ui.search")}
          autoComplete="off"
          spellCheck={false}
        />
        {!mobile && <Kbd>{t("ui.esc")}</Kbd>}
      </div>

      {showError && (
        <Banner
          tone="bad"
          icon="alert"
          className="mx-3 my-2"
          actions={
            <Button
              type="button"
              variant="neutral"
              size={36}
              className={mobile ? "mobile-touch min-h-11" : undefined}
              onClick={() => void searchQ.refetch()}
            >
              {t("ui.try.again")}
            </Button>
          }
        >
          {t("ui.could.not.search.right.now.try")}
        </Banner>
      )}

      {list}

      <div className={cn("cmd-pal-foot", mobile && "cmd-pal-foot-mobile")}>
        <span>
          <Kbd>↑↓</Kbd> {t("ui.move")}
        </span>
        <span>
          <Kbd>↵</Kbd> {t("ui.open.2")}
        </span>
        {!mobile && (
          <span>
            <Kbd>{t("ui.esc")}</Kbd> {t("ui.close.3")}
          </span>
        )}
        <span className="ml-auto font-mono text-faint">orch {version}</span>
      </div>
    </>
  );

  if (mobile) {
    return (
      <div className="cmd-pal-sheet flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown} data-testid="cmd-pal-sheet">
        {inner}
      </div>
    );
  }

  return (
    <div className="cmd-pal-dialog" role="dialog" aria-label={t("ui.command.palette")} onKeyDown={onKeyDown}>
      {inner}
    </div>
  );
}

export function CommandPaletteDialog({
  project,
  onClose,
  onSettings,
}: {
  project: Project | null;
  onClose: () => void;
  onSettings: () => void;
}) {
  const studio = useStudio();
  const projects = useProjects();
  const attention = useAttention();
  const { board } = useBoard(project?.id);
  const workBlock = useWorkBlock(project?.id ?? null);
  const version = useSessionVersion();
  const tier = useViewportTier();
  const mobile = tier !== "desktop";
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const pid = project?.id ?? null;

  const searchQ = useQuery({
    ...commandPaletteSearchQueryOptions(studio.api, pid, query),
  });

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setIndex(0);
  }, [query, searchQ.dataUpdatedAt]);

  const items = useMemo(
    () =>
      buildPaletteItems({
        project,
        projects,
        board,
        attention: attention.items,
        workBlock,
        query,
        searchRows: searchQ.data?.items ?? [],
        tr: t,
      }),
    [project, projects, board, attention.items, workBlock, query, searchQ.data?.items],
  );

  const pick = (item: PaletteItem) => runItem(item, { pid, studio, onClose, onSettings });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, Math.max(0, items.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const cur = items[index];
      if (cur) pick(cur);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  const searching = query.trim().length > 0;
  const showError = searching && searchQ.isError;
  const showLoading = searching && searchQ.isFetching && !searchQ.data;

  const bodyProps = {
    mobile,
    version,
    query,
    setQuery,
    inputRef,
    showError,
    showLoading,
    searching,
    items,
    index,
    setIndex,
    onKeyDown,
    pick,
    searchQ,
  };

  if (mobile) {
    return (
      <Sheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={t("ui.command.palette")}
        icon={<DsIcon name="search" size={20} />}
        fullScreen
        className="cmd-pal-sheet-shell bg-panel-2"
      >
        <CommandPaletteBody {...bodyProps} />
      </Sheet>
    );
  }

  return (
    <div
      className="cmd-pal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <CommandPaletteBody {...bodyProps} />
    </div>
  );
}
