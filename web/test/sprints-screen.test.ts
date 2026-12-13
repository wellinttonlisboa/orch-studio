import { test } from "vitest";
import assert from "node:assert/strict";
import {
  daysBetween,
  editable,
  endAfter,
  firstTimeRate,
  openSprints,
  removable,
  weekend,
} from "../src/domain/sprint.ts";
import { sprintReport, sprints as sprintsSchema } from "../src/infrastructure/schemas.ts";

test("the end follows the working days and skips the days off, as the engine does", () => {
  assert.equal(endAfter("2026-12-21", 10), "2027-01-01");
  assert.equal(endAfter("2026-12-21", 10, ["2026-12-25", "2027-01-01"]), "2027-01-05");
  assert.equal(endAfter("", 10), "");
  assert.deepEqual(daysBetween("2026-12-24", "2026-12-27"), ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
  assert.ok(weekend("2026-12-26") && !weekend("2026-12-25"));
});

test("only an empty sprint is removed, an ended one is not edited, and closed ones take no card", () => {
  assert.ok(removable({ cards: 0 }) && !removable({ cards: 2 }));
  assert.ok(editable({ state: "planned" }) && editable({ state: "current" }) && !editable({ state: "closed" }));
  assert.equal(firstTimeRate({ firstTime: 5, decided: 7 }), "71%");
  assert.equal(firstTimeRate({ firstTime: 0, decided: 0 }), "—");
  const all = sprintsSchema.parse({
    current: "25",
    sprints: [
      { id: "24", name: "S24", start: "2026-11-23", end: "2026-12-04", state: "ended" },
      { id: "25", name: "S25", start: "2026-12-07", end: "2026-12-10", state: "closed" },
      {
        id: "26",
        name: "S26",
        start: "2026-12-21",
        end: "2027-01-05",
        state: "planned",
        goal: "PIX",
        off: ["2026-12-25"],
      },
    ],
  });
  assert.deepEqual(
    openSprints(all).map((s) => s.id),
    ["26"],
  );
  assert.equal(all.sprints[2]!.goal, "PIX");
});

test("the report keeps what the screen draws and tolerates what it does not know", () => {
  const r = sprintReport.parse({
    today: "2026-12-10",
    current: "25",
    sprints: [
      {
        id: "25",
        name: "S25",
        start: "2026-12-07",
        end: "2026-12-18",
        state: "current",
        cards: 2,
        shipped: 1,
        firstTime: 1,
        decided: 2,
        cycleDays: 2.4,
        cost: 3.5,
        parts: { define: 1, plan: 0, build: 0, deliver: 0 },
        burndown: [
          { day: "2026-12-07", ideal: 2, open: 2 },
          { day: "2026-12-18", ideal: 0, open: null },
        ],
        items: [
          {
            id: "1",
            title: "x",
            type: "epic",
            situation: "weird",
            part: "nowhere",
            projectId: "demo",
            projectName: "demo",
          },
        ],
      },
    ],
  });
  const s = r.sprints[0]!;
  assert.equal(s.burndown!.length, 2);
  assert.deepEqual([s.items![0]!.type, s.items![0]!.situation, s.items![0]!.part], ["feature", "ready", "define"]);
});
