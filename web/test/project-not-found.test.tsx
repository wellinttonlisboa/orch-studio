/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Project } from "../src/domain/project.ts";
import { ProjectNotFoundPage } from "../src/ui/pages/project/ProjectNotFoundPage.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

const base: Project = {
  id: "pay",
  name: "payments",
  path: "~/code/payments",
  exists: false,
  initialized: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "dev@test",
  ownerName: "Dev",
};

vi.mock("../src/ui/context.tsx", () => ({
  useStudio: () => ({
    locateProject: vi.fn(),
    relocateProject: vi.fn(),
    forgetProject: vi.fn(),
  }),
  useStudioState: (fn: (s: { busy: string | null }) => unknown) => fn({ busy: null }),
  useProjects: () => [
    base,
    {
      ...base,
      id: "demo",
      name: "orch-demo",
      path: "/tmp/demo",
      exists: true,
    },
  ],
  useProjectsQuery: () => ({ isPending: false, isFetching: false }),
  useSummariesMap: () => ({}),
}));

describe("ProjectNotFoundPage", () => {
  it("shows moved-folder copy and actions", () => {
    setLang("en");
    render(<ProjectNotFoundPage kind="moved" pid="pay" project={base} />);
    expect(screen.getByRole("heading", { name: /could not find the folder for payments/i })).toBeInTheDocument();
    expect(screen.getByText(/nothing has been lost/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Find folder/i })).toBeInTheDocument();
  });

  it("shows broken-link title and project picker", () => {
    setLang("en");
    render(<ProjectNotFoundPage kind="broken" pid="missing" project={null} />);
    expect(screen.getByRole("heading", { name: /does not lead to any project/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /orch-demo/i })).toBeInTheDocument();
  });
});
