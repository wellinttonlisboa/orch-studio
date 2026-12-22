import { useQueries, useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { Studio, StudioState } from "../application/studio.ts";
import type { CardDetail, CardSummary } from "../domain/card.ts";
import type { Health } from "../domain/health.ts";
import type { Knowledge } from "../domain/knowledge.ts";
import type { RagStatus } from "../domain/rag.ts";
import { NO_RAG } from "../domain/rag.ts";
import { NO_KNOWLEDGE } from "../domain/knowledge.ts";
import { NO_MCP, type McpCatalogItem, type McpList } from "../domain/mcp.ts";
import type { Profile } from "../domain/profile.ts";
import type { Project, ProjectSummary } from "../domain/project.ts";
import type { AttentionResponse } from "../domain/attention.ts";
import {
  attentionQueryOptions,
  boardQueryOptions,
  cardQueryOptions,
  healthQueryOptions,
  knowledgeQueryOptions,
  ragQueryOptions,
  mcpCatalogQueryOptions,
  mcpQueryOptions,
  profileQueryOptions,
  projectsQueryOptions,
  sessionQueryOptions,
  summaryQueryOptions,
} from "../infrastructure/query/options.ts";
import { queryKeys } from "../infrastructure/query/keys.ts";

const StudioContext = createContext<Studio | null>(null);

export function StudioProvider({ studio, children }: { studio: Studio; children: ReactNode }) {
  return <StudioContext.Provider value={studio}>{children}</StudioContext.Provider>;
}

export function useStudio(): Studio {
  const studio = useContext(StudioContext);
  if (!studio) throw new Error("StudioProvider missing");
  return studio;
}

export function useStudioState<T>(select: (s: StudioState) => T): T {
  const studio = useStudio();
  return useSyncExternalStore(studio.store.subscribe, () => select(studio.store.get()));
}

export function usePrefetchSession(): void {
  const studio = useStudio();
  useQuery(sessionQueryOptions(studio.api));
}

export function useSessionVersion(): string {
  const studio = useStudio();
  return useQuery(sessionQueryOptions(studio.api)).data?.version ?? "";
}

export function useProjects(): Project[] {
  const studio = useStudio();
  return useQuery(projectsQueryOptions(studio.api)).data ?? [];
}

export function useProjectsQuery() {
  const studio = useStudio();
  return useQuery(projectsQueryOptions(studio.api));
}

export function useAttention(): AttentionResponse {
  const studio = useStudio();
  return useQuery(attentionQueryOptions(studio.api)).data ?? { projects: [], items: [], total: 0 };
}

export function useAttentionQuery() {
  const studio = useStudio();
  return useQuery(attentionQueryOptions(studio.api));
}

export function useProfile(): Profile | null {
  const studio = useStudio();
  return useQuery(profileQueryOptions(studio.api, null)).data ?? null;
}

export function useEnsureProfile(pid: string | null): void {
  const studio = useStudio();
  useQuery(profileQueryOptions(studio.api, pid));
}

export function useProjectHealth(pid: string | undefined, enabled = true): Health | undefined {
  const studio = useStudio();
  const q = useQuery(healthQueryOptions(studio.api, pid ?? "", enabled && !!pid));
  return q.data;
}

export function useEnsureProjectHealth(pid: string | null): void {
  const studio = useStudio();
  useQuery({ ...healthQueryOptions(studio.api, pid ?? ""), enabled: !!pid });
}

export function useHealthMap(pids: string[]): Record<string, Health> {
  const studio = useStudio();
  const queries = useQueries({ queries: pids.map((id) => healthQueryOptions(studio.api, id)) });
  const out: Record<string, Health> = {};
  for (let i = 0; i < pids.length; i++) {
    const h = queries[i]?.data;
    const id = pids[i];
    if (h && id) out[id] = h;
  }
  return out;
}

export function useSummariesMap(pids: string[]): Record<string, ProjectSummary> {
  const studio = useStudio();
  const queries = useQueries({ queries: pids.map((id) => summaryQueryOptions(studio.api, id)) });
  const out: Record<string, ProjectSummary> = {};
  for (let i = 0; i < pids.length; i++) {
    const s = queries[i]?.data;
    const id = pids[i];
    if (s && id) out[id] = s;
  }
  return out;
}

export function useBoard(pid: string | undefined): { board: CardSummary[]; loading: boolean } {
  const studio = useStudio();
  const q = useQuery({ ...boardQueryOptions(studio.api, pid ?? ""), enabled: !!pid });
  return { board: q.data ?? [], loading: q.isLoading && !q.data };
}

export function useCardDetail(pid: string, cardId: string): CardDetail | undefined {
  const studio = useStudio();
  return useQuery(cardQueryOptions(studio.api, pid, cardId)).data;
}

export function useKnowledge(pid: string): Knowledge {
  const studio = useStudio();
  return useQuery(knowledgeQueryOptions(studio.api, pid)).data ?? NO_KNOWLEDGE;
}

export function useRag(pid: string): RagStatus {
  const studio = useStudio();
  return useQuery(ragQueryOptions(studio.api, pid)).data ?? NO_RAG;
}

export function useMcp(pid: string | null): McpList {
  const studio = useStudio();
  return useQuery(mcpQueryOptions(studio.api, pid)).data ?? NO_MCP;
}

/** Logos the catalog lacks, fetched once by orch serve; empty until they arrive (or offline). */
const NO_ICONS: Record<string, string> = {};

export function useMcpIcons(enabled: boolean): Record<string, string> {
  const studio = useStudio();
  return (
    useQuery({
      queryKey: queryKeys.mcpIcons,
      queryFn: () => studio.api.mcpCatalogIcons(),
      enabled,
      staleTime: Number.POSITIVE_INFINITY,
      retry: false,
    }).data ?? NO_ICONS
  );
}

export function useMcpCatalog(pid: string | null, enabled: boolean): McpCatalogItem[] | undefined {
  const studio = useStudio();
  const items = useQuery({ ...mcpCatalogQueryOptions(studio.api, pid), enabled }).data;
  const icons = useMcpIcons(enabled && !!items?.some((i) => !i.icon));
  return useMemo(
    () => items?.map((i) => (!i.iconData && icons[i.id] ? { ...i, iconData: icons[i.id] ?? "" } : i)),
    [items, icons],
  );
}

export function useLocked(): number {
  return useStudioState((s) => s.locked);
}

export { queryKeys };
