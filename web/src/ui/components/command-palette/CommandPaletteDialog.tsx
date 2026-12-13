import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { buildPaletteItems, type PaletteAction, type PaletteItem } from "../../../domain/command-palette.ts";
import type { Project } from "../../../domain/project.ts";
import { commandPaletteSearchQueryOptions } from "../../../infrastructure/query/options.ts";
import { Kbd } from "../../../shared/ui/ds/kbd.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useAttention, useBoard, useProjects, useSessionVersion, useStudio } from "../../context.tsx";
import { startNew, useWorkBlock } from "../new-menu.tsx";
import { t as tr } from "../../i18n/index.ts";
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
  onPick,
  onHover,
}: {
  item: PaletteItem;
  active: boolean;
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
        className={`cmd-pal-row ${active ? "cmd-pal-row-on" : ""}`}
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
          <DsIcon name={locked ? "lock" : item.icon} size={15} />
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
        tr,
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

  let lastGroup = "";
  const searching = query.trim().length > 0;
  const showError = searching && searchQ.isError;
  const showLoading = searching && searchQ.isFetching && !searchQ.data;

  return (
    <div
      className="cmd-pal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-pal-dialog" role="dialog" aria-label={tr("Paleta de comandos")} onKeyDown={onKeyDown}>
        <div className="cmd-pal-head">
          <DsIcon name="search" size={18} className="text-muted shrink-0" />
          <input
            ref={inputRef}
            className="cmd-pal-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("Buscar card, arquivo, projeto ou ação…")}
            aria-label={tr("Buscar")}
            autoComplete="off"
            spellCheck={false}
          />
          <Kbd>{tr("esc")}</Kbd>
        </div>

        {showError && (
          <div className="cmd-pal-error" role="alert">
            <DsIcon name="alert" size={16} className="text-bad-ink shrink-0" />
            <span className="min-w-0 flex-1 text-[13px]">{tr("Não foi possível buscar agora. Tente de novo.")}</span>
            <button type="button" className="cmd-pal-retry" onClick={() => void searchQ.refetch()}>
              {tr("Tentar de novo")}
            </button>
          </div>
        )}

        <div className="cmd-pal-list" role="listbox">
          {showLoading && items.length === 0 && <div className="cmd-pal-empty">{tr("Buscando…")}</div>}
          {searching && !showLoading && items.length === 0 && !showError && (
            <div className="cmd-pal-empty">
              <p>{tr("Nada encontrado para “{q}”.", { q: query.trim() })}</p>
              <p className="cmd-pal-empty-sub">{tr("Busque pelo número do card, um arquivo ou uma ação.")}</p>
            </div>
          )}
          {items.map((item, i) => {
            const head = item.group !== lastGroup;
            lastGroup = item.group;
            return (
              <div key={item.id}>
                {head && (
                  <div className={`cmd-pal-group ${item.groupTone === "you" ? "cmd-pal-group-you" : ""}`}>
                    {item.group}
                  </div>
                )}
                <PaletteRow item={item} active={i === index} onPick={() => pick(item)} onHover={() => setIndex(i)} />
              </div>
            );
          })}
        </div>

        <div className="cmd-pal-foot">
          <span>
            <Kbd>↑↓</Kbd> {tr("mover")}
          </span>
          <span>
            <Kbd>↵</Kbd> {tr("abrir")}
          </span>
          <span>
            <Kbd>{tr("esc")}</Kbd> {tr("fechar")}
          </span>
          <span className="ml-auto font-mono text-faint">orch {version}</span>
        </div>
      </div>
    </div>
  );
}
