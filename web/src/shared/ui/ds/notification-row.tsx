import type { NotificationItem, NotificationKind } from "../../../domain/notifications.ts";
import { formatNotificationAge, notificationIcon } from "../../../domain/notifications.ts";
import { DsIcon } from "../icons/index.ts";
import { STATUS_TONE } from "./tones.ts";
import { IconButton } from "./icon-button.tsx";
import { cn } from "../../lib/cn.ts";
import { t } from "../../../ui/i18n/index.ts";

export function NotificationRow({
  item,
  onOpen,
  onRead,
  showReadAction = true,
  className,
}: {
  item: NotificationItem;
  onOpen: () => void;
  onRead?: () => void;
  showReadAction?: boolean;
  className?: string;
}) {
  const tone = STATUS_TONE[item.kind as NotificationKind];
  const icon = notificationIcon(item.kind);
  const when = formatNotificationAge(item.ageSeconds);

  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        "notif-row grid cursor-pointer grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-2.5 rounded-[10px] px-2.5 py-2 hover:bg-white/[0.03]",
        className,
      )}
      style={{ boxShadow: `inset 3px 0 0 ${tone.dot}` }}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <span
        className="grid size-6 place-items-center rounded-[7px] border"
        style={{ background: tone.bg, color: tone.ink, borderColor: tone.bd }}
        aria-hidden
      >
        <DsIcon name={icon} size={13} />
      </span>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-text">
          {item.card ? <span className="shrink-0 font-mono text-xs text-muted">{item.card}</span> : null}
          <span className="truncate">{item.title}</span>
        </span>
        <span
          className={cn(
            "block text-[12.5px] leading-snug",
            item.kind === "you" && "text-you-ink",
            item.kind === "bad" && "text-bad-ink",
            item.kind === "ok" && "text-ok-ink",
          )}
        >
          {item.text}
        </span>
        <span className="block text-xs text-faint">
          {item.projectName}
          {when ? ` · ${when}` : ""}
        </span>
      </span>
      <span className="flex flex-col items-end gap-1.5">
        {item.unread ? (
          <span className="size-[7px] rounded-full bg-agent-ink" aria-label={t("ui.notification.unread")} />
        ) : (
          <span className="size-[7px]" aria-hidden />
        )}
        {showReadAction && onRead && item.unread ? (
          <IconButton
            icon="check"
            label={t("ui.mark.notification.as.read")}
            size={32}
            className="!size-8 min-h-8"
            onClick={(e) => {
              e.stopPropagation();
              onRead();
            }}
          />
        ) : null}
      </span>
    </div>
  );
}
