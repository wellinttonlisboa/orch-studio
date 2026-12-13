import { test } from "vitest";
import assert from "node:assert/strict";
import { automatic, healthTone, ordered, state } from "../src/domain/health.ts";
import { EMAIL, initials } from "../src/domain/profile.ts";
import { health as healthSchema, profile as profileSchema } from "../src/infrastructure/schemas.ts";

const health = healthSchema.parse({
  ok: false,
  reasons: ["pending"],
  checked: "2026-12-10T01:20:00",
  version: "1.29.0",
  pending: [
    {
      key: "sprint",
      name: "sprint",
      ok: false,
      required: true,
      detail: "none",
      fix: "orch sprint add",
      how: "partial",
      fixed: "",
      scope: "repo",
    },
  ],
  warnings: [],
  checks: [
    {
      key: "python",
      name: "Python",
      ok: true,
      required: true,
      detail: "3.12",
      fix: "",
      how: "manual",
      fixed: "",
      scope: "machine",
    },
    {
      key: "mod",
      name: "orch-studio mod",
      ok: false,
      required: false,
      detail: "old",
      fix: "orch mod install",
      how: "auto",
      fixed: "",
      scope: "machine",
    },
    {
      key: "git-user",
      name: "git user",
      ok: false,
      required: true,
      detail: "user.email not set",
      fix: "git config",
      how: "manual",
      fixed: "",
      scope: "machine",
    },
    {
      key: "files",
      name: "Orch Studio files",
      ok: false,
      required: true,
      detail: "2 files",
      fix: "orch init --update-files",
      how: "auto",
      fixed: "",
      scope: "repo",
    },
    { key: "odd", name: "odd", ok: true, how: "sometimes", scope: "galaxy" },
  ],
  sprint: { id: "1", name: "Sprint 1", start: "2026-12-10", end: "2026-12-23", days: 10 },
});

test("pending items come first in each scope, then warnings, then what is fine", () => {
  assert.deepEqual(
    ordered(health.checks, "machine").map((c) => c.key),
    ["git-user", "mod", "python"],
  );
  assert.deepEqual(
    ordered(health.checks, "repo").map((c) => c.key),
    ["files", "odd"],
  );
  assert.deepEqual(health.checks.map(state), ["ok", "warn", "fail", "fail", "ok"]);
});

test("only what orch fixes alone goes to the automatic button", () => {
  assert.deepEqual(automatic(health), ["mod", "files"]);
  assert.equal(health.checks[4]!.how, "manual"); // unknown values fall back instead of breaking the screen
});

test("the profile takes only images the server would keep, and initials stand in for a photo", () => {
  const me = profileSchema.parse({
    user: "ana@example.com",
    name: "Ana Souza",
    email: "ana@example.com",
    avatar: "data:image/gif;base64,R0lG",
  });
  assert.equal(me.avatar, null);
  assert.equal(profileSchema.parse({ avatar: "data:image/webp;base64,UklG" }).avatar, "data:image/webp;base64,UklG");
  assert.equal(initials("Ana Maria Souza"), "AS");
  assert.equal(initials("", "wellintton.lisboa@x.com"), "WL");
  assert.equal(initials(""), "?");
  assert.ok(EMAIL.test("a@b.co"));
  assert.ok(!EMAIL.test("nope"));
});

test("the tone of the health: a machine not checked yet is not a failure", () => {
  const base = { ok: false, pending: [] as string[], reasons: ["never"], checks: [] } as unknown as Parameters<
    typeof healthTone
  >[0];
  assert.equal(healthTone(base), "unknown");
  assert.equal(healthTone({ ...base!, pending: ["skills"] }), "bad");
  assert.equal(healthTone(null), "unknown");
});
