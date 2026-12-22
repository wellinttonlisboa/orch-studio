/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import type { RagStatus } from "../src/domain/rag.ts";
import { NO_RAG } from "../src/domain/rag.ts";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { RagKnowledgePanel } from "../src/ui/pages/knowledge/RagKnowledgePanel.tsx";
import { CreateRagDialog, defaultCreateRagForm } from "../src/ui/pages/knowledge/CreateRagDialog.tsx";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import type { McpList } from "../src/domain/mcp.ts";

const ragSample: RagStatus = {
  ...NO_RAG,
  doctor: { ok: true, checks: [], pending: 0 },
};

const mcpPayload: McpList = {
  servers: [],
  counts: { all: 0, you: 0, bad: 0, ok: 0, off: 0 },
};

const scaffoldResult = {
  target: "rag-service",
  targetPath: "rag-service",
  files: ["README.md", "docker-compose.yml"],
  lang: "python",
  engine: "plain",
  embeddings: "voyage",
  exposeMcp: true,
  reranker: false,
  sources: ["folder"],
  snippets: {
    claudeDesktopStdio: {},
    claudeDesktopHttp: {},
    claudeCodeStdio: { mcpServers: {} },
    claudeCodeHttp: {},
  },
  doctor: { ok: true, checks: [], pending: 0 },
  cardId: null,
};

function wrap(ui: ReactNode, studio: Studio) {
  const qc = createStudioQueryClient();
  qc.setQueryData(queryKeys.mcp("demo"), mcpPayload);
  return (
    <QueryClientProvider client={qc}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("CreateRagDialog", () => {
  it("walks steps and submits scaffold", async () => {
    const ragScaffold = vi.fn().mockResolvedValue(scaffoldResult);
    const studio = {
      api: { ragGaps: vi.fn().mockResolvedValue([]) },
      queryClient: createStudioQueryClient(),
      store: {
        get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
        subscribe: () => () => {},
      },
      toast: vi.fn(),
      ragScaffold,
      ragSearch: vi.fn(),
      ragSync: vi.fn(),
      ragIndex: vi.fn(),
      ragAddSource: vi.fn(),
      ragResolveGap: vi.fn(),
      watch: vi.fn(),
    } as unknown as Studio;

    render(wrap(<CreateRagDialog pid="demo" mcpServers={[]} onClose={() => {}} />, studio));

    expect(screen.getByTestId("create-rag-step-create")).toBeTruthy();
    fireEvent.click(screen.getByText(/Next/i));
    expect(screen.getByTestId("create-rag-step-sources")).toBeTruthy();
    fireEvent.click(screen.getByText(/Next/i));
    expect(screen.getByTestId("create-rag-step-ingest")).toBeTruthy();
    fireEvent.click(screen.getByText(/Next/i));
    expect(screen.getByTestId("create-rag-step-expose")).toBeTruthy();
    fireEvent.click(screen.getByText(/Next/i));
    expect(screen.getByTestId("create-rag-step-delivery")).toBeTruthy();

    fireEvent.click(screen.getByTestId("create-rag-generate"));
    expect(ragScaffold).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining({
        lang: defaultCreateRagForm().lang,
        target: "rag-service",
        exposeMcp: true,
      }),
    );
  });

  it("opens dialog from deliver card on RAG tab", () => {
    const studio = {
      api: { ragGaps: vi.fn().mockResolvedValue([]) },
      queryClient: createStudioQueryClient(),
      store: {
        get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
        subscribe: () => () => {},
      },
      toast: vi.fn(),
      ragScaffold: vi.fn(),
      ragSearch: vi.fn(),
      ragSync: vi.fn(),
      ragIndex: vi.fn(),
      ragAddSource: vi.fn(),
      ragResolveGap: vi.fn(),
      watch: vi.fn(),
    } as unknown as Studio;

    render(wrap(<RagKnowledgePanel pid="demo" tab="rag" rag={ragSample} />, studio));
    expect(screen.getByTestId("rag-deliver-card")).toBeTruthy();
    fireEvent.click(screen.getByTestId("rag-deliver-card").querySelector("button")!);
    expect(screen.getByTestId("create-rag-steps")).toBeTruthy();
  });
});
