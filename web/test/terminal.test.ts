import { test } from "node:test";
import assert from "node:assert/strict";
import { keyBytes, Screen } from "../src/domain/terminal.ts";

test("lines, carriage return, backspace and colors", () => {
  const s = new Screen(40, 5);
  s.write("hello\r\nwor\bld\r\n\x1b[31mred\x1b[0m ok");
  assert.equal(s.text(), "hello\nwold\nred ok");
  const red = s.lines[s.offset + 2]![0]!.style;
  assert.equal(red.fg, "#f87171");
});

test("erase line and cursor moves, as shells redraw the prompt", () => {
  const s = new Screen(40, 5);
  s.write("$ git stats");
  s.write("\x1b[4D\x1b[Ktatus");
  assert.equal(s.text(), "$ git status");
  s.write("\r\x1b[2K$ ls");
  assert.equal(s.text(), "$ ls");
});

test("a program that redraws lines above (cursor up) and an escape cut in two chunks", () => {
  const s = new Screen(40, 5);
  s.write("one\r\ntwo\r\n");
  s.write("\x1b[2A\x1b[2Kuno\x1b");
  s.write("[1B\r\x1b[2Kdos");
  assert.equal(s.text(), "uno\ndos");
});

test("the screen scrolls into the scrollback and the alternate screen comes back", () => {
  const s = new Screen(20, 3);
  for (let i = 1; i <= 5; i++) s.write(`line ${i}\r\n`);
  assert.ok(s.text().startsWith("line 1\nline 2"));
  s.write("\x1b[?1049hfull screen app");
  assert.equal(s.text(), "full screen app");
  s.write("\x1b[?1049l");
  assert.ok(s.text().includes("line 5"));
});

test("keys go to the shell as a terminal sends them", () => {
  const k = (
    key: string,
    mods: Partial<{ ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey: boolean }> = {},
  ) => keyBytes({ key, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, ...mods });
  assert.equal(k("Enter"), "\r");
  assert.equal(k("c", { ctrlKey: true }), "\x03");
  assert.equal(k("ArrowUp"), "\x1b[A");
  assert.equal(k("Backspace"), "\x7f");
  assert.equal(k("v", { metaKey: true }), null);
});

test("the screen answers the queries that shells such as fish wait for", () => {
  const s = new Screen(80, 10);
  s.write("hi\x1b[c\x1b[>c\x1b[6n\x1b]11;?\x07");
  const r = s.takeReplies();
  assert.ok(r.startsWith("\x1b[?62;22c\x1b[>1;10;0c\x1b[1;3R"));
  assert.ok(r.includes("\x1b]11;rgb:"));
  assert.equal(s.takeReplies(), "");
  assert.equal(s.lines[0]!.map((c) => c.ch).join(""), "hi");
});
