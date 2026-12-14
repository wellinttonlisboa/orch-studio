import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { badgeCountLabel, bellBadge, type NotificationItem } from "../../../domain/notifications.ts";
import { notificationsQueryOptions } from "../../../infrastructure/query/options.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { NotificationRow } from "../../../shared/ui/ds/notification-row.tsx";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { useChromeStore } from "../../chrome-store.ts";
import { readInAppBellEnabled, subscribeInAppBell } from "../../../pwa/in-app-bell.ts";

function openHref(item: NotificationItem): string {
  if (item.href.startsWith("/")) return item.href;
  if (item.card) return href.card(item.pid, item.card);
  return href.home(item.pid);
}

export function NotificationsBell({ initialOpen = false }: { initialOpen?: boolean } = {}) {
  const inAppBell = useSyncExternalStore(subscribeInAppBell, readInAppBellEnabled, () => true);
  const studio = useStudio();
  const qc = useQueryClient();
  const routeOpen = useChromeStore((s) => s.notificationsOpen);
  const setRouteOpen = useChromeStore((s) => s.setNotificationsOpen);
  const [open, setOpen] = useState(initialOpen);
  const box = useRef<HTMLDivElement>(null);

  const q = useQuery({ ...notificationsQueryOptions(studio.api) });
  const mark = useMutation({
    mutationFn: (body: { id?: string; all?: boolean }) => studio.api.markNotificationsRead(body),
    onSuccess: (data) => qc.setQueryData(queryKeys.notifications, data),
  });

  useEffect(() => {
    if (routeOpen) setOpen(true);
  }, [routeOpen]);

  const close = () => {
    setOpen(false);
    setRouteOpen(false);
  };

  useEffect(() => {
    const win = window as Window & { __orchG?: boolean };
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "g") {
        win.__orchG = true;
        window.setTimeout(() => {
          win.__orchG = false;
        }, 900);
        return;
      }
      if (e.key.toLowerCase() === "n" && win.__orchG) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  if (!inAppBell) return null;

  const badge = bellBadge(q.data);
  const items = q.data?.items ?? [];
  const unreadItems = items.filter((n) => n.unread);
  const unread = q.data?.unread ?? 0;

  const openItem = (item: NotificationItem) => {
    void mark.mutateAsync({ id: item.id }).then(() => {
      close();
      navigate(openHref(item));
    });
  };

  return (
    <div className="relative" ref={box} onClick={(e) => e.stopPropagation()}>
      <IconButton
        icon="bell"
        label={`${t("ui.notifications")}: ${badge.tip}`}
        kbd="G N"
        open={open}
        onClick={() => (open ? close() : setOpen(true))}
      />
      {badge.count > 0 && !badge.dotOnly ? (
        <span
          className="pointer-events-none absolute top-0.5 right-0 grid min-w-[15px] place-items-center rounded-lg px-1 text-xs font-bold text-bg"
          style={{ background: badge.color, boxShadow: open ? "0 0 0 2px #f7f8fc" : "0 0 0 2px #0b1020" }}
        >
          {badgeCountLabel(badge.count)}
        </span>
      ) : badge.dotOnly ? (
        <span
          className="pointer-events-none absolute top-1.5 right-1.5 size-2 rounded-full"
          style={{ background: badge.color, boxShadow: open ? "0 0 0 2px #f7f8fc" : "0 0 0 2px #0b1020" }}
          aria-hidden
        />
      ) : null}
      {open ? (
        <div className="notif-popover" role="dialog" aria-label={t("ui.notifications")}>
          <div className="flex items-center gap-2">
            <b className="flex-1 text-sm text-text">{t("ui.notifications")}</b>
            {unread > 0 ? (
              <Button
                variant="ghost"
                size={32}
                icon="checkall"
                disabled={mark.isPending}
                onClick={() => void mark.mutate({ all: true })}
              >
                {t("ui.mark.all.as.read")}
              </Button>
            ) : null}
          </div>
          <div className="flex max-h-[300px] flex-col gap-0.5 overflow-y-auto">
            {unreadItems.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 px-2 py-[18px] text-center">
                <span className="grid size-9 place-items-center rounded-[10px] border border-line-2 bg-raised text-ok-ink">
                  <DsIcon name="check" size={18} />
                </span>
                <b className="text-[13.5px] text-text">{t("ui.all.caught.up")}</b>
                <span className="text-[12.5px] text-muted">{t("ui.no.decision.waiting.for.you")}</span>
              </div>
            ) : (
              unreadItems
                .slice(0, 4)
                .map((n) => <NotificationRow key={n.id} item={n} showReadAction={false} onOpen={() => openItem(n)} />)
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-line pt-2.5">
            <span className="flex-1 text-xs text-faint">{t("ui.unread.of", { unread, total: items.length })}</span>
            <Button
              size={32}
              onClick={() => {
                close();
                navigate(href.notifications());
              }}
            >
              {t("ui.view.all")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
