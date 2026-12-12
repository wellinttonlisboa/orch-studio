import { test } from "node:test";
import assert from "node:assert/strict";
import { firstTime, isAvailable, label, layer, own } from "../src/domain/models.ts";
import { modelSettings as schema } from "../src/infrastructure/schemas.ts";

const view = schema.parse({
  team: { mode: "fixed", fixed: "sonnet" },
  mine: { mode: "auto", fixed: "", changes: 1 },
  steps: [
    {
      skill: "review",
      part: "Ship",
      auto: "opus",
      team: "",
      teamEffective: "sonnet",
      mine: "fable",
      effective: "fable",
      rule: "mine:review",
      stats: { opus: { runs: 4, cost: 1.2, first: 3, decided: 4 } },
    },
    {
      skill: "implement",
      part: "Weird",
      auto: "sonnet",
      team: "haiku",
      teamEffective: "haiku",
      mine: "",
      effective: "haiku",
      rule: "team:implement",
    },
  ],
  catalog: [
    { name: "haiku", label: "Haiku", cost: 1, for: "rápido e barato" },
    { name: "fable", label: "Fable", cost: 4, for: "o mais capaz" },
    { name: "gpt", label: "Other", cost: 1, for: "" },
  ],
  available: {
    checked_at: "2026-12-09T10:00:00Z",
    models: { fable: { ok: false, error: "no access" }, haiku: { ok: true, error: "" } },
  },
});

test("the settings parse and drop what the studio cannot show", () => {
  assert.equal(view.steps.length, 2);
  assert.equal(view.steps[1]!.part, "Ship");
  assert.deepEqual(view.steps[1]!.stats, {});
  assert.deepEqual(
    view.catalog.map((m) => m.name),
    ["haiku", "fable"],
  );
});

test("each layer has its own mode and step choices", () => {
  assert.deepEqual(layer(view, "team"), { mode: "fixed", fixed: "sonnet" });
  assert.equal(layer(view, "mine").mode, "auto");
  assert.equal(own(view.steps[0]!, "mine"), "fable");
  assert.equal(own(view.steps[0]!, "team"), "");
  assert.equal(own(view.steps[1]!, "team"), "haiku");
});

test("labels, availability and first-time approvals", () => {
  assert.equal(label("fable", view.catalog), "Fable");
  assert.equal(label("opus", view.catalog), "Opus");
  assert.equal(label("", view.catalog), "—");
  assert.equal(isAvailable(view, "fable"), false);
  assert.equal(isAvailable(view, "haiku"), true);
  assert.equal(isAvailable(view, "opus"), null);
  assert.equal(firstTime(view.steps[0]!.stats.opus), "75%");
  assert.equal(firstTime(undefined), "");
});
