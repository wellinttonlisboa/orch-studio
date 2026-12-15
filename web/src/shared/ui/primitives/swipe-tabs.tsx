import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { selectedWithChildrenClassName } from "../ds/selected.ts";
import { t } from "../../../ui/i18n/index.ts";

export type SwipeTabTone = "you" | "bad" | "agent" | "ok" | "idle";

export type SwipeTabItem = {
  key: string;
  label: string;
  count?: number;
  tone?: SwipeTabTone;
  icon?: ReactNode;
  panel: ReactNode;
};

const TONE_BAR: Record<SwipeTabTone, string> = {
  you: "bg-you",
  bad: "bg-bad",
  agent: "bg-agent",
  ok: "bg-ok",
  idle: "bg-faint",
};

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function scrollEl(el: HTMLElement, left: number, smooth: boolean) {
  if (typeof el.scrollTo === "function")
    el.scrollTo({ left, behavior: smooth && !reducedMotion() ? "smooth" : "auto" });
  else el.scrollLeft = left;
}

function TabCount({ n, tone }: { n: number; tone?: SwipeTabTone }) {
  return (
    <span
      className={cn(
        "inline-grid min-w-[22px] place-items-center rounded-md border px-1.5 text-[12px] font-bold tabular-nums leading-none",
        tone === "you" ? "border-you/40 text-you-ink" : "border-line-2 text-muted",
      )}
    >
      {n}
    </span>
  );
}

export function SwipeTabs({
  items,
  value,
  onChange,
  label,
  stretch,
  mobileShell,
  className,
}: {
  items: SwipeTabItem[];
  value: string;
  onChange?: (key: string) => void;
  label: string;
  /** Distribute segment buttons evenly when there are few tabs. */
  stretch?: boolean;
  /** Mobile shell segment palette (#151c36, border #6b77a3); the active segment uses the shared selected look. */
  mobileShell?: boolean;
  className?: string;
}) {
  const uid = useId();
  const start = Math.max(
    0,
    items.findIndex((it) => it.key === value),
  );
  const [idx, setIdx] = useState(start);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const segRef = useRef<HTMLDivElement | null>(null);

  const go = (i: number, animate = true) => {
    const next = Math.max(0, Math.min(items.length - 1, i));
    const el = trackRef.current;
    if (el) {
      const left = next * el.clientWidth;
      scrollEl(el, left, animate);
    }
    setIdx(next);
    const item = items[next];
    if (item && onChange) onChange(item.key);
  };

  useEffect(() => {
    const el = trackRef.current;
    if (el) el.scrollLeft = start * el.clientWidth;
    setIdx(start);
  }, [value, start]);

  useEffect(() => {
    const list = segRef.current;
    const btn = list?.children[idx] as HTMLElement | undefined;
    if (!list || !btn) return;
    if (btn.offsetLeft < list.scrollLeft) scrollEl(list, btn.offsetLeft - 4, true);
    else if (btn.offsetLeft + btn.offsetWidth > list.scrollLeft + list.clientWidth)
      scrollEl(list, btn.offsetLeft + btn.offsetWidth - list.clientWidth + 4, true);
  }, [idx]);

  const onScroll = () => {
    const el = trackRef.current;
    if (!el?.clientWidth) return;
    const next = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
    if (next !== idx) {
      setIdx(next);
      const item = items[next];
      if (item && onChange) onChange(item.key);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const map: Record<string, number> = {
      ArrowRight: idx + 1,
      ArrowLeft: idx - 1,
      Home: 0,
      End: items.length - 1,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    const n = Math.max(0, Math.min(items.length - 1, map[e.key]!));
    go(n);
    const list = segRef.current;
    const btn = list?.children[n] as HTMLElement | undefined;
    btn?.focus();
  };

  const fill = stretch ?? items.length <= 3;

  return (
    <div className={cn("flex flex-col gap-2", className)} data-swipe-tabs="">
      <div
        ref={segRef}
        role="tablist"
        aria-label={label}
        className={cn(
          "flex h-11 shrink-0 gap-0.5 overflow-x-auto rounded-[10px] border border-line bg-rail p-[3px] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          mobileShell && "max-md:border-[#6b77a3] max-md:bg-[#151c36]",
        )}
        onKeyDown={onKeyDown}
      >
        {items.map((it, i) => {
          const active = i === idx;
          const tabId = `${uid}-tab-${it.key}`;
          const panelId = `${uid}-panel-${it.key}`;
          return (
            <button
              key={it.key}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={panelId}
              tabIndex={active ? 0 : -1}
              className={cn(
                "inline-flex h-9 min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-transparent px-3 text-[14px] font-medium whitespace-nowrap text-muted",
                active && selectedWithChildrenClassName,
                mobileShell && !active && "max-md:bg-transparent",
                fill && "flex-1",
              )}
              onClick={() => go(i)}
            >
              {it.tone && <span className={cn("h-3.5 w-[3px] shrink-0 rounded-sm", TONE_BAR[it.tone])} aria-hidden />}
              {it.icon}
              {it.label}
              {it.count !== undefined && <TabCount n={it.count} tone={it.tone} />}
            </button>
          );
        })}
      </div>
      <div className="flex min-h-[14px] items-center justify-center gap-1.5">
        <div className="flex items-center gap-1.5" aria-hidden>
          {items.map((it, i) => (
            <span
              key={it.key}
              className={cn("h-1.5 rounded-full bg-line-2 transition-all", i === idx ? "w-[18px] bg-muted" : "w-1.5")}
            />
          ))}
        </div>
        <span className="text-[12px] text-faint">{t("ui.shell.swipe.hint")}</span>
      </div>
      <div
        ref={trackRef}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden [-ms-overflow-style:none] [scrollbar-width:none] [overscroll-behavior-x:contain] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((it, i) => {
          const tabId = `${uid}-tab-${it.key}`;
          const panelId = `${uid}-panel-${it.key}`;
          return (
            <div
              key={it.key}
              id={panelId}
              role="tabpanel"
              aria-labelledby={tabId}
              aria-hidden={i !== idx}
              className={cn(
                "flex w-full shrink-0 snap-start snap-always flex-col gap-3",
                i !== idx && "pointer-events-none",
              )}
            >
              {it.panel}
            </div>
          );
        })}
      </div>
    </div>
  );
}
