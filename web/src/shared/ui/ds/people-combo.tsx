import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { DsIcon } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";

export type Person = { id: string; name: string; me?: boolean; ex?: boolean };

function initialsOf(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] || "") + (p.length > 1 ? p[p.length - 1]![0] : "")).toUpperCase();
}

export function PeopleCombo({
  id,
  title,
  people,
  selected,
  onChange,
  className,
}: {
  id: string;
  title: string;
  people: Person[];
  selected: string[];
  onChange: (ids: string[]) => void;
  className?: string;
}) {
  const [qs, setQs] = useState("");
  const [act, setAct] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const norm = (t: string) =>
    t
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const me = people.filter((p) => p.me);
  const rest = people.filter((p) => !p.me);
  const match = (p: Person) => !qs || norm(p.name).includes(norm(qs));
  const sel = rest.filter((p) => selected.includes(p.id) && match(p));
  const unsel = rest.filter((p) => !selected.includes(p.id) && match(p));
  const rows = [...me.filter(match), ...sel, ...unsel];
  const toggle = (pid: string) =>
    onChange(selected.includes(pid) ? selected.filter((x) => x !== pid) : [...selected, pid]);

  useEffect(() => {
    const el = listRef.current?.querySelector('[data-active="1"]') as HTMLElement | null;
    const box = listRef.current;
    if (el && box) {
      const r = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (r.top < b.top) box.scrollTop -= b.top - r.top;
      else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
    }
  }, [act, qs]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAct((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAct((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const p = rows[Math.min(act, rows.length - 1)];
      if (p) toggle(p.id);
    } else if (e.key === "Escape" && qs) {
      e.preventDefault();
      e.stopPropagation();
      setQs("");
      setAct(0);
    }
  };

  let sepDone = false;
  const labelId = `ff-l-${id}`;
  const listId = `pc-l-${id}`;
  const selectedLabel = t("ui.people.selected.count", { n: selected.length });

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-xs font-semibold tracking-wide text-faint uppercase" id={labelId}>
        {title}
      </span>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint">
          <DsIcon name="search" size={16} />
        </span>
        <input
          className="color-scheme-dark h-[34px] w-full rounded-[9px] border border-line bg-[#0f1530] pr-16 pl-8 text-[13px] text-text outline-none focus:border-[#4a5688]"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={t("ui.search.in.section", { section: title })}
          placeholder={t("ui.search.person.placeholder")}
          value={qs}
          onChange={(e) => {
            setQs(e.target.value);
            setAct(0);
          }}
          onKeyDown={onKey}
        />
        <span
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md border border-line-2 bg-raised px-1.5 text-xs font-semibold text-text-2"
          aria-live="polite"
        >
          {selectedLabel}
        </span>
      </div>
      <div
        className="max-h-[212px] overflow-y-auto rounded-[10px] border border-line bg-[#111733] p-1 [scrollbar-color:#3a4570_transparent] [scrollbar-width:thin]"
        role="listbox"
        aria-multiselectable
        aria-labelledby={labelId}
        id={listId}
        ref={listRef}
      >
        {rows.length === 0 && (
          <div className="px-2 py-2.5 text-center text-[12.5px] text-faint">{t("ui.people.none.found")}</div>
        )}
        {rows.map((p, i) => {
          const on = selected.includes(p.id);
          const sep = !p.me && !sepDone && i > 0 && rows[i - 1]!.me;
          if (sep) sepDone = true;
          return (
            <div key={p.id}>
              {sep && <div className="mx-1 my-0.5 h-px bg-line" role="presentation" />}
              <div
                role="option"
                aria-selected={on}
                data-active={i === Math.min(act, rows.length - 1) ? "1" : "0"}
                className="flex min-h-[34px] cursor-pointer items-center gap-2 rounded-[7px] px-2 py-0.5 text-[13px] text-text-2 hover:bg-white/[0.05] aria-selected:text-text"
                onMouseEnter={() => setAct(i)}
                onClick={() => toggle(p.id)}
              >
                <span className="inline-flex size-6 items-center justify-center rounded-full border border-line-2 bg-raised text-xs font-bold">
                  {initialsOf(p.name) || p.id}
                </span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {p.me && (
                  <span className="rounded-md border border-line-2 px-1 text-xs font-semibold text-faint">
                    {t("ui.people.badge.me")}
                  </span>
                )}
                {p.ex && (
                  <span className="rounded-md border border-line-2 px-1 text-xs font-semibold text-faint">
                    {t("ui.people.badge.sample")}
                  </span>
                )}
                <span
                  className={cn(
                    "inline-flex size-[17px] items-center justify-center rounded-[5px] border border-line-2",
                    on && "border-[#c4b5fd] bg-[#c4b5fd] text-bg",
                  )}
                  aria-hidden
                >
                  {on && <DsIcon name="check" size={16} />}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
