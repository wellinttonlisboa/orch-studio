/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { IconButton } from "../../src/shared/ui/ds/icon-button.tsx";

afterEach(() => cleanup());

describe("DS IconButton", () => {
  test("open tone uses the violet selected gradient", () => {
    render(<IconButton icon="bell" label="Notificações" open />);
    expect(screen.getByRole("button")).toHaveClass("from-selected-from", "to-selected-to", "text-white");
    expect(screen.getByRole("button")).not.toHaveClass("bg-text");
  });

  test("32 px size", () => {
    render(<IconButton icon="bell" label="Sino" size={32} />);
    expect(screen.getByRole("button")).toHaveClass("size-8");
  });
});
