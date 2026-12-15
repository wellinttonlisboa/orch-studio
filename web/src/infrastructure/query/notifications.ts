import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { StudioApi } from "../../application/ports.ts";
import type { NotificationFilter } from "../../domain/notifications.ts";
import { queryKeys } from "./keys.ts";

/** Page size of the Notifications page; the API pages with a cursor. */
export const NOTIFICATIONS_PAGE_SIZE = 30;
/** The bell popover lists the unread notifications only, at most this many. */
export const BELL_LIMIT = 4;

/** One filter of the Notifications page, paged by the API ("Load more" fetches the next cursor). */
export function notificationsInfiniteQueryOptions(api: StudioApi, filter: NotificationFilter) {
  return infiniteQueryOptions({
    queryKey: queryKeys.notificationsList(filter),
    queryFn: ({ pageParam }) => api.notifications({ filter, cursor: pageParam, limit: NOTIFICATIONS_PAGE_SIZE }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 5_000,
  });
}

/** The bell popover: the first unread notifications, plus the counts that drive the badge. */
export function bellNotificationsQueryOptions(api: StudioApi) {
  return queryOptions({
    queryKey: queryKeys.notificationsBell,
    queryFn: () => api.notifications({ filter: "unread", limit: BELL_LIMIT }),
    staleTime: 5_000,
  });
}
