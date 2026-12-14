// Hints: any element with data-hint (and optionally data-hint-sub) shows one, below or beside it, after a short
// pause. One layer for the whole app, fixed on the screen, so a scrolling or clipped container never cuts it.
import { useEffect, useState } from "react";
import {
  hintTooltipClassName,
  hintTooltipSubClassName,
  hintTooltipTitleClassName,
} from "../../shared/ui/ds/hint-layer.tsx";

interface Shown {
  label: string;
  sub: string;
  x: number;
  y: number;
  side: "below" | "above";
}

export function HintLayer() {
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    let timer = 0;
    let current: Element | null = null;
    const hide = () => {
      window.clearTimeout(timer);
      current = null;
      setShown(null);
    };
    const over = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.("[data-hint]") ?? null;
      if (el === current) return;
      hide();
      if (!el) return;
      current = el;
      timer = window.setTimeout(() => {
        if (current !== el || !el.isConnected) return;
        const r = el.getBoundingClientRect();
        const below = r.bottom + 70 < window.innerHeight;
        setShown({
          label: el.getAttribute("data-hint") ?? "",
          sub: el.getAttribute("data-hint-sub") ?? "",
          x: Math.min(Math.max(r.left + r.width / 2, 120), window.innerWidth - 120),
          y: below ? r.bottom + 8 : r.top - 8,
          side: below ? "below" : "above",
        });
      }, 300);
    };
    document.addEventListener("mouseover", over);
    document.addEventListener("focusin", over);
    document.addEventListener("mousedown", hide, true);
    document.addEventListener("keydown", hide, true);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("mouseover", over);
      document.removeEventListener("focusin", over);
      document.removeEventListener("mousedown", hide, true);
      document.removeEventListener("keydown", hide, true);
      window.removeEventListener("scroll", hide, true);
      window.clearTimeout(timer);
    };
  }, []);
  if (!shown?.label) return null;
  return (
    <div className={hintTooltipClassName(shown.side)} role="tooltip" style={{ left: shown.x, top: shown.y }}>
      <b className={hintTooltipTitleClassName()}>{shown.label}</b>
      {shown.sub && <span className={hintTooltipSubClassName()}>{shown.sub}</span>}
    </div>
  );
}
