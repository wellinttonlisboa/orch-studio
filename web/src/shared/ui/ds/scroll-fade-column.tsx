import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "../../lib/cn.ts";

/** Flex column stack for dialog/sheet bodies; children must not shrink (banners keep padding). */
export const flexColumnBodyClass = "flex flex-col gap-4 [&>*]:shrink-0";

export function ScrollFadeColumn({
  scrollFade,
  className,
  children,
}: {
  scrollFade?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [showFade, setShowFade] = useState(false);

  useEffect(() => {
    if (!scrollFade) return;
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const overflow = el.scrollHeight > el.clientHeight + 1;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      setShowFade(overflow && !atEnd);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const RO = typeof ResizeObserver !== "undefined" ? ResizeObserver : null;
    const ro = RO ? new RO(update) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [scrollFade, children]);

  if (!scrollFade) {
    return <div className={cn("overflow-y-auto", className)}>{children}</div>;
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={ref} className={cn("min-h-0 flex-1 overflow-auto", className)}>
        {children}
      </div>
      {showFade && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-panel to-transparent"
        />
      )}
    </div>
  );
}
