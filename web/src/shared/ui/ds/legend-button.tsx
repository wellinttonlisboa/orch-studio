import { useEffect, useRef, useState } from "react";
import { t, type I18nKey } from "../../../ui/i18n/index.ts";
import { DsIcon } from "../icons/index.ts";
import { IconButton } from "./icon-button.tsx";
import { cn } from "../../lib/cn.ts";

function loc(keyOrText: string): string {
  return keyOrText.startsWith("ui.") || keyOrText.startsWith("overlay.") ? t(keyOrText as I18nKey) : keyOrText;
}

export type LegendItem = { color: string; ink: string; title: string; detail: string };

export function LegendButton({
  items,
  title,
  foot,
  className,
}: {
  items: LegendItem[];
  title: string;
  foot: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const close = (focus: boolean) => {
    setOpen(false);
    if (focus) wrap.current?.querySelector("button")?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close(true);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const toggle = () => {
    if (!open && wrap.current) {
      const r = wrap.current.getBoundingClientRect();
      setAlignLeft(r.right - 324 < 16);
    }
    setOpen((v) => !v);
  };

  return (
    <div ref={wrap} className={cn("relative inline-flex shrink-0", className)} onClick={(e) => e.stopPropagation()}>
      <IconButton
        icon="layers"
        label={t("ui.strip.legend.aria")}
        size={36}
        open={open}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
      />
      {open && (
        <div
          role="dialog"
          aria-label={loc(title)}
          className={cn(
            "absolute top-[calc(100%+8px)] z-45 flex w-[324px] max-w-[calc(100vw-48px)] animate-in flex-col gap-2.5 rounded-2xl border border-line bg-panel-2 p-3.5 shadow-xl",
            alignLeft ? "left-0 origin-top-left" : "right-0 origin-top-right",
          )}
        >
          <div className="flex items-start gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-text">{loc(title)}</div>
              <div className="mt-0.5 text-xs text-faint">{t("ui.home.legend.strip.intro")}</div>
            </div>
            <IconButton icon="x" size={32} label={t("ui.close.color.legend")} onClick={() => close(true)} />
          </div>
          <div className="flex flex-col gap-1.5">
            {items.map((it) => (
              <div
                key={it.title}
                className="flex min-h-[52px] items-center gap-3 rounded-xl border border-line bg-panel py-2 pl-3.5 pr-3"
                style={{ boxShadow: `inset 3px 0 0 ${it.color}` }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: it.ink }}>
                    <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: it.color }} />
                    {loc(it.title)}
                  </div>
                  <div className="mt-0.5 text-xs leading-snug text-muted">{loc(it.detail)}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-[11.5px] text-faint">
            <DsIcon name="info" size={14} />
            {loc(foot)}
          </div>
        </div>
      )}
    </div>
  );
}
