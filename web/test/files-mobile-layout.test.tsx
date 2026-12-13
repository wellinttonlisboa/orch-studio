/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Project } from "../src/domain/project.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { FilesPage } from "../src/ui/pages/Files.tsx";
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

const tree = {
  files: ["README.md", "src/app.py", "specs/card.md"],
  branch: "main",
  status: { "src/app.py": "M" },
  truncated: false,
};

const gitPayload = {
  branch: "main",
  upstream: "origin/main",
  ahead: 0,
  behind: 0,
  head: null,
  staged: [],
  changed: [{ path: "src/app.py", code: "M" }],
  untracked: [],
  log: [],
};

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: () => "phone" as const,
}));

const server = setupServer(
  http.get("/api/projects/demo/tree", () => HttpResponse.json(tree)),
  http.get("/api/projects/demo/git", () => HttpResponse.json(gitPayload)),
  http.get("/api/projects/demo/worktree", () => HttpResponse.json({ files: [{ path: "src/app.py", status: "M" }] })),
  http.get("/api/projects/demo/file", () =>
    HttpResponse.json({ path: "README.md", size: 100, binary: false, tooLarge: false, text: "# Hi" }),
  ),
);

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

beforeAll(() => {
  setLang("en");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => cleanup());
afterAll(() => server.close());

describe("Files mobile layout", () => {
  it("shows SwipeTabs and read-only git banner", async () => {
    render(wrap(<FilesPage project={project} path={null} git={{ change: "src/app.py", commit: null }} />));
    const mobile = screen.getByTestId("files-mobile");
    expect(within(mobile).getByRole("tab", { name: /^Files$/ })).toBeTruthy();
    expect(within(mobile).getByRole("tab", { name: /^Changes$/ })).toBeTruthy();
    expect(await within(mobile).findByTestId("files-mobile-readonly-banner")).toBeTruthy();
    expect(screen.getByText(/Commit and push stay on the computer/i)).toBeTruthy();
    expect(await within(mobile).findByTestId("files-mobile-git")).toBeTruthy();
  });
});
