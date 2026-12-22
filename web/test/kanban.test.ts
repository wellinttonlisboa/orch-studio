import { describe, expect, test } from "vitest";
import { NO_FACTS, type CardSummary } from "../src/domain/card.ts";
import { cardOwnerEmail, kanbanIsMine } from "../src/domain/kanban.ts";

function card(over: Partial<CardSummary> = {}): CardSummary {
  return {
    id: "1",
    dir: "",
    title: "T",
    type: "feature",
    size: "medium",
    stage: "specify",
    phase: "specify",
    phaseIndex: 0,
    situation: "ready",
    gate: null,
    blocked: null,
    blockedDetail: null,
    cost: 0,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: null,
    updatedAt: "",
    facts: { ...NO_FACTS, createdBy: "dev@test" },
    live: null,
    owner: "",
    ownerName: "",
    initials: "",
    ...over,
  };
}

describe("cardOwnerEmail", () => {
  test("prefers summary.owner over facts.createdBy", () => {
    expect(cardOwnerEmail(card({ owner: "dev@test", facts: { ...NO_FACTS, createdBy: "Wellintton Lisboa" } }))).toBe(
      "dev@test",
    );
  });

  test("falls back to facts.createdBy when it is an email", () => {
    expect(cardOwnerEmail(card({ facts: { ...NO_FACTS, createdBy: "DEV@TEST" } }))).toBe("dev@test");
  });

  test("returns empty when only a display name is known", () => {
    expect(cardOwnerEmail(card({ facts: { ...NO_FACTS, createdBy: "Wellintton Lisboa" } }))).toBe("");
  });
});

describe("kanbanIsMine", () => {
  test("matches by owner email after creation", () => {
    expect(
      kanbanIsMine(card({ owner: "dev@test", facts: { ...NO_FACTS, createdBy: "Wellintton Lisboa" } }), "dev@test"),
    ).toBe(true);
  });

  test("matches legacy cards that stored the email in createdBy", () => {
    expect(kanbanIsMine(card({ facts: { ...NO_FACTS, createdBy: "dev@test" } }), "dev@test")).toBe(true);
  });
});
