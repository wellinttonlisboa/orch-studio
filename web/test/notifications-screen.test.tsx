/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import type { Studio } from "../src/application/studio.ts";
import { bellBadge, type NotificationsResponse } from "../src/domain/notifications.ts";
import { QueryClient } from "@tanstack/react-query";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { notificationsResponse as notificationsSchema } from "../src/infrastructure/schemas.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { NotificationsPage } from "../src/ui/pages/notifications/NotificationsPage.tsx";
import { NotificationsBell } from "../src/ui/pages/notifications/NotificationsBell.tsx";
import { setLang } from "../src/ui/i18n/index.ts";
import { href, navigate } from "../src/ui/router/index.ts";

const payload = notificationsSchema.parse({
  items: [
    {
      id: "demo/33/you",
      pid: "demo",
      projectName: "orch-demo",
      card: "33",
      title: "Pagamento por Pix",
      text: "Validar 2 de 5 critérios em homologação",
      kind: "you",
      type: "Validar em homologação",
      since: "2026-12-13T10:00:00",
      ageSeconds: 720,
      day: "Hoje",
      groupKey: null,
      unread: true,
      href: "/p/demo/c/33",
    },
    {
      id: "demo/32/blocked",
      pid: "demo",
      projectName: "orch-demo",
      card: "32",
      title: "Exportar CSV",
      text: "Parou: limite do Claude",
      kind: "bad",
      type: "Card parado · limite do Claude",
      since: "2026-12-13T09:00:00",
      ageSeconds: 1500,
      day: "Hoje",
      groupKey: null,
      unread: true,
      href: "/p/demo/c/32",
    },
    {
      id: "demo/31/delivered",
      pid: "demo",
      projectName: "orch-demo",
      card: "31",
      title: "Somar dois números",
      text: "Entregue em produção",
      kind: "ok",
      type: "Entregue",
      since: "2026-12-13T08:00:00",
      ageSeconds: 5000,
      day: "Hoje",
      groupKey: null,
      unread: false,
      href: "/p/demo/c/31",
    },
  ],
  total: 3,
  unread: 2,
  actionUnread: 2,
  filter: "all",
  counts: { all: 3, unread: 2, needsYou: 1 },
  actionError: true,
  nextCursor: null,
  group: "none",
  groups: [],
});

type Row = (typeof payload.items)[number];
let pageSize = 30;
let requested: string[] = [];

/** Mimics GET /api/notifications: filters, counts and cursor paging are done by the API. */
/** Mimics the API grouping: orders items so each group is contiguous and returns full group totals. */
function grouped(items: Row[], group: string) {
  if (group !== "date" && group !== "project")
    return { items: items.map((n) => ({ ...n, groupKey: null })), groups: [] };
  const keyOf = (n: Row) =>
    group === "project" ? n.pid : n.day === "Hoje" ? "today" : n.day === "Ontem" ? "yesterday" : "before";
  const order: string[] = [];
  const buckets = new Map<string, Row[]>();
  for (const n of items) {
    const k = keyOf(n);
    if (!buckets.has(k)) {
      order.push(k);
      buckets.set(k, []);
    }
    buckets.get(k)!.push({ ...n, groupKey: k });
  }
  return {
    items: order.flatMap((k) => buckets.get(k)!),
    groups: order.map((k) => ({
      key: k,
      label: group === "project" ? (buckets.get(k)![0]!.projectName ?? k) : null,
      total: buckets.get(k)!.length,
    })),
  };
}

function page(items: Row[], url: URL) {
  const filter = (url.searchParams.get("filter") ?? "all") as "all" | "unread" | "needsYou";
  const limit = Number(url.searchParams.get("limit") ?? pageSize);
  const offset = Number(url.searchParams.get("cursor") ?? 0);
  const filtered =
    filter === "unread"
      ? items.filter((n) => n.unread)
      : filter === "needsYou"
        ? items.filter((n) => n.kind === "you")
        : items;
  const group = url.searchParams.get("group") ?? "none";
  const { items: matching, groups } = grouped(filtered, group);
  const unreadActions = items.filter((n) => n.unread && n.kind !== "ok");
  const end = offset + Math.min(limit, pageSize);
  return {
    items: matching.slice(offset, end),
    filter,
    group,
    groups,
    total: matching.length,
    counts: {
      all: items.length,
      unread: items.filter((n) => n.unread).length,
      needsYou: items.filter((n) => n.kind === "you").length,
    },
    unread: items.filter((n) => n.unread).length,
    actionUnread: unreadActions.length,
    actionError: unreadActions.some((n) => n.kind === "bad"),
    nextCursor: end < matching.length ? String(end) : null,
  };
}

let store: Row[] = structuredClone(payload.items);

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test-token");
  const studio = { api } as unknown as Studio;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  return (
    <QueryClientProvider client={qc}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

const server = setupServer(
  http.get("/api/notifications", ({ request }) => {
    requested.push(request.url);
    return HttpResponse.json(page(store, new URL(request.url)));
  }),
  http.post("/api/notifications/read", async ({ request }) => {
    const body = (await request.json()) as { id?: string; all?: boolean };
    if (body.all) {
      store = store.map((n) => ({ ...n, unread: false }));
    } else if (body.id) {
      store = store.map((n) => (n.id === body.id ? { ...n, unread: false } : n));
    }
    return HttpResponse.json(page(store, new URL("http://x/api/notifications")));
  }),
);

beforeAll(() => {
  server.listen();
});
beforeEach(() => {
  setLang("pt");
});
afterEach(() => {
  cleanup();
  store = structuredClone(payload.items);
  pageSize = 30;
  requested = [];
  server.resetHandlers();
  localStorage.removeItem("orch:in-app-bell");
});
afterAll(() => server.close());

describe("notifications domain", () => {
  it("bell badge marks error actions in red", () => {
    const b = bellBadge(payload);
    expect(b.count).toBe(2);
    expect(b.tone).toBe("error");
  });
});

describe("NotificationsPage", () => {
  it("shows grouped list", async () => {
    render(wrap(<NotificationsPage />));
    await waitFor(() => expect(screen.getAllByText("Pagamento por Pix").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Exportar CSV").length).toBeGreaterThan(0);
  });

  it("mobile layout shows swipe tabs shell", async () => {
    render(wrap(<NotificationsPage />));
    const mobile = await waitFor(() => screen.getByTestId("notif-mobile"));
    expect(within(mobile).getAllByText("Pagamento por Pix").length).toBeGreaterThan(0);
  });

  it("mobile layout includes colour legend control", async () => {
    setLang("en");
    render(wrap(<NotificationsPage />));
    const mobile = await waitFor(() => screen.getByTestId("notif-mobile"));
    expect(within(mobile).getByRole("button", { name: /Color strip legend/i })).toBeTruthy();
  });

  it("loading state", () => {
    server.use(
      http.get("/api/notifications", async () => {
        await new Promise((r) => setTimeout(r, 60_000));
        return HttpResponse.json(payload);
      }),
    );
    render(wrap(<NotificationsPage />));
    expect(document.querySelector(".notif-page--loading")).toBeTruthy();
  });

  it("error state", async () => {
    server.use(http.get("/api/notifications", () => HttpResponse.json({ error: "falha" }, { status: 500 })));
    render(wrap(<NotificationsPage />));
    await waitFor(() => expect(screen.getAllByText(/Não foi possível carregar/).length).toBeGreaterThan(0), {
      timeout: 8000,
    });
  });

  it("shows the unread summary row with the bulk action above the list, and no header action", async () => {
    render(wrap(<NotificationsPage />));
    const desktop = await waitFor(() => screen.getByTestId("notif-desktop"));
    await waitFor(() => expect(within(desktop).getByText("2 não lidas")).toBeTruthy());
    const markAll = within(desktop).getByRole("button", { name: "Marcar todas como lidas" });
    expect(markAll).not.toBeDisabled();
    expect(within(desktop).getAllByRole("button", { name: "Marcar todas como lidas" })).toHaveLength(1);
    expect(markAll.closest("[data-list-summary]")).toBeTruthy();
    expect(desktop.querySelector("h2")!.parentElement!.parentElement!.querySelector("button")).toBeNull();
  });

  it("marking all as read hides the summary row", async () => {
    render(wrap(<NotificationsPage />));
    const desktop = await waitFor(() => screen.getByTestId("notif-desktop"));
    fireEvent.click(await within(desktop).findByRole("button", { name: "Marcar todas como lidas" }));
    await waitFor(() => expect(within(desktop).queryByRole("button", { name: "Marcar todas como lidas" })).toBeNull());
    expect(desktop.querySelector("[data-list-summary]")).toBeNull();
  });

  it("filters sit in the toolbar with a Group menu at the right and filled count badges", async () => {
    render(wrap(<NotificationsPage />));
    const desktop = await waitFor(() => screen.getByTestId("notif-desktop"));
    const bar = await waitFor(() => {
      const el = desktop.querySelector("[data-list-toolbar]");
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    expect(within(bar).getByRole("radio", { name: "Precisa de você" })).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "Agrupar: Data" })).toBeTruthy();
    expect(within(bar).getByText("1").className).toContain("bg-[#f5c46a]");
  });

  it("empty state is a compact strip and shows no summary row", async () => {
    server.use(
      http.get("/api/notifications", () =>
        HttpResponse.json(page([], new URL("http://x/api/notifications")) satisfies NotificationsResponse),
      ),
    );
    render(wrap(<NotificationsPage />));
    const desktop = await waitFor(() => screen.getByTestId("notif-desktop"));
    await waitFor(() => expect(within(desktop).getByText("Tudo em dia")).toBeTruthy());
    expect(desktop.querySelector("[data-list-summary]")).toBeNull();
    expect(desktop.querySelector(".border-dashed")).toBeNull();
  });

  it("mobile layout has the group menu and a 44px summary action, with no disabled buttons", async () => {
    render(wrap(<NotificationsPage />));
    const mobile = await waitFor(() => screen.getByTestId("notif-mobile"));
    expect(within(mobile).getByRole("button", { name: "Agrupar: Data" })).toBeTruthy();
    const actions = within(mobile).getAllByRole("button", { name: "Marcar todas como lidas" });
    expect(actions.length).toBeGreaterThan(0);
    for (const a of actions) {
      expect(a).not.toBeDisabled();
      expect(a.className).toContain("mobile-touch");
    }
    expect(mobile.querySelectorAll("button:disabled")).toHaveLength(0);
  });

  it("empty state", async () => {
    server.use(
      http.get("/api/notifications", () =>
        HttpResponse.json(page([], new URL("http://x/api/notifications")) satisfies NotificationsResponse),
      ),
    );
    render(wrap(<NotificationsPage />));
    await waitFor(() => expect(screen.getAllByText("Tudo em dia").length).toBeGreaterThan(0));
  });
});

describe("Notifications API filtering and paging", () => {
  it("asks the API for the chosen filter and shows only what the API returns", async () => {
    render(wrap(<NotificationsPage />));
    const desktop = await waitFor(() => screen.getByTestId("notif-desktop"));
    await waitFor(() => expect(within(desktop).getByText("Somar dois números")).toBeTruthy());
    expect(requested.some((u) => u.includes("filter=all"))).toBe(true);
    fireEvent.click(within(desktop).getByRole("radio", { name: "Não lidas" }));
    await waitFor(() => expect(requested.some((u) => u.includes("filter=unread"))).toBe(true));
    await waitFor(() => expect(within(desktop).queryByText("Somar dois números")).toBeNull());
    fireEvent.click(within(desktop).getByRole("radio", { name: "Precisa de você" }));
    await waitFor(() => expect(requested.some((u) => u.includes("filter=needsYou"))).toBe(true));
    await waitFor(() => expect(within(desktop).queryByText("Exportar CSV")).toBeNull());
    expect(within(desktop).getByText("Pagamento por Pix")).toBeTruthy();
  });

  it("loads the next page from the API with Load more", async () => {
    pageSize = 2;
    render(wrap(<NotificationsPage />));
    const desktop = await waitFor(() => screen.getByTestId("notif-desktop"));
    await waitFor(() => expect(within(desktop).getByText("Exportar CSV")).toBeTruthy());
    expect(within(desktop).queryByText("Somar dois números")).toBeNull();
    fireEvent.click(within(desktop).getByRole("button", { name: "Carregar mais" }));
    await waitFor(() => expect(within(desktop).getByText("Somar dois números")).toBeTruthy());
    expect(requested.some((u) => u.includes("cursor=2"))).toBe(true);
    expect(within(desktop).queryByRole("button", { name: "Carregar mais" })).toBeNull();
  });
});

describe("Notifications API grouping", () => {
  it("asks the API for the group and shows the full group total from the API while paging", async () => {
    pageSize = 1;
    render(wrap(<NotificationsPage />));
    const desktop = await waitFor(() => screen.getByTestId("notif-desktop"));
    await waitFor(() => expect(within(desktop).getByText("Pagamento por Pix")).toBeTruthy());
    expect(requested.some((u) => u.includes("group=date"))).toBe(true);
    // Only one item of "Hoje" is loaded, but the header shows the API total for the whole group.
    const head = within(desktop).getByText("Hoje").parentElement!;
    expect(head.textContent).toContain("3");
    expect(within(desktop).getByRole("button", { name: "Agrupar: Data" })).toBeTruthy();
  });
});

describe("NotificationsBell", () => {
  it("popover with unread items", async () => {
    render(wrap(<NotificationsBell />));
    await waitFor(() => expect(screen.getByLabelText(/Notificações/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/Notificações/));
    await waitFor(() => expect(screen.getByText("Pagamento por Pix")).toBeTruthy());
  });

  it("View all opens the Notifications page and closes the popover", async () => {
    render(wrap(<NotificationsBell />));
    await waitFor(() => expect(screen.getByLabelText(/Notificações/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/Notificações/));
    fireEvent.click(await screen.findByRole("button", { name: "Ver todas" }));
    await waitFor(() => expect(window.location.pathname).toBe(href.notifications()));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Notificações" })).toBeNull());
  });

  it("closes the popover when the route changes while it is open", async () => {
    render(wrap(<NotificationsBell />));
    await waitFor(() => expect(screen.getByLabelText(/Notificações/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/Notificações/));
    await screen.findByRole("dialog", { name: "Notificações" });
    navigate(href.projects());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Notificações" })).toBeNull());
  });

  it("asks the API for unread notifications and its Mark all as read is never disabled", async () => {
    render(wrap(<NotificationsBell />));
    await waitFor(() => expect(screen.getByLabelText(/Notificações/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/Notificações/));
    const pop = await screen.findByRole("dialog", { name: "Notificações" });
    expect(requested.some((u) => u.includes("filter=unread"))).toBe(true);
    expect(within(pop).queryByText("Somar dois números")).toBeNull();
    expect(within(pop).getByRole("button", { name: "Marcar todas como lidas" })).not.toBeDisabled();
  });

  it("empty popover when all read", async () => {
    server.use(
      http.get("/api/notifications", () =>
        HttpResponse.json(
          page(
            payload.items.map((n) => ({ ...n, unread: false })),
            new URL("http://x/api/notifications?filter=unread"),
          ),
        ),
      ),
    );
    render(wrap(<NotificationsBell />));
    await waitFor(() => expect(screen.getByLabelText(/Notificações/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/Notificações/));
    await waitFor(() => expect(screen.getByText("Tudo em dia")).toBeTruthy());
  });
});
