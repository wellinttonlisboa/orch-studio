/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Studio } from "../src/application/studio.ts";
import { TerminalHub } from "../src/application/terminals.ts";
import type { JournalRow } from "../src/domain/terminal.ts";
import { journalSearch } from "../src/domain/terminal.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { setLang } from "../src/ui/i18n/index.ts";
import { JournalView } from "../src/ui/pages/Terminal.tsx";

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: vi.fn(() => "desktop" as const),
}));

import { useViewportTier } from "../src/ui/shell/viewport.ts";

const row = (id: string, over: Partial<JournalRow> = {}): JournalRow => ({
  id,
  ts: "2026-12-14T10:00:00Z",
  who: "developer",
  name: "Ana",
  command: `echo ${id}`,
  where: "/tmp",
  terminal: "t1",
  card: "",
  cardTitle: "",
  result: "sent",
  seconds: null,
  origin: "terminal",
  project: "p1",
  projectName: "calculator",
  detail: {},
  ...over,
});

const asked: URLSearchParams[] = [];
const server = setupServer(
  http.get("/api/projects", () => HttpResponse.json([])),
  http.get("/api/terminals/journal/options", () =>
    HttpResponse.json({
      projects: [
        { id: "p1", name: "calculator", count: 3 },
        { id: "p2", name: "phone", count: 1 },
      ],
      cards: [{ key: "p1/38", project: "p1", projectName: "calculator", card: "38", title: "Pix", count: 2 }],
    }),
  ),
  http.get("/api/terminals/journal", ({ request }) => {
    const params = new URL(request.url).searchParams;
    asked.push(params);
    if (params.get("actor") === "agent")
      return HttpResponse.json({ rows: [], total: 0, offset: 0, limit: 100, nextOffset: null });
    if (params.get("offset") === "1")
      return HttpResponse.json({
        rows: [row("2", { result: "failed" })],
        total: 2,
        offset: 1,
        limit: 1,
        nextOffset: null,
      });
    return HttpResponse.json({ rows: [row("1", { result: "ok" })], total: 2, offset: 0, limit: 1, nextOffset: 1 });
  }),
);

beforeAll(() => {
  setLang("en");
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  asked.length = 0;
  vi.mocked(useViewportTier).mockReturnValue("desktop");
});
afterAll(() => server.close());

function view(over: { term?: string | null; hideToolbar?: boolean; mobileDetail?: boolean } = {}) {
  const hub = new TerminalHub(new HttpStudioApi(""));
  const studio = { api: new HttpStudioApi(""), terminals: hub, watch: () => () => {}, toast: vi.fn() };
  const ui: ReactNode = (
    <JournalView
      term={over.term ?? null}
      hideToolbar={over.hideToolbar}
      mobileDetail={over.mobileDetail}
      onClose={vi.fn()}
      onFilterTerm={vi.fn()}
      onTerminal={vi.fn()}
      onNew={vi.fn()}
    />
  );
  return render(
    <QueryClientProvider client={createStudioQueryClient()}>
      <StudioProvider studio={studio as unknown as Studio}>{ui}</StudioProvider>
    </QueryClientProvider>,
  );
}

describe("Journal filter panel", () => {
  it("shows the panel, the sort menu and a filled result badge, with no reset while nothing is on", async () => {
    view();
    const panel = screen.getByRole("complementary", { name: "Filters" });
    expect(within(panel).getByRole("searchbox", { name: "Search command" })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Projects" })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Cards" })).toBeInTheDocument();
    expect(within(panel).getByRole("radio", { name: "All" })).toHaveAttribute("data-state", "on");
    expect(screen.getByRole("button", { name: /Sort: Newest/ })).toBeInTheDocument();
    expect(await screen.findByText("Done")).toHaveClass("bg-ok");
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Clear filters/ })).toBeNull();
    expect(screen.queryByText("Who: Agents")).toBeNull();
    expect(screen.getByText("Showing 1–1 of 2 rows")).toBeInTheDocument();
  });

  it("asks the server for the filter, shows empty state with one Clear filters, and resets from the sidebar icon", async () => {
    const user = userEvent.setup();
    view();
    await screen.findByText("echo 1");
    await user.click(screen.getByRole("radio", { name: "Agents" }));
    await waitFor(() => expect(asked.some((p) => p.get("actor") === "agent")).toBe(true));
    expect(await screen.findByText("No rows with these filters")).toBeInTheDocument();
    expect(screen.queryByText("Who: Agents")).toBeNull();
    const panel = screen.getByRole("complementary", { name: "Filters" });
    expect(within(panel).getByRole("button", { name: "Reset filters" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Clear filters/ })).toHaveLength(1);
    await user.click(within(panel).getByRole("button", { name: "Reset filters" }));
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
    expect(await screen.findByText("echo 1")).toBeInTheDocument();
  });

  it("collapses the sidebar from the toolbar and shows an active count on the filter toggle", async () => {
    const user = userEvent.setup();
    view();
    await screen.findByText("echo 1");
    await user.click(screen.getByRole("radio", { name: "Agents" }));
    expect(screen.getByRole("button", { name: "Hide filters" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide filters" }));
    expect(screen.queryByRole("complementary", { name: "Filters" })).toBeNull();
    const toggle = screen.getByRole("button", { name: "Filters, 1 active" });
    await user.click(toggle);
    expect(screen.getByRole("complementary", { name: "Filters" })).toBeInTheDocument();
  });

  it("opens filters in a sheet on narrow viewports", async () => {
    vi.mocked(useViewportTier).mockReturnValue("phone");
    const user = userEvent.setup();
    view({ mobileDetail: true });
    await screen.findByText("echo 1");
    expect(screen.queryByRole("complementary", { name: "Filters" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show filters" }));
    const sheet = await screen.findByRole("dialog", { name: "Filters" });
    expect(within(sheet).getByRole("searchbox", { name: "Search command" })).toBeInTheDocument();
  });

  it("chooses projects in the combobox, prunes cards scope caption, and sends repeated filters", async () => {
    const user = userEvent.setup();
    view();
    await screen.findByText("echo 1");
    await user.click(screen.getByRole("button", { name: "Projects" }));
    const options = await screen.findAllByRole("option");
    await user.click(options.find((o) => o.textContent?.startsWith("calculator"))!);
    await user.click(options.find((o) => o.textContent?.startsWith("phone"))!);
    await waitFor(() => expect(asked.some((p) => p.getAll("project").join() === "p1,p2")).toBe(true));
    expect(screen.queryByText("Project: calculator")).toBeNull();
    expect(screen.getByRole("button", { name: /^Projects: calculator, phone/ }).textContent).toContain("+1");
    await user.click(screen.getByRole("button", { name: "Cards" }));
    expect(await screen.findByText("Showing cards from 2 selected projects")).toBeInTheDocument();
  });

  it("aligns the table header row with the detail drawer header when a row is selected", async () => {
    const user = userEvent.setup();
    view();
    await user.click(await screen.findByText("echo 1"));
    const tableHead = document.querySelector(".journal-table-head-row");
    const detailHead = document.querySelector(".journal-detail-head");
    expect(tableHead).not.toBeNull();
    expect(detailHead).not.toBeNull();
    for (const token of ["min-h-10", "box-border", "border-b", "border-line"]) {
      expect(tableHead!.className).toContain(token);
      expect(detailHead!.className).toContain(token);
    }
  });

  it("loads the next page from the server and keeps the footer apart from the rows", async () => {
    const user = userEvent.setup();
    view();
    await screen.findByText("echo 1");
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("echo 2")).toBeInTheDocument();
    expect(asked.some((p) => p.get("offset") === "1")).toBe(true);
    expect(screen.getByText("Showing 1–2 of 2 rows")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(screen.getByText("Failed")).toHaveClass("bg-bad");
    const table = screen.getByRole("table", { name: "Journal" });
    expect(table.contains(screen.getByText("Showing 1–2 of 2 rows"))).toBe(false);
  });

  it("filters one terminal on the server", async () => {
    view({ term: "t9", hideToolbar: true });
    await waitFor(() => expect(asked.some((p) => p.get("terminal") === "t9")).toBe(true));
    expect(screen.queryByRole("complementary", { name: "Filters" })).toBeNull();
  });

  it("builds the query string with repeated keys", () => {
    const search = journalSearch({
      projects: ["p1", ""],
      cards: ["p1/38"],
      actor: "developer",
      terminal: null,
      q: " make ",
      sort: "cost",
      offset: 100,
      limit: 100,
    });
    expect(search).toBe("project=p1&project=&card=p1%2F38&actor=developer&q=make&sort=cost&limit=100&offset=100");
  });
});
