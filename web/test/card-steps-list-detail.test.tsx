/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_FACTS, PHASE_KEYS, type PhaseKey } from "../src/domain/card.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";
import { setLang } from "../src/ui/i18n/index.ts";
import { BuildScreen, PromptsScreen } from "../src/ui/pages/screens.tsx";

vi.mock("../src/ui/router/navigation.tsx", () => ({
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  navigate: vi.fn(),
}));

vi.mock("../src/ui/context.tsx", () => ({
  useStudio: () => ({
    api: { runLog: vi.fn().mockResolvedValue("") },
    openInEditor: vi.fn(),
    answer: vi.fn(),
  }),
  useStudioState: (sel: (s: { busy: string; live: Record<string, unknown[]> }) => unknown) =>
    sel({ busy: "", live: {} }),
}));

function phases(current: PhaseKey) {
  const idx = PHASE_KEYS.indexOf(current);
  return PHASE_KEYS.map((key) => ({
    key,
    label: key,
    state:
      key === current ? ("current" as const) : PHASE_KEYS.indexOf(key) < idx ? ("done" as const) : ("next" as const),
  }));
}

function baseCard(current: PhaseKey) {
  return cardDetail.parse({
    id: "33",
    dir: "specs/33",
    title: "Pix payment",
    owner: "dev@test",
    ownerName: "Ana",
    type: "feature",
    size: "medium",
    stage: current,
    phase: current,
    phaseIndex: PHASE_KEYS.indexOf(current),
    situation: "agent",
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
    cost: 0.11,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: "",
    updatedAt: new Date().toISOString(),
    facts: { ...NO_FACTS, sprint: "S1", createdBy: "dev@test", createdAt: "2026-12-10T18:22:00Z" },
    live: null,
    phases: phases(current),
    documents: [],
    prompts: [
      {
        name: "PROMPT-1",
        file: "PROMPT-01-task-1.md",
        status: "approved",
        approvedBy: "Ana",
        approvedAt: "",
        skill: "prompts",
        words: 38,
        body: "# PROMPT-1: TASK-1\n\n## Objetivo\n\nok\n\n## Tarefa\n\n- first\n- second\n",
      },
    ],
    criteria: [],
    tasks: [
      {
        id: "TASK-1",
        title: "Validate",
        status: "done",
        dependsOn: [],
        criteria: [],
        tests: [],
        prompt: "PROMPT-1",
        evidence: true,
      },
    ],
    tests: [],
    findings: [],
    questions: [],
    rollout: { items: [], missing: [] },
    workflow: {
      status: "",
      message: "",
      runs: 9,
      activities: [
        { key: "signoff:review.md", model: "claude-sonnet", cost: 0.02, ok: true, ts: "2026-12-14T21:40:00Z" },
      ],
    },
    timeline: [],
    verdict: "",
    running: false,
    adrs: {},
  });
}

const screenProps = {
  pid: "demo",
  card: baseCard("prompts"),
  step: "prompts" as PhaseKey,
  decision: null,
  here: true,
  selected: [] as string[],
  setSelected: vi.fn(),
  root: "/tmp",
};

beforeEach(() => setLang("en"));
afterEach(() => cleanup());

describe("card steps list + detail layout", () => {
  it("Prompts uses list-detail grid with panel document and open-in-editor in the header", () => {
    const { container } = render(<PromptsScreen {...screenProps} />);
    const grid = container.querySelector(".card-list-detail-list")?.parentElement;
    expect(grid?.className).toMatch(/min-\[1024px\]:grid-cols-\[280px/);
    expect(container.querySelector(".card-list-detail-panel")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open in editor" })).toBeTruthy();
    expect(container.querySelector(".max-w-\\[760px\\]")).toBeTruthy();
    const labelBtn = container.querySelector(".card-list-detail-list button.border-0");
    expect(labelBtn).toBeTruthy();
    expect(container.querySelector(".card-list-detail-panel ul")).toBeTruthy();
    expect(container.querySelector(".card-list-detail-panel .ds-prose")).toBeTruthy();
  });

  it("Implementation uses list-detail grid and run history column headers", () => {
    const card = baseCard("implement");
    const { container } = render(
      <BuildScreen {...screenProps} card={card} step="implement" selected={[]} setSelected={vi.fn()} />,
    );
    expect(container.querySelector(".card-list-detail-list")).toBeTruthy();
    expect(container.querySelector(".card-list-detail-panel")).toBeTruthy();
    expect(screen.getByText("Activity")).toBeTruthy();
    expect(screen.getByText("Model")).toBeTruthy();
    expect(screen.getByText("Cost")).toBeTruthy();
    expect(screen.getByText("Date")).toBeTruthy();
    expect(screen.getByText("Completed")).toBeTruthy();
  });
});
