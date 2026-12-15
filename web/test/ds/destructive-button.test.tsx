/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { actionButtonClassName } from "../../src/shared/ui/ds/action-button.tsx";
import { Button } from "../../src/shared/ui/ds/button.tsx";
import { destructiveButtonClassName } from "../../src/shared/ui/primitives/button.tsx";

afterEach(() => cleanup());

const RED_FILL_OR_TEXT = /bg-bad|text-bad-ink|border-bad-line/;

describe("destructive buttons", () => {
  test("the action button danger variant is the neutral outline with a red icon, shared with the Button primitive", () => {
    const danger = actionButtonClassName({ variant: "danger" });
    for (const cls of destructiveButtonClassName.split(" ")) expect(danger.split(" ")).toContain(cls);
    expect(danger).toContain("[&_svg]:text-bad");
    expect(danger).not.toMatch(RED_FILL_OR_TEXT);
  });

  test("the Button primitive danger and destructive variants use the same definition", () => {
    const { rerender } = render(
      <Button variant="danger" icon="trash">
        Delete
      </Button>,
    );
    let button = screen.getByRole("button");
    for (const cls of destructiveButtonClassName.split(" ")) expect(button.className.split(" ")).toContain(cls);
    expect(button.className).not.toMatch(RED_FILL_OR_TEXT);
    expect(button.querySelector("svg")).not.toBeNull();

    rerender(
      <Button variant="destructive" icon="trash">
        Delete
      </Button>,
    );
    button = screen.getByRole("button");
    expect(button.className).toContain("[&_svg]:text-bad");
    expect(button.className).not.toMatch(RED_FILL_OR_TEXT);
  });
});
