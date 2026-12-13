import type { Story } from "@ladle/react";
import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { StudioProvider } from "../src/ui/context.tsx";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import type { Studio } from "../src/application/studio.ts";
import {
  MobileBottomTabBar,
  MobileMoreSheet,
  MobileNewCardFab,
  MobileTopBar,
  TabletNavRail,
} from "../src/ui/shell/mobile-chrome.tsx";
import { AttentionPlaceholderPage } from "../src/ui/pages/attention/AttentionPlaceholderPage.tsx";
import "../src/ui/styles.css";

const api = new HttpStudioApi("ladle");
const queryClient = createStudioQueryClient();
const studio = {
  api,
  queryClient,
  store: {
    get: () => ({ busy: null, locked: 0, live: {}, knowledge: {} }),
    subscribe: () => () => {},
  },
} as unknown as Studio;

queryClient.setQueryData(["orch", "attention"], {
  total: 3,
  projects: [{ pid: "demo", projectName: "orch-demo", count: 3 }],
  items: [
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-33",
      title: "Daily PIX limit",
      type: "feature",
      phase: "quality",
      kind: "decision",
      ask: "Approve the test plan",
      since: "",
      ageSeconds: 720,
      href: "/p/demo/c/OD-33",
    },
  ],
});

function ShellFrame({ children, width }: { children: ReactNode; width: number }) {
  return (
    <div
      data-testid="mobile-shell-frame"
      className="overflow-hidden bg-bg text-text"
      style={{ width, height: width < 500 ? 844 : width < 900 ? 1024 : 900 }}
    >
      {children}
    </div>
  );
}

export const PhoneShell: Story = () => {
  const route = { name: "attention" as const };
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <ShellFrame width={390}>
          <div className="flex h-full flex-col">
            <MobileTopBar route={route} project={null} onPalette={() => {}} onProfile={() => {}} />
            <main className="min-h-0 flex-1 overflow-auto pb-[72px]">
              <AttentionPlaceholderPage />
            </main>
            <MobileBottomTabBar route={route} onMore={() => {}} />
            <MobileNewCardFab route={{ name: "home", pid: "demo", newCard: false, sprint: null }} pid="demo" />
          </div>
        </ShellFrame>
      </StudioProvider>
    </QueryClientProvider>
  );
};

export const TabletShell: Story = () => {
  const route = { name: "attention" as const };
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <ShellFrame width={768}>
          <div className="flex h-full min-w-0">
            <TabletNavRail route={route} />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <main className="min-h-0 flex-1 overflow-auto">
                <AttentionPlaceholderPage />
              </main>
            </div>
          </div>
        </ShellFrame>
      </StudioProvider>
    </QueryClientProvider>
  );
};

export const MoreSheetPreview: Story = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <ShellFrame width={390}>
          <MobileMoreSheet
            open
            onClose={() => {}}
            project={{
              id: "demo",
              name: "orch-demo",
              path: "/tmp",
              initialized: true,
              exists: true,
              git: true,
              branch: "main",
              filesOutdated: 0,
              owner: "dev",
              ownerName: "WL",
            }}
          />
        </ShellFrame>
      </StudioProvider>
    </QueryClientProvider>
  );
};
