/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import type { Project } from "../src/domain/project.ts";
import type { Knowledge } from "../src/domain/knowledge.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { KnowledgePage } from "../src/ui/pages/Knowledge.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

const project: Project = {
  id: "demo",
  name: "orch-demo",
  path: "/tmp/demo",
  exists: true,
  initialized: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "dev@test.com",
  ownerName: "Dev",
};

const knowledgePayload: Knowledge = {
  adrs: [
    {
      kind: "adr" as const,
      id: "ADR-001",
      title: "T",
      body: "",
      status: "accepted",
      path: "docs/a.md",
      paths: "",
      source: "",
      reason: "",
      date: "",
      extra: {},
    },
  ],
  rules: [],
  memories: [],
  proposals: [],
  running: false,
  log: "",
};

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "phone" as const }));
const server = setupServer(
  http.get("/api/projects/demo/knowledge", () => HttpResponse.json(knowledgePayload)),
  http.get("/api/projects/demo/rag", () =>
    HttpResponse.json({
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
    }),
  ),
);

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("");
  const qc = createStudioQueryClient();
  qc.setDefaultOptions({ queries: { retry: false } });
  qc.setQueryData(queryKeys.knowledge(project.id), knowledgePayload);
  const studio = {
    api,
    queryClient: qc,
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
      subscribe: (cb: () => void) => {
        cb();
        return () => {};
      },
    },
    watch: () => () => {},
    openInEditor: vi.fn(),
    toast: vi.fn(),
    loadKnowledge: vi.fn(),
    loadRag: vi.fn(),
    knowledgeAct: vi.fn().mockResolvedValue(true),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={qc}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

beforeAll(() => {
  setLang("en");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => cleanup());
afterAll(() => server.close());

describe("Knowledge mobile layout", () => {
  it("shows SwipeTabs and read-only banner", async () => {
    render(wrap(<KnowledgePage project={project} tab="adr" />));
    const mobile = await screen.findByTestId("knowledge-mobile");
    await waitFor(() => expect(within(mobile).getByRole("tab", { name: /ADRs/i })).toBeTruthy());
    expect(within(mobile).getByTestId("knowledge-mobile-readonly-banner")).toBeTruthy();
  });
});
