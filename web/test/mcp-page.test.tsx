/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import type { Project } from "../src/domain/project.ts";
import { NO_KNOWLEDGE } from "../src/domain/knowledge.ts";
import { groupByScope, matchesFilter, needs, suggestVar, type McpList, type McpServer } from "../src/domain/mcp.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { KnowledgePage } from "../src/ui/pages/Knowledge.tsx";
import { parseMcpJson } from "../src/ui/pages/knowledge/McpPage.tsx";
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

const github: McpServer = {
  name: "github",
  scope: "project",
  source: ".mcp.json",
  transport: "http",
  address: "https://api.githubcopilot.com/mcp/",
  editable: true,
  enabled: true,
  status: "ok",
  error: "",
  checkedAt: "2026-12-21T17:00:00Z",
  keys: [{ name: "Authorization", var: "ORCH_MCP_GITHUB_TOKEN", set: true }],
  tools: [
    { name: "list_issues", description: "Lists issues", kind: "read", allowed: true },
    { name: "create_issue", description: "Creates an issue", kind: "write", allowed: false },
  ],
};
const pg: McpServer = {
  ...github,
  name: "pg",
  scope: "user",
  source: "~/.claude.json",
  transport: "stdio",
  address: "npx -y @modelcontextprotocol/server-postgres ${ORCH_MCP_PG_URL}",
  status: "missing_key",
  keys: [{ name: "", var: "ORCH_MCP_PG_URL", set: false }],
  tools: [],
};
const payload: McpList = { servers: [github, pg], counts: { all: 2, you: 1, bad: 0, ok: 1, off: 0 } };

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "desktop" as const }));
const server = setupServer(
  http.get("/api/projects/demo/mcp", () => HttpResponse.json(payload)),
  http.get("/api/projects/demo/knowledge", () => HttpResponse.json(NO_KNOWLEDGE)),
);

function wrap(ui: ReactNode, mcpAct = vi.fn().mockResolvedValue(true)) {
  const api = new HttpStudioApi("");
  const qc = createStudioQueryClient();
  qc.setDefaultOptions({ queries: { retry: false } });
  qc.setQueryData(queryKeys.mcp(project.id), payload);
  qc.setQueryData(queryKeys.knowledge(project.id), NO_KNOWLEDGE);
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
    toast: vi.fn(),
    loadKnowledge: vi.fn(),
    mcpAct,
    mcpAdd: vi.fn().mockResolvedValue("x"),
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

describe("MCP domain", () => {
  it("groups by origin, filters by status and says what a server waits for", () => {
    expect(groupByScope([pg, github]).map((g) => g.scope)).toEqual(["project", "user"]);
    expect(matchesFilter(pg, "you")).toBe(true);
    expect(matchesFilter(github, "you")).toBe(false);
    expect(needs(pg)).toBe("ORCH_MCP_PG_URL");
    expect(suggestVar("github", "Authorization")).toBe("ORCH_MCP_GITHUB_TOKEN");
  });

  it("reads the mcpServers block a README gives", () => {
    const parsed = parseMcpJson(
      '{"mcpServers": {"db": {"command": "npx", "args": ["-y", "pg"], "env": {"DATABASE_URL": "x"}}}}',
    );
    expect(parsed).toMatchObject({ name: "db", transport: "stdio", command: "npx", args: ["-y", "pg"] });
    expect(parsed?.keys).toEqual([{ name: "DATABASE_URL", var: "" }]);
    expect(parseMcpJson("not json")).toBeNull();
  });
});

describe("MCP tab", () => {
  it("lists the servers by origin, flags the one that needs you and opens its tools", async () => {
    const act = vi.fn().mockResolvedValue(true);
    render(wrap(<KnowledgePage project={project} tab="mcp" />, act));
    const desktop = await screen.findByTestId("mcp-desktop");
    await waitFor(() => expect(within(desktop).getByText("github")).toBeTruthy());
    expect(within(desktop).getByText("1 server needs you")).toBeTruthy();
    expect(within(desktop).getByText("ORCH_MCP_PG_URL")).toBeTruthy();
    expect(within(desktop).getAllByRole("button", { name: /MCP/ })[0]).toBeTruthy();

    fireEvent.click(within(desktop).getByText("github"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("list_issues")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("switch", { name: "Allow create_issue for the agents" }));
    expect(act).toHaveBeenCalledWith("demo", "github", "tool", { tool: "create_issue", allowed: true });
  });
});
