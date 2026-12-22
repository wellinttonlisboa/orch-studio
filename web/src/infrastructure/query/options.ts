import { infiniteQueryOptions, keepPreviousData, queryOptions } from "@tanstack/react-query";
import type { StudioApi } from "../../application/ports.ts";
import type { CardListParams } from "../../domain/kanban.ts";
import { NO_KNOWLEDGE } from "../../domain/knowledge.ts";
import { NO_RAG } from "../../domain/rag.ts";
import { NO_MCP } from "../../domain/mcp.ts";
import { queryKeys } from "./keys.ts";

export function sessionQueryOptions(api: StudioApi) {
  return queryOptions({
    queryKey: queryKeys.session,
    queryFn: () => api.session(),
    staleTime: 60_000,
  });
}

export function projectsQueryOptions(api: StudioApi) {
  return queryOptions({
    queryKey: queryKeys.projects,
    queryFn: () => api.projects(),
    staleTime: 5_000,
  });
}

export function attentionQueryOptions(api: StudioApi) {
  return queryOptions({
    queryKey: queryKeys.attention,
    queryFn: () => api.attention(),
    staleTime: 5_000,
  });
}

export function profileQueryOptions(api: StudioApi, pid: string | null) {
  return queryOptions({
    queryKey: queryKeys.profile(pid),
    queryFn: () => api.profile(pid),
    staleTime: 30_000,
  });
}

export function modelsQueryOptions(api: StudioApi, pid: string | null) {
  return queryOptions({
    queryKey: queryKeys.models(pid),
    queryFn: () => api.models(pid),
    staleTime: 30_000,
  });
}

export function healthQueryOptions(api: StudioApi, pid: string, enabled = true) {
  return queryOptions({
    queryKey: queryKeys.health(pid),
    queryFn: () => api.health(pid),
    staleTime: 5_000,
    enabled: enabled && !!pid,
  });
}

export function initStatusQueryOptions(api: StudioApi, pid: string) {
  return queryOptions({
    queryKey: queryKeys.initStatus(pid),
    queryFn: () => api.initStatus(pid),
    staleTime: 5_000,
    refetchInterval: (q) => (q.state.data?.running ? 2_000 : false),
  });
}

export function summaryQueryOptions(api: StudioApi, pid: string) {
  return queryOptions({
    queryKey: queryKeys.summary(pid),
    queryFn: () => api.summary(pid),
    staleTime: 10_000,
  });
}

export function boardQueryOptions(api: StudioApi, pid: string) {
  return queryOptions({
    queryKey: queryKeys.board(pid),
    queryFn: () => api.board(pid),
    staleTime: 2_000,
  });
}

export const CARD_LIST_PAGE_SIZE = 24;

/** One infinite list of cards: the API filters and counts, each page is the next slice of the same filters. */
export function cardListQueryOptions(api: StudioApi, pid: string, params: Omit<CardListParams, "page">) {
  return infiniteQueryOptions({
    queryKey: queryKeys.cardList(pid, params),
    queryFn: ({ pageParam }) => api.cardList(pid, { ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    staleTime: 2_000,
    placeholderData: keepPreviousData,
  });
}

export function cardQueryOptions(api: StudioApi, pid: string, card: string) {
  return queryOptions({
    queryKey: queryKeys.card(pid, card),
    queryFn: () => api.card(pid, card),
    staleTime: 2_000,
  });
}

export function reviewQueryOptions(api: StudioApi, pid: string, card: string) {
  return queryOptions({
    queryKey: queryKeys.review(pid, card),
    queryFn: () => api.review(pid, card),
    staleTime: 2_000,
  });
}

export function liveQueryOptions(api: StudioApi, pid: string, card: string) {
  return queryOptions({
    queryKey: queryKeys.live(pid, card),
    queryFn: () => api.live(pid, card),
    staleTime: 1_000,
    retry: false,
  });
}

export function knowledgeQueryOptions(api: StudioApi, pid: string) {
  return queryOptions({
    queryKey: queryKeys.knowledge(pid),
    queryFn: () => api.knowledge(pid),
    staleTime: 3_000,
    placeholderData: NO_KNOWLEDGE,
  });
}

export function ragQueryOptions(api: StudioApi, pid: string) {
  return queryOptions({
    queryKey: queryKeys.rag(pid),
    queryFn: () => api.rag(pid),
    staleTime: 5_000,
    placeholderData: NO_RAG,
  });
}

export function mcpQueryOptions(api: StudioApi, pid: string | null) {
  return queryOptions({
    queryKey: queryKeys.mcp(pid),
    queryFn: () => api.mcp(pid),
    staleTime: 3_000,
    placeholderData: NO_MCP,
  });
}

export function mcpCatalogQueryOptions(api: StudioApi, pid: string | null) {
  return queryOptions({
    queryKey: queryKeys.mcpCatalog(pid),
    queryFn: () => api.mcpCatalog(pid),
    staleTime: 10_000,
  });
}

export function sprintsQueryOptions(api: StudioApi, pid: string | null) {
  return queryOptions({
    queryKey: queryKeys.sprints(pid),
    queryFn: () => api.sprints(pid),
    staleTime: 10_000,
  });
}

export function sprintReportQueryOptions(api: StudioApi, pid: string | null) {
  return queryOptions({
    queryKey: queryKeys.sprintReport(pid),
    queryFn: () => api.sprintReport(pid),
    staleTime: 5_000,
    retry: false,
  });
}

export function sprintDetailQueryOptions(api: StudioApi, pid: string | null, id: string) {
  return queryOptions({
    queryKey: queryKeys.sprintDetail(pid, id),
    queryFn: () => api.sprint(pid, id),
    staleTime: 5_000,
  });
}

export function trackerSearchQueryOptions(api: StudioApi, pid: string, q: string, state: "open" | "all") {
  return queryOptions({
    queryKey: queryKeys.trackerSearch(pid, q, state),
    queryFn: () => api.trackerSearch(pid, q, state),
    enabled: q.trim().length > 0,
    staleTime: 5_000,
  });
}

export function commandPaletteSearchQueryOptions(api: StudioApi, pid: string | null, q: string) {
  const query = q.trim();
  return queryOptions({
    queryKey: queryKeys.commandPalette(pid, query),
    queryFn: () => api.commandPaletteSearch(query, pid),
    enabled: query.length > 0,
    staleTime: 2_000,
    retry: false,
  });
}
