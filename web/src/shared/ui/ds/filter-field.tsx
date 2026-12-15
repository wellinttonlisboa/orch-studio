import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { DsIcon } from "../icons/index.ts";
import { PeopleCombo, type Person } from "./people-combo.tsx";
import { cn } from "../../lib/cn.ts";
import { filterFieldClearClassName, filterFieldPlainButtonClassName } from "./filter-field-box.tsx";
import { selectedWithChildrenClassName } from "./selected.ts";
import { t, type I18nKey } from "../../../ui/i18n/index.ts";

function loc(s: string) {
  return s.startsWith("ui.") || s.startsWith("overlay.") ? t(s as I18nKey) : s;
}

export type FilterOption = { k: string; label: string; icon?: ReactNode };
export type FilterSection = {
  id: string;
  title: string;
  value: string;
  options: FilterOption[];
  onChange: (k: string) => void;
};
export type FilterToken = { id: string; label: string; onRemove: () => void };

const POPOVER_W = 340;

export function FilterField({
  value,
  onValue,
  placeholder,
  label,
  sections,
  tokens,
  onClear,
  clearEnabled,
  inputRef,
  people,
  className,
}: {
  value: string;
  onValue: (v: string) => void;
  placeholder: string;
  label: string;
  sections: FilterSection[];
  tokens: FilterToken[];
  onClear: () => void;
  /** When set, enables the popover Clear control; defaults to having filter tokens. */
  clearEnabled?: boolean;
  inputRef?: { current: HTMLInputElement | null };
  people?: { id: string; title: string; people: Person[]; selected: string[]; onChange: (ids: string[]) => void };
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [popoverBox, setPopoverBox] = useState<{ top: number; left: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLInputElement | null>(null);
  const active = tokens.length;
  const canClear = clearEnabled ?? active > 0;

  const syncPopoverPosition = () => {
    const el = wrap.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const leftAligned = r.right - POPOVER_W < 8;
    const left = leftAligned ? Math.max(8, r.left) : Math.max(8, r.right - POPOVER_W);
    const gap = 8;
    const margin = 8;
    const estHeight = Math.min(480, window.innerHeight - 2 * margin);
    let top = r.bottom + gap;
    if (top + estHeight > window.innerHeight - margin) {
      top = Math.max(margin, r.top - gap - estHeight);
    }
    setPopoverBox({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) {
      setPopoverBox(null);
      return;
    }
    syncPopoverPosition();
    const onScroll = () => syncPopoverPosition();
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const node = e.target as Node;
      if (wrap.current?.contains(node) || popover.current?.contains(node)) return;
      setOpen(false);
    };
    const onKey = (e: Event) => {
      const ev = e as globalThis.KeyboardEvent;
      if (ev.key !== "Escape") return;
      const tgt = ev.target as HTMLElement | null;
      if (tgt?.classList.contains("pc-in") && (tgt as HTMLInputElement).value) return;
      ev.stopPropagation();
      setOpen(false);
      inner.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const toggle = () => {
    if (!open) syncPopoverPosition();
    setOpen(!open);
  };

  const popoverPanel = open && popoverBox && (
    <div
      ref={popover}
      className="fixed z-[200] flex max-h-[min(480px,calc(100vh-1rem))] w-[340px] max-w-[calc(100vw-3rem)] flex-col gap-3 overflow-y-auto rounded-xl border border-line bg-[#161c36] p-3 text-left shadow-[0_18px_48px_-16px_#000000b3]"
      style={{ top: popoverBox.top, left: popoverBox.left }}
      role="dialog"
      aria-label={t("ui.filters")}
      data-filter-field-popover=""
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-text">{t("ui.filters")}</span>
        <button
          type="button"
          className={filterFieldPlainButtonClassName(
            "rounded-md px-1 text-[12.5px] font-semibold text-muted hover:text-text disabled:opacity-45",
          )}
          disabled={!canClear}
          onClick={() => canClear && onClear()}
        >
          {t("ui.clear")}
        </button>
      </div>
      {sections.map((s) => (
        <div key={s.id} className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold tracking-wide text-faint uppercase" id={`ff-l-${s.id}`}>
            {loc(s.title)}
          </span>
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-labelledby={`ff-l-${s.id}`}>
            {s.options.map((o) => {
              const on = o.k === s.value;
              return (
                <button
                  key={o.k}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={filterFieldPlainButtonClassName(
                    cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium text-muted hover:bg-white/[0.04] hover:text-text",
                      on && selectedWithChildrenClassName,
                    ),
                  )}
                  onClick={() => s.onChange(o.k)}
                >
                  {o.icon}
                  {loc(o.label)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {people && (
        <PeopleCombo
          id={people.id}
          title={loc(people.title)}
          people={people.people}
          selected={people.selected}
          onChange={people.onChange}
        />
      )}
    </div>
  );

  return (
    <div
      ref={wrap}
      className={cn(
        "relative flex h-9 w-[min(520px,100%)] shrink-0 min-w-[280px] max-md:min-w-0 max-md:w-full items-center gap-1.5 rounded-[10px] border border-line bg-panel px-0.5 pl-2.5 focus-within:border-[#4a5688]",
        className,
      )}
      data-filter-field=""
    >
      <span className="text-faint" aria-hidden>
        <DsIcon name="search" size={16} />
      </span>
      {tokens.map((token) => (
        <span
          key={token.id}
          className="inline-flex h-6 max-w-[180px] shrink-0 items-center gap-1 rounded-[7px] border border-line-2 bg-raised px-2 text-xs font-medium text-text-2"
          title={token.label}
        >
          <span className="min-w-0 flex-1 truncate">{token.label}</span>
          <button
            type="button"
            className={filterFieldClearClassName("size-[18px] shrink-0 rounded-[5px] hover:bg-white/[0.08]")}
            aria-label={t("ui.filter.remove", { label: token.label })}
            onClick={(e) => {
              e.stopPropagation();
              token.onRemove();
            }}
          >
            <DsIcon name="x" size={16} />
          </button>
        </span>
      ))}
      <input
        ref={(el) => {
          inner.current = el;
          if (inputRef) inputRef.current = el;
        }}
        className="color-scheme-dark h-7 min-w-16 flex-1 border-0 bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
        value={value}
        onChange={(e) => onValue(e.target.value)}
        placeholder={tokens.length ? t("ui.search") : placeholder}
        aria-label={label}
      />
      <span
        className="min-w-5 shrink-0 rounded-md border border-line-2 px-1 text-center text-xs text-faint"
        aria-hidden
      >
        /
      </span>
      <button
        type="button"
        className={filterFieldPlainButtonClassName(
          cn(
            "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] px-2 text-[12.5px] font-semibold text-muted hover:bg-white/[0.05] hover:text-text",
            open && "bg-white/[0.05] text-text",
          ),
        )}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={active ? t("ui.filters.active", { n: active }) : t("ui.filters")}
        onClick={toggle}
      >
        <DsIcon name="filter" size={16} />
        <span className="max-[520px]:hidden">{t("ui.filters")}</span>
        {active > 0 && (
          <span className="inline-grid min-w-[18px] place-items-center rounded-md border border-line-2 bg-panel px-1 text-xs font-semibold text-text">
            {active}
          </span>
        )}
      </button>
      {typeof document !== "undefined" && popoverPanel ? createPortal(popoverPanel, document.body) : null}
    </div>
  );
}
