/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shellRailBtnClassName } from "../src/shared/ui/ds/shell-chrome.tsx";
import { Rail } from "../src/ui/components/shell.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

const stylesSource = readFileSync(resolve(__dirname, "../src/ui/styles.css"), "utf-8");

vi.mock("../src/ui/context.tsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ui/context.tsx")>();
  return {
    ...actual,
    useProjects: () => [],
    useBoard: () => ({ board: [] }),
  };
});

vi.mock("../src/ui/pages/Terminal.tsx", () => ({
  useTerminals: () => ({
    count: () => 0,
    runningCount: () => 0,
    load: async () => undefined,
  }),
}));

vi.mock("../src/ui/components/update.tsx", () => ({
  useUpdateCheck: () => [null],
}));

describe("desktop rail active indicator", () => {
  beforeEach(() => setLang("en"));
  afterEach(() => cleanup());

  it("styles the selected rail mark with the on class for the vertical bar pseudo-element", () => {
    const selected = shellRailBtnClassName(true);
    const idle = shellRailBtnClassName(false);
    expect(selected).toContain("shell-rail-mark");
    expect(selected).toMatch(/(?:^|\s)on(?:\s|$)/);
    expect(selected).toContain("from-selected-from");
    expect(idle).not.toMatch(/(?:^|\s)on(?:\s|$)/);
  });

  it("keeps the vertical indicator rule in styles.css", () => {
    expect(stylesSource).toMatch(/\.shell-rail-mark\.on::before/);
    expect(stylesSource).toContain("from-violet to-violet-2");
    expect(stylesSource).toContain("-left-2");
  });

  it("marks the current nav link with aria-current and the on class", () => {
    render(<Rail route={{ name: "projects" }} />);
    const projects = screen.getByRole("link", { name: /projects/i });
    expect(projects).toHaveAttribute("aria-current", "page");
    expect(projects.className).toMatch(/(?:^|\s)on(?:\s|$)/);
    const sprints = screen.getByRole("link", { name: /sprints/i });
    expect(sprints).not.toHaveAttribute("aria-current");
    expect(sprints.className).not.toMatch(/(?:^|\s)on(?:\s|$)/);
  });
});
