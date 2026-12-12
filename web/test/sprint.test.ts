import { test } from "node:test";
import assert from "node:assert/strict";
import { openSprints, sprintLabel, type Sprints } from "../src/domain/sprint.ts";
import { sprints as schema } from "../src/infrastructure/schemas.ts";

const all: Sprints = schema.parse({
  current: "24",
  next: { id: "26", start: "2026-12-28", days: 10 },
  sprints: [
    {
      id: "23",
      name: "Sprint 23",
      start: "2026-11-17",
      end: "2026-11-28",
      workingDays: 10,
      day: 10,
      state: "ended",
      cards: ["600"],
    },
    {
      id: "24",
      name: "Sprint 24",
      start: "2026-12-01",
      end: "2026-12-12",
      workingDays: 10,
      day: 7,
      state: "current",
      cards: [],
    },
    { id: "25", name: "Sprint 25", start: "2026-12-14", end: "2026-12-25", workingDays: 10, day: 0, state: "planned" },
  ],
});

test("a new card goes to the current sprint or one still to come, never to one that ended", () => {
  assert.deepEqual(
    openSprints(all).map((s) => s.id),
    ["24", "25"],
  );
  assert.deepEqual(all.sprints[2].cards, []); // missing list from the server becomes empty
});

test("the label names the sprint and its days without the year", () => {
  assert.equal(sprintLabel(all.sprints[1]), "Sprint 24 · 12-01 → 12-12");
});

test("an unknown state from the server reads as planned", () => {
  const odd = schema.parse({ current: null, sprints: [{ id: "1", state: "archived" }] });
  assert.equal(odd.sprints[0].state, "planned");
  assert.equal(odd.next.days, 10);
});
