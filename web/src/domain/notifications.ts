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
  /** Group key assigned by the API for the requested group; null when group is none. */
  groupKey: string | null;
  unread: boolean;
  href: string;
}

/** The filter of GET /api/notifications, applied by the API. */
export type NotificationFilter = "all" | "unread" | "needsYou";

export interface NotificationsResponse {
  items: NotificationItem[];
  filter: NotificationFilter;
  group: NotificationGroup;
  /** Group totals across all pages, in display order; empty when group is none. */
  groups: NotificationGroupTotal[];
  /** Notifications matching the filter, across all pages. */
  total: number;
  /** Counts per filter, for the filter badges. */
  counts: { all: number; unread: number; needsYou: number };
  unread: number;
  actionUnread: number;
  actionError: boolean;
  nextCursor: string | null;
}

/** The group param of GET /api/notifications: the API orders by group and returns the totals. */
export type NotificationGroup = "none" | "date" | "project";

export interface NotificationGroupTotal {
  key: string;
  /** Project name for project groups; null for date groups, whose label comes from the key. */
  label: string | null;
  total: number;
}

export interface NotificationSection {
  key: string;
  label: string;
  /** Total of the group across all pages, from the API. */
  total: number;
  items: NotificationItem[];
}

const DATE_LABEL: Record<string, "ui.notifications.group.today" | "ui.notifications.group.yesterday" | "ui.before"> = {
  today: "ui.notifications.group.today",
  yesterday: "ui.notifications.group.yesterday",
  before: "ui.before",
};

/**
 * Splits the loaded items into the sections the API ordered them in, using each item's groupKey, and labels each
 * section with the API's full group total. It does not group or count anything itself.
 */
export function notificationSections(
  items: NotificationItem[],
  groups: NotificationGroupTotal[],
  group: NotificationGroup,
): NotificationSection[] {
  const sections: NotificationSection[] = [];
  for (const item of items) {
    const key = item.groupKey ?? "";
    const last = sections.at(-1);
    if (last && last.key === key) {
      last.items.push(item);
      continue;
    }
    const meta = groups.find((g) => g.key === key);
    const label = group === "date" ? t(DATE_LABEL[key] ?? "ui.before") : (meta?.label ?? key);
    sections.push({ key, label, total: meta?.total ?? 0, items: [item] });
  }
  return sections;
}

const KIND_ICON: Record<NotificationKind, "hand" | "alert" | "check"> = {
  you: "hand",
  bad: "alert",
  ok: "check",
};

export function notificationIcon(kind: NotificationKind) {
  return KIND_ICON[kind];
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
  const n = data.actionUnread;
  if (n > 0) {
    return {
      count: n,
      tone: data.actionError ? "error" : "needs",
      dotOnly: false,
      tip:
        n === 1
          ? t("ui.domain.notifications.bell.oneNeedsYou")
          : t("ui.domain.notifications.bell.manyNeedYou", { n: n > 9 ? "9+" : n }),
    };
  }
  const unread = data.unread;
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
