import type { HTMLAttributes, ReactNode } from "react";
import { DsIcon, type DsIconName } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";
import { STATUS_TONE, type StatusTone } from "./tones.ts";

/** Banner meanings; the "violet" status tone is not a notice meaning and renders neutral. */
export type BannerTone = StatusTone;

export type BannerProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  /** Meaning of the notice: amber needs you, red error, blue status, green done, neutral otherwise. */
  tone?: BannerTone;
  icon?: DsIconName;
  /** Leading slot that replaces the icon (for example a live pulse dot). */
  leading?: ReactNode;
  /** Bold first line. When absent, the children are the bold message. */
  title?: ReactNode;
  /** Supporting line under the message, or the body under the title. */
  sub?: ReactNode;
  /** Body content under the title when the banner has more than text. */
  children?: ReactNode;
  /** Buttons on the right (below on narrow widths). */
  actions?: ReactNode;
  /** Sticks to the bottom of the scrolling page, as the card and review action bar. */
  sticky?: boolean;
};

/**
 * The one inline notice of the app: neutral panel surface and border, radius 10, a 3px left stripe
 * coloured by meaning, a DsIcon in the meaning colour, and actions on the right.
 */
export function Banner({
  tone = "neutral",
  icon,
  leading,
  title,
  sub,
  children,
  actions,
  sticky,
  className,
  role,
  style,
  ...rest
}: BannerProps) {
  const t = STATUS_TONE[tone === "violet" ? "neutral" : tone];
  const hasTitle = Boolean(title);
  const hasBody = children !== undefined && children !== null && children !== false;
  const hasSub = sub !== undefined && sub !== null && sub !== "" && sub !== false;
  const banner = (
    <div
      {...rest}
      role={role ?? (tone === "bad" ? "alert" : "status")}
      className={cn(
        "flex min-h-16 flex-wrap items-center gap-2 rounded-[10px] border border-line bg-panel px-4 py-3",
        !sticky && className,
      )}
      style={{ boxShadow: `inset 3px 0 0 ${t.dot}`, ...style }}
    >
      {leading ??
        (icon && (
          <span className="grid shrink-0" style={{ color: t.ink }}>
            <DsIcon name={icon} size={20} />
          </span>
        ))}
      <div className="min-w-0 flex-1 basis-[260px]">
        {hasTitle && <div className="font-semibold text-text">{title}</div>}
        {hasBody && (
          <div className={hasTitle ? "mt-0.5 text-[13px] text-text-2" : "font-semibold text-text"}>{children}</div>
        )}
        {hasSub && <div className="text-[12.5px] text-muted">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
  if (!sticky) return banner;
  return <div className={cn("sticky bottom-0 z-[5] bg-bg px-8 pt-2 pb-4", className)}>{banner}</div>;
}
