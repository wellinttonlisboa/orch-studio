/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import type { RagStatus } from "../src/domain/rag.ts";
import { NO_RAG } from "../src/domain/rag.ts";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { RagKnowledgePanel } from "../src/ui/pages/knowledge/RagKnowledgePanel.tsx";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import type { McpList } from "../src/domain/mcp.ts";
import { isKnowledgeKind, parseTab } from "../src/ui/pages/knowledge/knowledge-shared.ts";

const ragSample: RagStatus = {
  ...NO_RAG,
  enabled: true,
  chunks: 3,
  files: 2,
  updatedAt: "2026-12-22T12:00:00Z",
  doctor: { ok: true, checks: [], pending: 0 },
};

const mcpPayload: McpList = {
  servers: [
    {
      name: "docs",
      scope: "project",
      source: ".mcp.json",
      transport: "stdio",
      address: "python docs.py",
      editable: true,
      enabled: true,
      status: "ok",
      error: "",
      checkedAt: "",
      keys: [],
      tools: [{ name: "get_doc", description: "", kind: "read", allowed: true }],
      login: false,
    },
  ],
  counts: { all: 1, you: 0, bad: 0, ok: 1, off: 0 },
};

function wrap(ui: ReactNode) {
  const qc = createStudioQueryClient();
  qc.setQueryData(queryKeys.mcp("demo"), mcpPayload);
  const api = Object.assign(new HttpStudioApi("test"), {
    ragGaps: vi.fn().mockResolvedValue([]),
  });
  const studio = {
    api,
    queryClient: qc,
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
      subscribe: () => () => {},
    },
    toast: vi.fn(),
    ragSearch: vi.fn(),
    ragSync: vi.fn(),
    ragIndex: vi.fn(),
    ragAddSource: vi.fn(),
    ragUploadDocument: vi.fn(),
    ragResolveGap: vi.fn(),
    watch: vi.fn(),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={qc}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("knowledge RAG tabs", () => {
  it("parses rag-related tabs", () => {
    expect(parseTab("rag")).toBe("rag");
    expect(isKnowledgeKind(parseTab("adr"))).toBe(true);
    expect(isKnowledgeKind(parseTab("rag"))).toBe(false);
  });

  it("renders RAG metrics", () => {
    render(wrap(<RagKnowledgePanel pid="demo" tab="rag" rag={ragSample} />));
    expect(screen.getByTestId("rag-metrics")).toBeTruthy();
    expect(screen.getByTestId("rag-doctor")).toBeTruthy();
  });

  it("shows multi-source catalog and MCP tools in the add dialog", () => {
    render(wrap(<RagKnowledgePanel pid="demo" tab="sources" rag={ragSample} />));
    expect(screen.getByTestId("rag-source-catalog")).toBeTruthy();
    expect(screen.getByTestId("rag-source-kind-web")).toBeTruthy();
    expect(screen.getByTestId("rag-upload-form")).toBeTruthy();
    fireEvent.click(screen.getByTestId("rag-source-kind-mcp"));
    expect(screen.getByTestId("rag-mcp-tools")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: /get_doc/i })).toBeTruthy();
  });
});
