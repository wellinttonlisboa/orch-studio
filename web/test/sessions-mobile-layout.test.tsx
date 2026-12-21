/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SessionsMobileLayout } from "../src/ui/pages/sessions/SessionsMobileLayout.tsx";
import type { Project } from "../src/domain/project.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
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

const noop = () => {};

beforeAll(() => setLang("en"));

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: () => "phone" as const,
}));

vi.mock("../src/ui/router/navigation.tsx", () => ({
  navigate: vi.fn(),
  href: { sessions: (pid: string, id: string) => `/p/${pid}/sessions/${id}` },
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

vi.mock("../src/ui/components/new-menu.tsx", () => ({
  useWorkBlock: () => undefined,
}));

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("");
  const studio = {
    api,
    watch: () => () => {},
    openInEditor: vi.fn(),
    toast: vi.fn(),
  } as unknown as Studio;
  return <StudioProvider studio={studio}>{ui}</StudioProvider>;
}

afterEach(() => cleanup());

describe("Sessions mobile layout", () => {
  it("shows SwipeTabs and read-only commit banner on code tab", async () => {
    render(
      wrap(
        <SessionsMobileLayout
          project={project}
          session="SESSION-1"
          summary={{
            id: "SESSION-1",
            title: "Test",
            status: "open",
            running: false,
            createdBy: "dev",
            createdAt: Date.now(),
            cost: 0,
            commits: [],
            card: "",
          }}
          list={[]}
          tree={{ files: ["README.md"], branch: "main", status: {}, truncated: false }}
          changes={[]}
          status={{
            branch: "main",
            upstream: null,
            ahead: 0,
            behind: 0,
            head: null,
            staged: [],
            changed: [{ path: "src/app.py", code: "M" }],
            untracked: [],
            log: [],
          }}
          tabs={[]}
          active={null}
          setActive={noop}
          open={noop}
          closeTab={noop}
          cite={noop}
          refs={[]}
          setRefs={noop}
          draft={undefined}
          setDraft={noop}
          composerText=""
          setComposerText={noop}
          reload={noop}
          onCloseSession={noop}
          onOpened={noop}
          onChanged={noop}
        />,
      ),
    );
    const mobile = screen.getByTestId("sessions-mobile");
    expect(within(mobile).getByRole("tab", { name: /Chat with the agent/i })).toBeTruthy();
    expect(within(mobile).getByRole("tab", { name: /Code/ })).toBeTruthy();
    within(mobile).getByRole("tab", { name: /Code/ }).click();
    expect(await within(mobile).findByTestId("sessions-mobile-readonly-banner")).toBeTruthy();
    expect(screen.getByText(/Commit and push stay on the computer/i)).toBeTruthy();
    expect(await within(mobile).findByTestId("sessions-mobile-code")).toBeTruthy();
  });
});
