/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { Button } from "../../src/shared/ui/ds/button.tsx";

afterEach(() => cleanup());

describe("DS Button", () => {
  test("primary, you, neutral, ghost, and danger variants", () => {
    const { rerender } = render(<Button variant="primary">Primary</Button>);
    expect(screen.getByRole("button")).toHaveClass("from-violet");

    rerender(<Button variant="you">You</Button>);
    expect(screen.getByRole("button")).toHaveClass("bg-you");

    rerender(<Button variant="ghost">Ghost</Button>);
    expect(screen.getByRole("button")).toHaveClass("border-transparent");

    rerender(<Button variant="danger">Danger</Button>);
    expect(screen.getByRole("button")).toHaveClass("bg-bad/15", "border-bad/45");

    rerender(<Button variant="destructive">Destructive</Button>);
    expect(screen.getByRole("button")).toHaveClass("hover:bg-bad/25");
  });

  test("36 px and 32 px sizes", () => {
    const { rerender } = render(<Button size={36}>Md</Button>);
    expect(screen.getByRole("button")).toHaveClass("h-9");

    rerender(<Button size={32}>Sm</Button>);
    expect(screen.getByRole("button")).toHaveClass("h-8");
  });
});
