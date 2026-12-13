/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { IconButton } from "../../src/shared/ui/ds/icon-button.tsx";

afterEach(() => cleanup());

describe("DS IconButton", () => {
  test("tom aberto usa fundo claro", () => {
    render(<IconButton icon="bell" label="Notificações" open />);
    expect(screen.getByRole("button")).toHaveClass("bg-text");
  });

  test("tamanho 32 px", () => {
    render(<IconButton icon="bell" label="Sino" size={32} />);
    expect(screen.getByRole("button")).toHaveClass("size-8");
  });
});
