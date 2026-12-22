export type RagSearchMode = "local" | "hybrid";

export type RagSourceKind = "folder" | "upload" | "git" | "web" | "sql" | "webhook" | "mcp";

export interface RagSourceSummary {
  id: string;
  kind: string;
  name: string;
  enabled: boolean;
  path: string;
  schedule?: string;
  url?: string;
  dsnEnv?: string;
  query?: string;
  branch?: string;
  accessList?: string[];
  lastRunAt?: string;
  lastError?: string;
  files: number;
  chunks: number;
  lastRun: Record<string, unknown>;
}

export interface RagCheck {
  key: string;
  name: string;
  ok: boolean;
  detail: string;
  fix: string;
  required: boolean;
  nameKey?: string;
  detailKey?: string;
  detailParams?: Record<string, string | number | boolean>;
}

export interface RagDoctor {
  ok: boolean;
  checks: RagCheck[];
  pending: number;
}

export interface RagStatus {
  enabled: boolean;
  searchMode: RagSearchMode;
  embeddingsProvider: string;
  rerankerEnabled: boolean;
  files: number;
  chunks: number;
  indexBytes: number;
  updatedAt: string;
  sources: RagSourceSummary[];
  openGaps: number;
  lastRun: Record<string, unknown>;
  doctor: RagDoctor | null;
  indexedPaths: string[];
}

export interface RagSearchHit {
  text: string;
  score: number;
  source_id: string;
  path: string;
  line_start: number;
  line_end: number;
  title: string;
  kind: string;
  chunk_id: string;
}

export interface RagGap {
  id: string;
  query: string;
  reason: string;
  status: string;
  created_at: string;
  resolved_at: string;
  note: string;
}

export const NO_RAG: RagStatus = {
  enabled: false,
  searchMode: "local",
  embeddingsProvider: "",
  rerankerEnabled: false,
  files: 0,
  chunks: 0,
  indexBytes: 0,
  updatedAt: "",
  sources: [],
  openGaps: 0,
  lastRun: {},
  doctor: null,
  indexedPaths: [],
};

export type KnowledgePageTab = "adr" | "rule" | "memory" | "rag" | "sources" | "gaps";

export interface RagExposeConfig {
  enabled: boolean;
  transport: "stdio" | "http";
  host: string;
  port: number;
  tokenEnv: string;
}

export interface RagExposeSnippets {
  claudeDesktopStdio: Record<string, unknown>;
  claudeDesktopHttp: Record<string, unknown>;
  claudeCodeStdio: Record<string, unknown>;
  claudeCodeHttp: Record<string, unknown>;
}

export interface RagExposeView {
  internalRagEnabled?: boolean;
  expose: RagExposeConfig;
  tokenEnv: string;
  tokenStored: boolean;
  tokenSet: boolean;
  snippets: RagExposeSnippets;
  doctorCheck: RagCheck | null;
  rotatedToken?: string;
}

export interface RagScaffoldResult {
  target: string;
  targetPath: string;
  deliverablePath?: string;
  project?: Record<string, unknown> | null;
  files: string[];
  lang: string;
  engine: string;
  embeddings: string;
  exposeMcp: boolean;
  reranker: boolean;
  sources: string[];
  snippets: RagExposeSnippets;
  doctor: RagDoctor;
  cardId: string | null;
}
