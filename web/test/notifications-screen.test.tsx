/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import type { Studio } from "../src/application/studio.ts";
import {
  bellBadge,
  filterNotifications,
  groupNotifications,
  type NotificationsResponse,
} from "../src/domain/notifications.ts";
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
      unread: false,
      href: "/p/demo/c/31",
    },
  ],
  total: 3,
  unread: 2,
  actionUnread: 2,
});

let store = structuredClone(payload);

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
  http.get("/api/notifications", () => HttpResponse.json(store)),
  http.post("/api/notifications/read", async ({ request }) => {
    const body = (await request.json()) as { id?: string; all?: boolean };
    if (body.all) {
      store = {
        ...store,
        items: store.items.map((n) => ({ ...n, unread: false })),
        unread: 0,
        actionUnread: 0,
      };
    } else if (body.id) {
      store = {
        ...store,
        items: store.items.map((n) => (n.id === body.id ? { ...n, unread: false } : n)),
        unread: store.items.filter((n) => n.id !== body.id && n.unread).length,
        actionUnread: store.items.filter((n) => n.id !== body.id && n.unread && n.kind !== "ok").length,
      };
    }
    return HttpResponse.json(store);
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
  store = structuredClone(payload);
  server.resetHandlers();
  localStorage.removeItem("orch:in-app-bell");
});
afterAll(() => server.close());

describe("notifications domain", () => {
  it("filters unread and needs-you", () => {
    expect(filterNotifications(payload.items, "naolidas")).toHaveLength(2);
    expect(filterNotifications(payload.items, "voce")).toHaveLength(1);
  });
  it("groups by date and project", () => {
    expect(groupNotifications(payload.items, "data")[0]![0]).toBe("Hoje");
    expect(groupNotifications(payload.items, "projeto")[0]![0]).toBe("orch-demo");
  });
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
        HttpResponse.json({ items: [], total: 0, unread: 0, actionUnread: 0 } satisfies NotificationsResponse),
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
        HttpResponse.json({ items: [], total: 0, unread: 0, actionUnread: 0 } satisfies NotificationsResponse),
      ),
    );
    render(wrap(<NotificationsPage />));
    await waitFor(() => expect(screen.getAllByText("Tudo em dia").length).toBeGreaterThan(0));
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

  it("empty popover when all read", async () => {
    server.use(
      http.get("/api/notifications", () =>
        HttpResponse.json({
          ...payload,
          items: payload.items.map((n) => ({ ...n, unread: false })),
          unread: 0,
          actionUnread: 0,
        }),
      ),
    );
    render(wrap(<NotificationsBell />));
    await waitFor(() => expect(screen.getByLabelText(/Notificações/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/Notificações/));
    await waitFor(() => expect(screen.getByText("Tudo em dia")).toBeTruthy());
  });
});
