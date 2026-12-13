/** Avisos agregados (GET /api/notifications). */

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
    const key = by === "projeto" ? n.projectName : n.day || "Antes";
    const hit = groups.find((g) => g[0] === key);
    if (hit) hit[1].push(n);
    else groups.push([key, [n]]);
  }
  return groups;
}

export function formatNotificationAge(seconds: number | null): string {
  if (seconds === null || seconds < 0) return "";
  if (seconds < 60) return "agora";
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    return m === 1 ? "há 1 min" : `há ${m} min`;
  }
  if (seconds < 86_400) {
    const h = Math.floor(seconds / 3600);
    return h === 1 ? "há 1 h" : `há ${h} h`;
  }
  const d = Math.floor(seconds / 86_400);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

export function bellBadge(data: NotificationsResponse | undefined): {
  count: number;
  color: string;
  dotOnly: boolean;
  tip: string;
} {
  if (!data) return { count: 0, color: "#f5a524", dotOnly: false, tip: "Notificações" };
  const act = data.items.filter((n) => n.unread && n.kind !== "ok");
  const unread = data.unread;
  if (act.length) {
    const bad = act.some((n) => n.kind === "bad");
    const n = act.length;
    return {
      count: n,
      color: bad ? "#f87171" : "#f5a524",
      dotOnly: false,
      tip: n === 1 ? "1 notificação precisa de você" : `${n > 9 ? "9+" : n} notificações precisam de você`,
    };
  }
  if (unread > 0) {
    return { count: 0, color: "#c5cbe0", dotOnly: true, tip: `${unread} não lida(s)` };
  }
  return { count: 0, color: "#c5cbe0", dotOnly: false, tip: "Notificações" };
}

export function badgeCountLabel(n: number): string {
  return n > 9 ? "9+" : String(n);
}
