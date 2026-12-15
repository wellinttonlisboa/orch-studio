/** Aggregated notifications (GET /api/notifications). */
import { t } from "../ui/i18n/index.ts";

export type NotificationKind = "you" | "bad" | "ok";

export interface NotificationItem {
  id: string;
  pid: string;
  projectName: string;
  card: string;
  title: string;
  text: string;
  kind: NotificationKind;
  type: string;
  since: string;
  ageSeconds: number | null;
  day: string;
  unread: boolean;
  href: string;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  total: number;
  unread: number;
  actionUnread: number;
}

export type NotificationFilter = "todas" | "naolidas" | "voce";
export type NotificationGroup = "data" | "projeto";

const KIND_ICON: Record<NotificationKind, "hand" | "alert" | "check"> = {
  you: "hand",
  bad: "alert",
  ok: "check",
};

export function notificationIcon(kind: NotificationKind) {
  return KIND_ICON[kind];
}

export function filterNotifications(items: NotificationItem[], filter: NotificationFilter): NotificationItem[] {
  if (filter === "naolidas") return items.filter((n) => n.unread);
  if (filter === "voce") return items.filter((n) => n.kind === "you");
  return items;
}

export function groupNotifications(items: NotificationItem[], by: NotificationGroup): [string, NotificationItem[]][] {
  const groups: [string, NotificationItem[]][] = [];
  for (const n of items) {
    const key = by === "projeto" ? n.projectName : n.day || t("ui.before");
    const hit = groups.find((g) => g[0] === key);
    if (hit) hit[1].push(n);
    else groups.push([key, [n]]);
  }
  return groups;
}

export function formatNotificationAge(seconds: number | null): string {
  if (seconds === null || seconds < 0) return "";
  if (seconds < 60) return t("ui.now");
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    return m === 1 ? t("ui.domain.time.ago.oneMinute") : t("ui.domain.time.ago.minutes", { m });
  }
  if (seconds < 86_400) {
    const h = Math.floor(seconds / 3600);
    return h === 1 ? t("ui.domain.time.ago.oneHour") : t("ui.domain.time.ago.hours", { h });
  }
  const d = Math.floor(seconds / 86_400);
  return d === 1 ? t("ui.domain.time.yesterday") : t("ui.domain.time.ago.days", { d });
}

export function bellBadge(data: NotificationsResponse | undefined): {
  count: number;
  /** Red for errors, amber for decisions waiting for you, blue for plain status (error wins over needs-you). */
  tone: "status" | "needs" | "error";
  dotOnly: boolean;
  tip: string;
} {
  if (!data) return { count: 0, tone: "needs", dotOnly: false, tip: t("ui.notifications") };
  const act = data.items.filter((n) => n.unread && n.kind !== "ok");
  const unread = data.unread;
  if (act.length) {
    const n = act.length;
    return {
      count: n,
      tone: act.some((x) => x.kind === "bad") ? "error" : "needs",
      dotOnly: false,
      tip:
        n === 1
          ? t("ui.domain.notifications.bell.oneNeedsYou")
          : t("ui.domain.notifications.bell.manyNeedYou", { n: n > 9 ? "9+" : n }),
    };
  }
  if (unread > 0) {
    return {
      count: 0,
      tone: "status",
      dotOnly: true,
      tip: t("ui.domain.notifications.bell.unreadCount", { unread }),
    };
  }
  return { count: 0, tone: "status", dotOnly: false, tip: t("ui.notifications") };
}

export function badgeCountLabel(n: number): string {
  return n > 9 ? "9+" : String(n);
}
