import { test } from "node:test";
import assert from "node:assert/strict";
import { byFolder, diffRows, type Op } from "../src/domain/change.ts";

test("long unchanged runs fold into a gap that can be opened", () => {
  const ops: Op[] = [
    ["equal", 0, 20, 0, 20],
    ["replace", 20, 21, 20, 21],
    ["equal", 21, 30, 21, 30],
  ];
  const rows = diffRows(ops);
  assert.deepEqual(rows[0], { kind: "gap", id: "0:0", old: 1, new: 1, count: 17 });
  assert.deepEqual(
    rows.filter((r) => r.kind === "del"),
    [{ kind: "del", old: 21, new: null }],
  );
  assert.deepEqual(
    rows.filter((r) => r.kind === "add"),
    [{ kind: "add", old: null, new: 21 }],
  );
  assert.equal(rows.at(-1)!.kind, "gap");
  assert.equal(diffRows(ops, 3, new Set(["0:0"])).filter((r) => r.kind === "same").length, 23);
});

test("a new file is all additions", () => {
  assert.deepEqual(
    diffRows([["insert", 0, 0, 0, 2]]).map((r) => r.kind),
    ["add", "add"],
  );
});

test("files are grouped by folder", () => {
  const f = (path: string) => ({ path }) as never;
  assert.deepEqual(
    byFolder([f("b/x.ts"), f("a.ts"), f("b/a.ts")]).map((g) => [g.folder, g.files.length]),
    [
      ["", 1],
      ["b", 2],
    ],
  );
});
