/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SprintNumbers } from "../src/domain/sprint.ts";
import { BurndownChart } from "../src/ui/pages/sprints/BurndownChart.tsx";

const sprint: SprintNumbers = {
  id: "1",
  name: "Sprint 1",
  start: "2026-12-01",
  end: "2026-12-14",
  goal: "",
  off: [],
  closed_at: "",
  workingDays: 10,
  day: 3,
  state: "current",
  cardIds: [],
  cards: 4,
  shipped: 1,
  waiting: 0,
  agents: 0,
  carried: 0,
  firstTime: 0,
  decided: 0,
  cycleDays: null,
  cost: 0,
  tokens: 0,
  parts: { define: 0, plan: 0, build: 0, deliver: 0 },
  projects: [],
  burndown: [
    { day: "2026-12-01", ideal: 4, open: 4 },
    { day: "2026-12-14", ideal: 0, open: 2 },
  ],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("BurndownChart", () => {
  it("renders legend markers with design-system classes", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const { container } = render(<BurndownChart sprint={sprint} height={120} />);
    expect(container.querySelector("i.real")).toBeTruthy();
    expect(container.querySelector("i.ideal")).toBeTruthy();
    expect(container.querySelector("i.ui\\.actual")).toBeFalsy();
  });
});
