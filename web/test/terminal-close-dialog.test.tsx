/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { destructiveButtonClassName } from "../src/shared/ui/primitives/button.tsx";
import { setLang } from "../src/ui/i18n/index.ts";
import { CloseTerminalConfirmDialog } from "../src/ui/pages/Terminal.tsx";
import type { TerminalInfo } from "../src/domain/terminal.ts";

afterEach(() => cleanup());

const terminal: TerminalInfo = {
  id: "t1",
  project: "demo",
  cwd: "/tmp/demo",
  title: "zsh",
  kind: "project",
  card: "",
  started: 1,
  running: true,
  exit: null,
};

describe("CloseTerminalConfirmDialog", () => {
  it("uses DS neutral and destructive buttons with hover and focus styles", () => {
    setLang("en");
    render(<CloseTerminalConfirmDialog terminal={terminal} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    const cancel = screen.getByRole("button", { name: "Cancel" });
    const terminate = screen.getByRole("button", { name: "Terminate and close" });
    expect(cancel.className).toContain("hover:border-[#3a4468]");
    expect(cancel.className).toContain("focus-visible:outline-muted");
    for (const cls of destructiveButtonClassName.split(" ")) {
      expect(terminate.className.split(" ")).toContain(cls);
    }
    expect(terminate.className).toContain("hover:border-bad/70");
    expect(terminate.className).toContain("bg-bad/15");
    expect(terminate.querySelector("svg")).not.toBeNull();
  });
});
