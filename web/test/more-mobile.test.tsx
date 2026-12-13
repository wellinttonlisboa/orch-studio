/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { MoreMobilePage } from "../src/ui/shell/MoreMobilePage.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

const project = {
  id: "demo",
  name: "orch-demo",
  path: "/tmp/demo",
  initialized: true,
  exists: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "dev@test",
  ownerName: "Dev",
};

beforeAll(() => setLang("en"));
afterEach(() => cleanup());

describe("More mobile page", () => {
  it("lists general routes with touch-sized rows", () => {
    render(<MoreMobilePage project={project} />);
    const root = screen.getByTestId("more-mobile");
    expect(within(root).getByRole("link", { name: /Projects/i })).toHaveClass("min-h-11");
    expect(within(root).getByRole("link", { name: /Notifications/i })).toBeTruthy();
    expect(within(root).getByRole("button", { name: /Settings/i })).toBeTruthy();
  });

  it("shows project section when a project is active", () => {
    render(<MoreMobilePage project={project} />);
    const root = screen.getByTestId("more-mobile");
    expect(within(root).getByText("orch-demo")).toBeTruthy();
    expect(within(root).getByRole("link", { name: /Project health/i })).toBeTruthy();
  });
});
