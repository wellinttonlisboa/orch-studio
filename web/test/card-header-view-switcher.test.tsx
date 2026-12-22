/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_FACTS, PHASE_KEYS, type PhaseKey } from "../src/domain/card.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";
import { CardHeader } from "../src/ui/pages/card/CardHeader.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

vi.mock("../src/ui/router/index.ts", () => ({
  href: {
    card: (pid: string, id: string) => `/p/${pid}/c/${id}`,
    live: (pid: string, id: string) => `/p/${pid}/c/${id}/live`,
    review: (pid: string, id: string) => `/p/${pid}/c/${id}/review`,
    files: (pid: string, dir: string) => `/p/${pid}/files/${dir}`,
  },
  navigate: vi.fn(),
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

function makeCard(running: boolean) {
  return cardDetail.parse({
    id: "31",
    dir: "specs/31",
    title: "Sum two numbers",
    owner: "dev@test",
    ownerName: "Dev",
    type: "feature",
    size: "medium",
    stage: "implement",
    phase: "implement",
    phaseIndex: PHASE_KEYS.indexOf("implement"),
    situation: running ? "agent" : "ready",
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
    runningBy: running ? "agent" : "",
    updatedAt: new Date().toISOString(),
    facts: { ...NO_FACTS, sprint: "S1", createdBy: "dev@test", createdAt: "2026-12-10T18:22:00Z" },
    live: null,
    phases: phases("implement"),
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
    running,
    adrs: {},
  });
}

describe("CardHeader view switcher", () => {
  beforeEach(() => setLang("en"));
  afterEach(() => cleanup());

  it("uses the framed 36px SegGroup (not tab strip) for card views", () => {
    render(<CardHeader pid="demo" card={makeCard(false)} step={null} view="review" summary={undefined} />);
    const group = screen.getByRole("radiogroup", { name: /card view/i });
    expect(group).toHaveClass("rounded-[10px]", "border-line", "bg-panel", "h-9");
    expect(group).not.toHaveClass("border-b");
    expect(group.className).not.toMatch(/rounded-none/);
    expect(document.querySelector(".card-live-dot")).toBeNull();
  });

  it("shows a pulse DsIcon on the Live segment instead of card-live-dot", () => {
    render(<CardHeader pid="demo" card={makeCard(true)} step={null} view="live" summary={undefined} />);
    const live = screen.getByRole("radio", { name: /live/i });
    expect(live.querySelector(".card-live-dot")).toBeNull();
    expect(live.querySelector("svg")).toBeTruthy();
    expect(live.querySelector("svg")).toHaveClass("text-agent");
  });
});
