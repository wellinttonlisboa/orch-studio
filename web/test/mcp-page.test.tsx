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
import {
  addNeeds,
  groupByScope,
  matchesCatalog,
  matchesFilter,
  needs,
  suggestVar,
  type McpCatalogItem,
  type McpList,
  type McpServer,
} from "../src/domain/mcp.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { McpPage, parseMcpJson } from "../src/ui/pages/McpPage.tsx";
import { McpSignInDialog } from "../src/ui/pages/mcp/McpSignInDialog.tsx";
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
  login: true,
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
const machine: McpList = { servers: [pg], counts: { all: 1, you: 1, bad: 0, ok: 0, off: 0 } };
const item = (over: Partial<McpCatalogItem>): McpCatalogItem => ({
  id: "x",
  name: "X",
  description: "",
  category: "code",
  publisher: "",
  website: "",
  icon: "",
  iconData: "",
  official: true,
  source: "catalog",
  version: "",
  transport: "http",
  address: "",
  oauth: false,
  oauthClient: false,
  redirect: "",
  setupUrl: "",
  inputs: [],
  vars: [],
  added: false,
  status: "",
  ...over,
});
const catalog = [
  item({
    id: "github",
    name: "GitHub",
    icon: "github",
    inputs: [{ id: "token", prompt: "GitHub personal access token", type: "secret", required: true }],
  }),
  item({ id: "atlassian", name: "Atlassian", icon: "atlassian", category: "tasks", oauth: true }),
  item({ id: "context7", name: "Context7", icon: "upstash", transport: "stdio" }),
];

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "desktop" as const }));
const server = setupServer(
  http.get("/api/projects/demo/mcp", () => HttpResponse.json(payload)),
  http.get("/api/mcp", () => HttpResponse.json(machine)),
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/mcp/catalog", () => HttpResponse.json({ items: catalog })),
  http.get("/api/mcp/plugins", () =>
    HttpResponse.json({
      marketplaces: [{ name: "claude-plugins-official", source: "anthropics/claude-plugins-official", plugins: 2 }],
      items: [
        {
          id: "datadog@claude-plugins-official",
          name: "datadog",
          marketplace: "claude-plugins-official",
          description: "Metrics, logs and monitors",
          installed: false,
          known: true,
          mcp: [{ name: "datadog", address: "https://mcp.datadoghq.com/mcp", remote: true }],
          skills: ["investigate"],
          commands: [],
          agents: [],
          hooks: ["PreToolUse"],
        },
      ],
    }),
  ),
  http.get("/api/projects/demo/mcp/catalog", () => HttpResponse.json({ items: catalog })),
  http.get("/api/projects/demo/rag/expose", () =>
    HttpResponse.json({
      expose: {
        enabled: false,
        transport: "stdio",
        host: "127.0.0.1",
        port: 8765,
        tokenEnv: "ORCH_MCP_RAG_TOKEN_DEMO",
      },
      tokenEnv: "ORCH_MCP_RAG_TOKEN_DEMO",
      tokenStored: false,
      tokenSet: false,
      snippets: {
        claudeDesktopStdio: { mcpServers: {} },
        claudeDesktopHttp: { mcpServers: {} },
        claudeCodeStdio: { mcpServers: {} },
        claudeCodeHttp: { mcpServers: {} },
      },
      doctorCheck: null,
    }),
  ),
);

function wrap(
  ui: ReactNode,
  mcpAct = vi.fn().mockResolvedValue(true),
  mcpAdd = vi.fn().mockResolvedValue({ name: "x", next: "ready" }),
  mcpLogin = vi.fn().mockResolvedValue({ name: "atlassian", mode: "browser", state: "waiting", link: "", error: "" }),
  items: McpCatalogItem[] = catalog,
  mcpPlugin = vi.fn().mockResolvedValue({ name: "plugin:datadog:datadog", next: "login" }),
) {
  const api = new HttpStudioApi("");
  const qc = createStudioQueryClient();
  qc.setDefaultOptions({ queries: { retry: false } });
  qc.setQueryData(queryKeys.mcp(project.id), payload);
  qc.setQueryData(queryKeys.mcp(null), machine);
  qc.setQueryData(queryKeys.projects, [project]);
  qc.setQueryData(queryKeys.mcpCatalog(project.id), items);
  qc.setQueryData(queryKeys.mcpCatalog(null), items);
  qc.setQueryData(queryKeys.mcpIcons, {});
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
    mcpAct,
    mcpAdd,
    mcpLogin,
    mcpPlugin,
    ragExpose: vi.fn().mockResolvedValue({
      expose: {
        enabled: false,
        transport: "stdio",
        host: "127.0.0.1",
        port: 8765,
        tokenEnv: "ORCH_MCP_RAG_TOKEN_DEMO",
      },
      tokenEnv: "ORCH_MCP_RAG_TOKEN_DEMO",
      tokenStored: false,
      tokenSet: false,
      snippets: {
        claudeDesktopStdio: { mcpServers: { "orch-rag": { command: "orch", args: ["mcp", "serve"] } } },
        claudeDesktopHttp: { mcpServers: {} },
        claudeCodeStdio: { mcpServers: { "orch-rag": { command: "orch", args: ["mcp", "serve"] } } },
        claudeCodeHttp: { mcpServers: {} },
      },
      doctorCheck: null,
    }),
    ragExposeUpdate: vi.fn().mockResolvedValue({
      expose: { enabled: true, transport: "stdio", host: "127.0.0.1", port: 8765, tokenEnv: "ORCH_MCP_RAG_TOKEN_DEMO" },
      tokenEnv: "ORCH_MCP_RAG_TOKEN_DEMO",
      tokenStored: true,
      tokenSet: true,
      snippets: {
        claudeDesktopStdio: { mcpServers: {} },
        claudeDesktopHttp: { mcpServers: {} },
        claudeCodeStdio: { mcpServers: {} },
        claudeCodeHttp: { mcpServers: {} },
      },
      doctorCheck: { key: "rag-mcp-expose", ok: true, detail: "ok" },
    }),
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

  it("knows what adding a catalog server needs and filters the catalog", () => {
    expect(catalog.map(addNeeds)).toEqual(["values", "login", "nothing"]);
    expect(catalog.filter((c) => matchesCatalog(c, "jira", "all"))).toEqual([]);
    expect(catalog.filter((c) => matchesCatalog(c, "", "tasks")).map((c) => c.id)).toEqual(["atlassian"]);
  });

  it("reads the mcpServers block a README gives", () => {
    const parsed = parseMcpJson(
      '{"mcpServers": {"db": {"command": "npx", "args": ["-y", "pg"], "env": {"DATABASE_URL": "x"}}}}',
    );
    expect(parsed).toMatchObject({ name: "db", transport: "stdio", command: "npx", args: ["-y", "pg"] });
    expect(parsed?.keys).toEqual([{ name: "DATABASE_URL", var: "" }]);
    expect(parseMcpJson("not json")).toBeNull();
    expect(
      parseMcpJson("{\u201cmcpServers\u201d: {\u201cdocs\u201d: {\u201curl\u201d: \u201chttps://x/mcp\u201d}}}"),
    ).toMatchObject({
      name: "docs",
      transport: "http",
      url: "https://x/mcp",
    });
  });
});

describe("MCP screen", () => {
  it("shows Expose this RAG panel with copy-ready snippets", async () => {
    render(wrap(<McpPage project="demo" />));
    const desktop = await screen.findByTestId("mcp-desktop");
    fireEvent.click(within(desktop).getByText(/Expose this RAG/i));
    expect(await within(desktop).findByTestId("mcp-expose-panel")).toBeTruthy();
    expect(within(desktop).getByTestId("mcp-expose-snippet-stdio")).toBeTruthy();
  });

  it("lists a project's servers by origin, flags the one that needs you and opens its tools", async () => {
    const act = vi.fn().mockResolvedValue(true);
    render(wrap(<McpPage project="demo" />, act));
    const desktop = await screen.findByTestId("mcp-desktop");
    await waitFor(() => expect(within(desktop).getByText("github")).toBeTruthy());
    expect(within(desktop).getByText("1 server needs you")).toBeTruthy();
    expect(within(desktop).getByText("ORCH_MCP_PG_URL")).toBeTruthy();
    expect(within(desktop).getByRole("switch", { name: "Use github in this project" })).toBeTruthy();

    fireEvent.click(within(desktop).getByText("github"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("list_issues")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("switch", { name: "Allow create_issue for the agents" }));
    expect(act).toHaveBeenCalledWith("demo", "github", "tool", { tool: "create_issue", allowed: true });
  });

  it("without a project shows the developer's own servers, with no project switches", async () => {
    render(wrap(<McpPage project={null} />));
    const desktop = await screen.findByTestId("mcp-desktop");
    await waitFor(() => expect(within(desktop).getByText("pg")).toBeTruthy());
    expect(within(desktop).queryByText("github")).toBeNull();
    expect(within(desktop).getByText("Your servers, for every project")).toBeTruthy();
    expect(within(desktop).queryByRole("switch")).toBeNull();
  });

  it("adds a server the way it asks: a form for its key, at once for the rest, and a sign-in after", async () => {
    const add = vi.fn().mockResolvedValue({ name: "atlassian", next: "login" });
    render(wrap(<McpPage project={null} />, undefined, add));
    const desktop = await screen.findByTestId("mcp-desktop");
    fireEvent.click(within(desktop).getAllByRole("button", { name: /Add MCP server/ })[0]);
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByTestId("mcp-card").length).toBe(3);
    expect(within(dialog).getByRole("img", { name: "GitHub" })).toBeTruthy();

    const github = within(dialog).getAllByTestId("mcp-card")[0];
    fireEvent.click(within(github).getByRole("button", { name: /^Add$/ }));
    dialog = await screen.findByRole("dialog");
    const token = within(dialog).getByLabelText("GitHub personal access token") as HTMLInputElement;
    expect(token.type).toBe("password");
    fireEvent.change(token, { target: { value: "ghp_x" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add and test" }));
    await waitFor(() =>
      expect(add).toHaveBeenCalledWith(
        null,
        expect.objectContaining({ catalog: "github", values: { token: "ghp_x" } }),
      ),
    );

    fireEvent.click(within(desktop).getAllByRole("button", { name: /Add MCP server/ })[0]);
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(within(dialog).getAllByTestId("mcp-card")[1]).getByRole("button", { name: /^Add$/ }));
    await waitFor(() => expect(add).toHaveBeenLastCalledWith(null, expect.objectContaining({ catalog: "atlassian" })));
  });

  it("signs in through Claude Code in three steps, with a link for another computer", async () => {
    const login = vi.fn().mockResolvedValue({
      name: "github",
      mode: "browser",
      state: "waiting",
      link: "https://auth.example.com/x",
      error: "",
    });
    render(wrap(<McpSignInDialog pid={null} server={github} onClose={() => {}} />, undefined, undefined, login));
    const steps = await screen.findByTestId("mcp-signin");
    await waitFor(() =>
      expect(steps.querySelector('[data-step="now"]')?.textContent).toContain("Sign in and allow access"),
    );
    expect(login).toHaveBeenCalledWith(null, "github", "", { mode: "browser" });
    expect(screen.getByRole("link", { name: /Open again/ }).getAttribute("href")).toBe("https://auth.example.com/x");
    fireEvent.click(screen.getByRole("button", { name: /another computer/ }));
    fireEvent.click(screen.getByRole("button", { name: "Get a sign-in link" }));
    expect(login).toHaveBeenLastCalledWith(null, "github", "", { mode: "link" });
  });

  it("signs in as Orch Studio, shows where the browser comes back, and falls back to Claude Code", async () => {
    const login = vi.fn().mockResolvedValue({
      name: "github",
      mode: "browser",
      state: "waiting",
      link: "https://auth.example.com/x",
      error: "",
      by: "orch",
      redirect: "http://127.0.0.1:47318/api/mcp/oauth/callback",
    });
    render(wrap(<McpSignInDialog pid={null} server={github} onClose={() => {}} />, undefined, undefined, login));
    expect(await screen.findByText("In the browser the app shows as Orch Studio")).toBeTruthy();
    expect(screen.getByText("Comes back to Orch Studio by itself")).toBeTruthy();
    expect(screen.getByText("http://127.0.0.1:47318/api/mcp/oauth/callback")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign in through Claude Code" }));
    expect(login).toHaveBeenLastCalledWith(null, "github", "", { mode: "browser", via: "claude" });
  });

  it("asks for the app a service signs in only, with where to create it", async () => {
    const asana = item({
      id: "asana",
      name: "Asana",
      icon: "asana",
      category: "tasks",
      oauth: true,
      oauthClient: true,
      redirect: "http://127.0.0.1:47318/api/mcp/oauth/callback",
      setupUrl: "https://app.asana.com/0/my-apps",
      inputs: [
        { id: "client_id", prompt: "Client ID of your Asana MCP app", type: "string", required: true },
        { id: "client_secret", prompt: "Client secret of your Asana MCP app", type: "secret", required: true },
      ],
    });
    render(wrap(<McpPage project={null} />, undefined, undefined, undefined, [asana]));
    const desktop = await screen.findByTestId("mcp-desktop");
    fireEvent.click(within(desktop).getAllByRole("button", { name: /Add MCP server/ })[0]);
    let dialog = await screen.findByRole("dialog");
    const card = (await within(dialog).findAllByTestId("mcp-card")).find((c) => c.textContent?.includes("Asana"));
    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: /^Add$/ }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Asana signs in only apps you register")).toBeTruthy();
    expect(
      within(dialog)
        .getByRole("link", { name: /Create the app/ })
        .getAttribute("href"),
    ).toBe("https://app.asana.com/0/my-apps");
    const back = within(dialog).getByRole("textbox", {
      name: "Return address (paste it in Asana)",
    }) as HTMLInputElement;
    expect(back.value).toBe("http://127.0.0.1:47318/api/mcp/oauth/callback");
    expect(within(dialog).getByRole("button", { name: "Copy the return address" })).toBeTruthy();
  });

  it("shows who signed in, how the agent gets the token, and signs out", async () => {
    Object.assign(github, {
      auth: { by: "orch", issuer: "https://auth.github.com", expiresAt: 0, signedInAt: 0, renews: true },
    });
    try {
      const act = vi.fn().mockResolvedValue(true);
      render(wrap(<McpPage project="demo" />, act));
      fireEvent.click(within(await screen.findByTestId("mcp-desktop")).getByText("github"));
      const block = await screen.findByTestId("mcp-auth");
      expect(block.textContent).toContain("Orch Studio · auth.github.com");
      expect(block.textContent).toContain("orch mcp token");
      fireEvent.click(within(block).getByRole("button", { name: "Sign out" }));
      await waitFor(() => expect(act).toHaveBeenCalledWith("demo", "github", "signout", {}, "ui.mcp.auth.signed.out"));
    } finally {
      Object.assign(github, { auth: null });
    }
  });

  it("installs a plugin through Claude Code after showing what it brings, hooks first", async () => {
    const plugin = vi.fn().mockResolvedValue({ name: null, next: "ready" });
    render(wrap(<McpPage project={null} />, undefined, undefined, undefined, catalog, plugin));
    const desktop = await screen.findByTestId("mcp-desktop");
    fireEvent.click(within(desktop).getAllByRole("button", { name: /Add MCP server/ })[0]);
    let dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: /^Plugins/ }));
    const card = await within(dialog).findByTestId("mcp-plugin");
    expect(within(card).getByRole("img", { name: "Datadog" })).toBeTruthy();
    expect(within(card).getByText("Hooks")).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: /^Install$/ }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("This plugin has hooks")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: /Only this project/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Install plugin" }));
    await waitFor(() =>
      expect(plugin).toHaveBeenCalledWith(null, "install", {
        plugin: "datadog@claude-plugins-official",
        scope: "user",
      }),
    );
  });

  it("keeps a missing key in the keychain from the server details", async () => {
    const act = vi.fn().mockResolvedValue(true);
    render(wrap(<McpPage project="demo" />, act));
    const desktop = await screen.findByTestId("mcp-desktop");
    fireEvent.click(within(desktop).getByText("pg"));
    const dialog = await screen.findByRole("dialog");
    const field = within(dialog).getByLabelText("Value of ORCH_MCP_PG_URL") as HTMLInputElement;
    expect(field.type).toBe("password");
    fireEvent.change(field, { target: { value: "postgres://x" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(act).toHaveBeenCalledWith(
        "demo",
        "pg",
        "secret",
        { var: "ORCH_MCP_PG_URL", value: "postgres://x" },
        "ui.mcp.key.saved",
      ),
    );
  });

  it("replaces a key kept in the keychain, but not one from the environment", async () => {
    const key = github.keys[0];
    Object.assign(key, { stored: true });
    try {
      const act = vi.fn().mockResolvedValue(true);
      render(wrap(<McpPage project="demo" />, act));
      const desktop = await screen.findByTestId("mcp-desktop");
      fireEvent.click(within(desktop).getByText("github"));
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).queryByLabelText("Value of ORCH_MCP_GITHUB_TOKEN")).toBeNull();
      fireEvent.click(within(dialog).getByRole("button", { name: "Replace" }));
      fireEvent.change(within(dialog).getByLabelText("Value of ORCH_MCP_GITHUB_TOKEN"), { target: { value: "new" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
      await waitFor(() =>
        expect(act).toHaveBeenCalledWith(
          "demo",
          "github",
          "secret",
          { var: "ORCH_MCP_GITHUB_TOKEN", value: "new" },
          "ui.mcp.key.saved",
        ),
      );
    } finally {
      Object.assign(key, { stored: false });
    }
    cleanup();
    render(wrap(<McpPage project="demo" />));
    fireEvent.click(within(await screen.findByTestId("mcp-desktop")).getByText("github"));
    expect(within(await screen.findByRole("dialog")).queryByRole("button", { name: "Replace" })).toBeNull();
  });
});
