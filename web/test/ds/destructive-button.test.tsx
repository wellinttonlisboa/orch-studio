/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { actionButtonClassName } from "../../src/shared/ui/ds/action-button.tsx";
import { Button } from "../../src/shared/ui/ds/button.tsx";
import { destructiveButtonClassName } from "../../src/shared/ui/primitives/button.tsx";

afterEach(() => cleanup());

describe("destructive buttons", () => {
  test("the action button danger variant matches the Button primitive destructive treatment", () => {
    const danger = actionButtonClassName({ variant: "danger" });
    for (const cls of destructiveButtonClassName.split(" ")) expect(danger.split(" ")).toContain(cls);
    expect(danger).toContain("[&_svg]:text-bad");
    expect(danger).toContain("bg-bad/15");
    expect(danger).toContain("hover:border-bad/70");
    expect(danger).not.toContain("hover:enabled:border-[#3a4468]");
  });

  test("the Button primitive danger and destructive variants use the same definition", () => {
    const { rerender } = render(
      <Button variant="danger" icon="trash">
        Delete
      </Button>,
    );
    let button = screen.getByRole("button");
    for (const cls of destructiveButtonClassName.split(" ")) expect(button.className.split(" ")).toContain(cls);
    expect(button.className).toContain("text-bad-ink");
    expect(button.className).toContain("bg-bad/15");
    expect(button.querySelector("svg")).not.toBeNull();

    rerender(
      <Button variant="destructive" icon="trash">
        Delete
      </Button>,
    );
    button = screen.getByRole("button");
    expect(button.className).toContain("[&_svg]:text-bad");
    expect(button.className).toContain("hover:bg-bad/25");
  });
});
