/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { StatusChip } from "../../src/shared/ui/ds/status-chip.tsx";

afterEach(() => cleanup());

describe("StatusChip", () => {
  test("you, bad, agent, ok, and neutral tones", () => {
    const { rerender } = render(<StatusChip tone="you">Precisa de você</StatusChip>);
    expect(screen.getByText("Precisa de você")).toBeInTheDocument();

    rerender(<StatusChip tone="bad">Com erro</StatusChip>);
    expect(screen.getByText("Com erro")).toBeInTheDocument();

    rerender(<StatusChip tone="agent">Rodando</StatusChip>);
    rerender(<StatusChip tone="ok">Entregue</StatusChip>);
    rerender(<StatusChip tone="neutral">Neutro</StatusChip>);
    expect(screen.getByText("Neutro")).toBeInTheDocument();
  });

  test("optional side strip", () => {
    const { container, rerender } = render(<StatusChip tone="you">Com barra</StatusChip>);
    expect(container.querySelector("[aria-hidden]")).toBeTruthy();

    rerender(
      <StatusChip tone="you" noBar>
        Sem barra
      </StatusChip>,
    );
    expect(container.querySelector("[aria-hidden]")).toBeFalsy();
  });
});
