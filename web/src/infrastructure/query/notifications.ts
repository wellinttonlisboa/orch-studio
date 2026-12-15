import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { StudioApi } from "../../application/ports.ts";
import type { NotificationFilter, NotificationGroup } from "../../domain/notifications.ts";
import { queryKeys } from "./keys.ts";

/** Page size of the Notifications page; the API pages with a cursor. */
export const NOTIFICATIONS_PAGE_SIZE = 30;
/** The bell popover lists the unread notifications only, at most this many. */
export const BELL_LIMIT = 4;

/** One filter and group of the Notifications page, ordered, grouped and paged by the API. */
export function notificationsInfiniteQueryOptions(
  api: StudioApi,
  filter: NotificationFilter,
  group: NotificationGroup,
) {
  return infiniteQueryOptions({
    queryKey: queryKeys.notificationsList(filter, group),
    queryFn: ({ pageParam }) => api.notifications({ filter, group, cursor: pageParam, limit: NOTIFICATIONS_PAGE_SIZE }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 5_000,
  });
}

/** The bell popover: the first unread notifications, plus the counts that drive the badge. */
export function bellNotificationsQueryOptions(api: StudioApi) {
  return queryOptions({
    queryKey: queryKeys.notificationsBell,
    queryFn: () => api.notifications({ filter: "unread", group: "none", limit: BELL_LIMIT }),
    staleTime: 5_000,
  });
}
