import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { NotificationFilter, NotificationGroup, NotificationItem } from "../../../domain/notifications.ts";
import { notificationsInfiniteQueryOptions } from "../../../infrastructure/query/notifications.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { useStudio } from "../../context.tsx";

/** One filtered, paged list of notifications, as the API returns it. */
export function useNotificationsList(filter: NotificationFilter, group: NotificationGroup) {
  const studio = useStudio();
  const q = useInfiniteQuery(notificationsInfiniteQueryOptions(studio.api, filter, group));
  const pages = q.data?.pages ?? [];
  const last = pages.at(-1);
  const items: NotificationItem[] = pages.flatMap((p) => p.items);
  return {
    query: q,
    items,
    /** The first page carries the counts; later pages repeat them. */
    summary: pages[0],
    hasMore: Boolean(q.hasNextPage),
    loadingMore: q.isFetchingNextPage,
    loadMore: () => void q.fetchNextPage(),
    loaded: last !== undefined,
  };
}

/** Marks notifications read through the API and reloads every notifications query. */
export function useMarkNotificationsRead() {
  const studio = useStudio();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { id?: string; all?: boolean }) => studio.api.markNotificationsRead(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
}
