import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useMemo } from "react";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { notificationsResponse } from "../src/infrastructure/schemas.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { NotificationsPage } from "../src/ui/pages/notifications/NotificationsPage.tsx";
import { NotificationsBell } from "../src/ui/pages/notifications/NotificationsBell.tsx";

type Mode = "todas" | "naolidas" | "voce" | "projeto" | "popover" | "vazio" | "carregando" | "erro";

const full = notificationsResponse.parse({
  items: [
    {
      id: "n1",
      pid: "orch-demo",
      projectName: "orch-demo",
      card: "33",
      title: "Pagamento por Pix",
      text: "ui.demo.validate.2.of.5.staging",
      kind: "you",
      type: "ui.validate.in.staging",
      since: "",
      ageSeconds: 720,
      day: "Hoje",
      unread: true,
      href: "/p/orch-demo/c/33",
    },
    {
      id: "n2",
      pid: "orch-demo",
      projectName: "orch-demo",
      card: "32",
      title: "ui.export.report.csv",
      text: "Parou: atingiu o limite de uso do Claude",
      kind: "bad",
      type: "Card parado · limite do Claude",
      since: "",
      ageSeconds: 1500,
      day: "Hoje",
      unread: true,
      href: "/p/orch-demo/c/32",
    },
    {
      id: "n3",
      pid: "orch-demo",
      projectName: "orch-demo",
      card: "35",
      title: "Login com Google",
      text: "ui.demo.answer.2.refine.questions",
      kind: "you",
      type: "ui.demo.answer.questions",
      since: "",
      ageSeconds: 4000,
      day: "Hoje",
      unread: false,
      href: "/p/orch-demo/c/35",
    },
    {
      id: "n4",
      pid: "calculator",
      projectName: "calculator",
      card: "07",
      title: "ui.demo.calculation.history",
      text: "Revisar e commitar: 4 arquivos esperando",
      kind: "you",
      type: "ui.review.and.commit",
      since: "",
      ageSeconds: 90_000,
      day: "Ontem",
      unread: false,
      href: "/p/calculator/c/07",
    },
  ],
  total: 4,
  unread: 2,
  actionUnread: 2,
});

const empty = notificationsResponse.parse({ items: [], total: 0, unread: 0, actionUnread: 0 });

function Shell({ mode, children }: { mode: Mode; children: React.ReactNode }) {
  const { queryClient, studio } = useMemo(() => {
    const queryClient = createStudioQueryClient();
    const baseApi = new HttpStudioApi("ladle");
    const api = {
      ...baseApi,
      notifications() {
        if (mode === "erro") return Promise.reject(new Error("fetch failed"));
        if (mode === "carregando") return new Promise(() => {});
        if (mode === "vazio") return Promise.resolve(empty);
        return Promise.resolve(full);
      },
      markNotificationsRead() {
        return Promise.resolve(full);
      },
    };
    const studio = {
      api,
      queryClient,
      store: {
        get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
        subscribe: () => () => {},
      },
      toast: () => {},
      watch: () => {},
    } as unknown as Studio;
    return { queryClient, studio };
  }, [mode]);

  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <div className="p-0 text-text" style={{ background: "#070a16", minHeight: 720 }}>
          {children}
        </div>
      </StudioProvider>
    </QueryClientProvider>
  );
}

export const Todas: Story = () => (
  <Shell mode="todas">
    <NotificationsPage />
  </Shell>
);
export const NaoLidas: Story = () => (
  <Shell mode="naolidas">
    <NotificationsPage initialFilter="naolidas" />
  </Shell>
);
export const Voce: Story = () => (
  <Shell mode="voce">
    <NotificationsPage initialFilter="voce" />
  </Shell>
);
export const PorProjeto: Story = () => (
  <Shell mode="projeto">
    <NotificationsPage initialGroup="projeto" />
  </Shell>
);
export const Vazio: Story = () => (
  <Shell mode="vazio">
    <NotificationsPage />
  </Shell>
);
export const Carregando: Story = () => (
  <Shell mode="carregando">
    <NotificationsPage />
  </Shell>
);
export const Erro: Story = () => (
  <Shell mode="erro">
    <NotificationsPage />
  </Shell>
);
export const Popover: Story = () => (
  <Shell mode="popover">
    <div className="flex justify-end p-4">
      <NotificationsBell initialOpen />
    </div>
  </Shell>
);
