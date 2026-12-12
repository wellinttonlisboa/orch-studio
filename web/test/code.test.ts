import { test } from "node:test";
import assert from "node:assert/strict";
import { highlightLines, languageFor } from "../src/ui/code.ts";

test("languages come from the file name", () => {
  assert.equal(languageFor("src/App.tsx"), "typescript");
  assert.equal(languageFor("Dockerfile"), "dockerfile");
  assert.equal(languageFor("a/b/notes.unknown"), null);
});

test("multi-line tokens are closed and reopened on every line", () => {
  const lines = highlightLines("/* one\ntwo */\nint x = 1;", "java");
  assert.equal(lines.length, 3);
  for (const line of lines) assert.equal((line.match(/<span/g) ?? []).length, (line.match(/<\/span>/g) ?? []).length);
  assert.match(lines[1]!, /^<span class="hljs-comment">two \*\/<\/span>/);
});

test("unknown languages are escaped, never rendered as html", () => {
  assert.deepEqual(highlightLines("<b>x</b>", null), ["&lt;b&gt;x&lt;/b&gt;"]);
});
