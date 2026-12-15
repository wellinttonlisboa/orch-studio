/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_FACTS, PHASE_KEYS, type PhaseKey } from "../src/domain/card.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";
import { CardJourney } from "../src/ui/pages/card/CardJourney.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

vi.mock("../src/ui/router/navigation.tsx", () => ({
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  navigate: vi.fn(),
}));

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: vi.fn(() => "desktop" as const),
}));

import { useViewportTier } from "../src/ui/shell/viewport.ts";

function phases(current: PhaseKey) {
  const idx = PHASE_KEYS.indexOf(current);
  return PHASE_KEYS.map((key) => ({
    key,
    label: key,
    state:
      key === current ? ("current" as const) : PHASE_KEYS.indexOf(key) < idx ? ("done" as const) : ("next" as const),
  }));
}

function makeCard(current: PhaseKey, situation: "you" | "agent" = "agent") {
  return cardDetail.parse({
    id: "31",
    dir: "specs/31",
    title: "Sum two numbers",
    owner: "dev@test",
    ownerName: "Dev",
    type: "feature",
    size: "medium",
    stage: current,
    phase: current,
    phaseIndex: PHASE_KEYS.indexOf(current),
    situation,
    gate: {
      name: "feature",
      choice: "approve",
      reason: "",
      command: null,
      waiting: [],
      openQuestions: [],
      proposedVerdict: null,
    },
    blocked: "",
    blockedDetail: "",
    cost: 0,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: "",
    updatedAt: new Date().toISOString(),
    facts: { ...NO_FACTS, sprint: "S1", createdBy: "dev@test", createdAt: "2026-12-10T18:22:00Z" },
    live: null,
    phases: phases(current),
    documents: [],
    prompts: [],
    criteria: [],
    tasks: [],
    tests: [],
    findings: [],
    questions: [],
    rollout: { items: [], missing: [] },
    workflow: { status: "", message: "", runs: 0, activities: [] },
    timeline: [],
    verdict: "",
    running: situation === "agent",
    adrs: {},
  });
}

beforeEach(() => {
  setLang("pt");
  vi.mocked(useViewportTier).mockReturnValue("desktop");
});
afterEach(() => cleanup());

describe("CardJourney Nova 2 strip", () => {
  it("shows step count, title, state, and next hint", () => {
    const card = makeCard("implement", "agent");
    render(<CardJourney pid="demo" card={card} step="implement" />);
    expect(screen.getByText("Etapa 6 de 9")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Implementação" })).toBeTruthy();
    expect(screen.getByText("agente")).toBeTruthy();
    expect(screen.getByText(/Próxima: Code review e testes/)).toBeTruthy();
  });

  it("marks completed, current progress, and future segments", () => {
    const card = makeCard("implement", "agent");
    const { container } = render(<CardJourney pid="demo" card={card} step="implement" />);
    const done = container.querySelectorAll(".card-journey-seg-bar--done");
    const current = container.querySelector(".card-journey-seg-bar--current");
    const next = container.querySelectorAll(".card-journey-seg-bar--next");
    expect(done.length).toBe(5);
    expect(current).toBeTruthy();
    expect(next.length).toBeGreaterThan(0);
  });

  it("wires prev/next arrows; next stays disabled until the step is reachable", () => {
    const card = makeCard("implement", "agent");
    render(<CardJourney pid="demo" card={card} step="implement" />);
    expect(screen.getByRole("link", { name: "Etapa anterior" }).getAttribute("href")).toContain("prompts");
    expect(screen.getByRole("button", { name: "Próximo passo" })).toHaveProperty("disabled", true);

    cleanup();
    render(<CardJourney pid="demo" card={card} step="prompts" />);
    expect(screen.getByRole("link", { name: "Próximo passo" }).getAttribute("href")).toContain("implement");
  });

  it("opens the vertical step list on phone when the bar is tapped", async () => {
    vi.mocked(useViewportTier).mockReturnValue("phone");
    const user = userEvent.setup();
    const card = makeCard("implement", "agent");
    render(<CardJourney pid="demo" card={card} step="implement" />);
    const nav = screen.getByRole("navigation", { name: "Etapas do card" });
    expect(within(nav).queryByRole("list")).toBeNull();
    await user.click(screen.getByRole("button", { expanded: false }));
    const list = within(nav).getByRole("list");
    expect(within(list).getByText("Liberação")).toBeTruthy();
    expect(within(list).getAllByRole("listitem").length).toBe(9);
  });

  it("uses compact bar without labels on tablet", () => {
    vi.mocked(useViewportTier).mockReturnValue("tablet");
    const card = makeCard("implement", "agent");
    const { container } = render(<CardJourney pid="demo" card={card} step="implement" />);
    expect(container.querySelector(".card-journey-panel--compact")).toBeTruthy();
    expect(container.querySelector(".card-journey-seg-label")).toBeNull();
    expect(container.querySelector(".card-journey-next-hint")?.className).toContain("lg:inline");
  });

  it("does not navigate when tapping compact bar segments", () => {
    vi.mocked(useViewportTier).mockReturnValue("phone");
    const card = makeCard("implement", "agent");
    render(<CardJourney pid="demo" card={card} step="implement" />);
    const toggle = screen.getByRole("button", { expanded: false });
    expect(within(toggle).queryByRole("link")).toBeNull();
  });

  it("stacks skipped-step note below the panel at full width", () => {
    vi.mocked(useViewportTier).mockReturnValue("phone");
    const bugPhases = PHASE_KEYS.map((key) => ({
      key,
      label: key,
      state:
        key === "specify"
          ? ("current" as const)
          : key === "analysis" || key === "test-design"
            ? ("skipped" as const)
            : ("next" as const),
    }));
    const card = cardDetail.parse({
      ...makeCard("specify", "you"),
      type: "bug",
      phases: bugPhases,
    });
    const { container } = render(<CardJourney pid="demo" card={card} step="specify" />);
    const nav = container.querySelector(".card-journey")!;
    expect(
      nav.querySelector(".card-journey-panel")?.nextElementSibling?.classList.contains("card-journey-skipped"),
    ).toBe(true);
    expect(screen.getByText(/etapas não se aplicam a bug/i)).toBeTruthy();
  });
});
