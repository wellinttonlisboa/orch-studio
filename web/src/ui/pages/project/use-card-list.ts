import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { CardSummary } from "../../../domain/card.ts";
import type { CardListPage, CardListParams } from "../../../domain/kanban.ts";
import { cardListQueryOptions } from "../../../infrastructure/query/options.ts";
import { useStudio } from "../../context.tsx";

export type CardListState = {
  items: CardSummary[];
  /** Cards that pass every filter, across all pages (from the API). */
  total: number;
  /** What each filter would show (from the API); undefined until the first page arrives. */
  counts: CardListPage["counts"] | undefined;
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
};

/**
 * One list of cards from the API. The server filters, searches, sorts, pages and counts; this only asks for the next
 * page when the list asks for more, and keeps the pages of one list in order without repeating a card.
 */
export function useCardList(pid: string, params: Omit<CardListParams, "page">): CardListState {
  const studio = useStudio();
  const query = useInfiniteQuery(cardListQueryOptions(studio.api, pid, params));
  const pages = query.data?.pages;
  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: CardSummary[] = [];
    for (const page of pages ?? []) {
      for (const card of page.items) {
        if (seen.has(card.id)) continue;
        seen.add(card.id);
        out.push(card);
      }
    }
    return out;
  }, [pages]);
  const last = pages?.[pages.length - 1];
  return {
    items,
    total: last?.total ?? 0,
    counts: last?.counts,
    loading: query.isPending,
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    loadMore: () => void query.fetchNextPage(),
  };
}
