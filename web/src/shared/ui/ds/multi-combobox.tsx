import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { DsIcon, type DsIconName } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";
import { IconButton } from "./icon-button.tsx";
import { PopoverContent, PopoverRoot, PopoverTrigger } from "./popover.tsx";
import { selectedClassName } from "./selected.ts";

export type ComboOption = {
  value: string;
  label: string;
  /** Second line (a path, a project) and also matched by the search. */
  hint?: string;
  /** Options of one group show under its header, in the order they come. */
  group?: string;
  count?: number;
};

type Row = { kind: "header"; key: string; label: string } | { kind: "option"; key: string; option: ComboOption };

/** Height of every row of the list: a fixed height lets the list draw only the rows in view. */
export const COMBO_ROW = 36;
const VIEWPORT = 320;
const OVERSCAN = 6;
const RECENT_MAX = 5;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function readRecent(key?: string): string[] {
  if (!key) return [];
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(`orch.combo.recent.${key}`) ?? "[]");
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeRecent(key: string | undefined, value: string) {
  if (!key) return;
  const next = [value, ...readRecent(key).filter((v) => v !== value)].slice(0, RECENT_MAX);
  try {
    globalThis.localStorage?.setItem(`orch.combo.recent.${key}`, JSON.stringify(next));
  } catch {
    // private mode: no recents
  }
}

/** The rows the list shows: recent picks first (with no search), then every match, under its group header. */
export function comboRows(options: ComboOption[], query: string, recent: string[], allLabel: string): Row[] {
  const q = norm(query.trim());
  const matches = q ? options.filter((o) => norm(`${o.label} ${o.hint ?? ""} ${o.value}`).includes(q)) : options;
  const rows: Row[] = [];
  const recentOptions = q
    ? []
    : recent.map((v) => options.find((o) => o.value === v)).filter((o): o is ComboOption => Boolean(o));
  if (recentOptions.length) {
    rows.push({ kind: "header", key: "h:recent", label: t("ui.recent") });
    for (const o of recentOptions) rows.push({ kind: "option", key: `r:${o.value}`, option: o });
  }
  const grouped = matches.some((o) => o.group);
  if (!grouped && recentOptions.length && matches.length) rows.push({ kind: "header", key: "h:all", label: allLabel });
  let group: string | undefined;
  for (const o of matches) {
    if (grouped && o.group !== group) {
      group = o.group;
      rows.push({ kind: "header", key: `h:g:${group ?? ""}`, label: group ?? "" });
    }
    rows.push({ kind: "option", key: `o:${o.value}`, option: o });
  }
  return rows;
}

export type MultiComboboxProps = {
  /** Name of the filter: the trigger's and the list's accessible name. */
  label: string;
  /** Trigger text with nothing chosen, as "All projects". */
  placeholder: string;
  searchPlaceholder: string;
  options: ComboOption[];
  selected: string[];
  onChange: (values: string[]) => void;
  icon?: DsIconName;
  /** Remembers the last picks (on this device) and offers them first. */
  recentKey?: string;
  /** A line under the search, as which projects the cards come from. */
  note?: ReactNode;
  /** Full width trigger (side panels). */
  block?: boolean;
  disabled?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
};

/**
 * The searchable multi-select of the studio's filters: a 36 px trigger that sums up the choice ("calculator +2"),
 * and a popover with a search, the recent picks, groups and checkboxes. The list draws only the rows in view, so it
 * holds hundreds of options; arrows, Home and End move, Enter or Space toggles, Esc closes.
 */
export function MultiCombobox({
  label,
  placeholder,
  searchPlaceholder,
  options,
  selected,
  onChange,
  icon,
  recentKey,
  note,
  block,
  disabled,
  onOpenChange,
  className,
}: MultiComboboxProps) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [recent, setRecent] = useState<string[]>(() => readRecent(recentKey));
  const listRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => comboRows(options, query, recent, label), [options, query, recent, label]);
  const optionIndexes = useMemo(() => rows.flatMap((r, i) => (r.kind === "option" ? [i] : [])), [rows]);
  const activeRow = optionIndexes[Math.min(active, optionIndexes.length - 1)] ?? -1;
  const height = Math.min(rows.length * COMBO_ROW, VIEWPORT);
  const first = Math.max(0, Math.floor(scrollTop / COMBO_ROW) - OVERSCAN);
  const last = Math.min(rows.length, Math.ceil((scrollTop + VIEWPORT) / COMBO_ROW) + OVERSCAN);

  const chosen = selected.map((v) => options.find((o) => o.value === v)?.label ?? v);
  const summary = chosen[0] ?? placeholder;

  useEffect(() => {
    setActive(0);
    setScrollTop(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [query]);

  useEffect(() => {
    const box = listRef.current;
    if (!box || activeRow < 0) return;
    const top = activeRow * COMBO_ROW;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + COMBO_ROW > box.scrollTop + height) box.scrollTop = top + COMBO_ROW - height;
    setScrollTop(box.scrollTop);
  }, [activeRow, height]);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next) setRecent(readRecent(recentKey));
    else setQuery("");
    onOpenChange?.(next);
  };

  const toggle = (value: string) => {
    if (selected.includes(value)) onChange(selected.filter((v) => v !== value));
    else {
      onChange([...selected, value]);
      writeRecent(recentKey, value);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = optionIndexes.length;
    if (!n) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(n - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(n - 1);
    } else if (e.key === "Enter" || (e.key === " " && !query)) {
      e.preventDefault();
      const row = rows[activeRow];
      if (row?.kind === "option") toggle(row.option.value);
    }
  };

  return (
    <PopoverRoot open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          type="button"
          aria-label={selected.length ? `${label}: ${chosen.join(", ")}` : label}
          className={cn(
            "inline-flex h-9 min-w-0 shrink-0 items-center gap-2 rounded-[10px] border border-line-2 bg-panel-2 pl-3 pr-2.5 text-[13px] font-medium text-text-2 transition-colors",
            "hover:border-[#3a4468] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted disabled:pointer-events-none disabled:opacity-[0.55]",
            selected.length > 0 && "border-[#6c57ff] bg-[#6c57ff1f] text-text",
            open && "border-[#6c57ff] shadow-[0_0_0_3px_#6c57ff33]",
            block && "w-full",
            className,
          )}
        >
          {icon && <DsIcon name={icon} size={16} className={selected.length ? "text-[#c4b5fd]" : "text-muted"} />}
          <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
          {selected.length > 1 && (
            <span
              className={cn(
                "inline-grid h-[18px] min-w-5 place-items-center rounded-md px-1.5 text-xs font-bold tabular-nums",
                selectedClassName,
              )}
            >
              +{selected.length - 1}
            </span>
          )}
          <DsIcon name="chevdown" size={16} className="text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[340px] max-w-[calc(100vw-24px)] gap-0 p-0">
        <div className="p-2">
          <div className="flex h-9 items-center gap-2 rounded-lg border border-line-2 bg-bg px-2.5 focus-within:border-[#6c57ff]">
            <DsIcon name="search" size={16} className="text-muted" />
            <input
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeRow >= 0 ? `${id}-row-${activeRow}` : undefined}
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKey}
              className="h-full min-w-0 flex-1 border-0 bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
            />
          </div>
          {note && <div className="px-1 pt-2 text-xs text-muted">{note}</div>}
        </div>
        {rows.length === 0 ? (
          <div className="px-4 pb-4 pt-1 text-[13px] text-muted">{t("ui.combo.no.results")}</div>
        ) : (
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            aria-label={label}
            className="relative overflow-y-auto px-1 pb-1"
            style={{ height: height + 4 }}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          >
            <div className="relative" style={{ height: rows.length * COMBO_ROW }}>
              {rows.slice(first, last).map((row, i) => {
                const index = first + i;
                const style = { top: index * COMBO_ROW, height: COMBO_ROW };
                if (row.kind === "header")
                  return (
                    <div
                      key={row.key}
                      role="presentation"
                      className="absolute inset-x-0 flex items-end truncate px-2.5 pb-1.5 text-xs font-semibold uppercase tracking-wide text-faint"
                      style={style}
                    >
                      {row.label}
                    </div>
                  );
                const on = selected.includes(row.option.value);
                return (
                  <div
                    key={row.key}
                    id={`${id}-row-${index}`}
                    role="option"
                    aria-selected={on}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggle(row.option.value)}
                    onMouseMove={() => setActive(optionIndexes.indexOf(index))}
                    className={cn(
                      "absolute inset-x-0 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-text-2",
                      index === activeRow && "bg-raised text-text",
                    )}
                    style={style}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-4 shrink-0 place-items-center rounded-[5px] border border-line-2",
                        on && cn("border-transparent", selectedClassName),
                      )}
                    >
                      {on && <DsIcon name="check" size={16} />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col leading-4">
                      <span className="truncate">{row.option.label}</span>
                      {row.option.hint && (
                        <span className="truncate font-mono text-[11.5px] text-faint">{row.option.hint}</span>
                      )}
                    </span>
                    {row.option.count !== undefined && (
                      <span className="text-xs tabular-nums text-faint">{row.option.count}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {selected.length > 0 && (
          <div className="flex items-center gap-2 border-t border-line py-1.5 pl-3 pr-1.5">
            <span className="flex-1 text-xs text-muted">{t("ui.combo.selected", { n: selected.length })}</span>
            <IconButton
              icon="refresh"
              size={32}
              label={t("ui.combo.clear.selection")}
              title={t("ui.combo.clear.selection")}
              onClick={() => onChange([])}
            />
          </div>
        )}
      </PopoverContent>
    </PopoverRoot>
  );
}
