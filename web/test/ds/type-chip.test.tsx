/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { TypeChip } from "../../src/shared/ui/ds/type-chip.tsx";

afterEach(() => cleanup());

describe("TypeChip", () => {
  test("tipos feature, bug e hotfix", () => {
    const { rerender } = render(<TypeChip type="feature" />);
    expect(screen.getByText("feature")).toBeInTheDocument();

    rerender(<TypeChip type="bug" />);
    expect(screen.getByText("bug")).toBeInTheDocument();

    rerender(<TypeChip type="hotfix" />);
    expect(screen.getByText("hotfix")).toBeInTheDocument();
  });

  test("sem rótulo", () => {
    render(<TypeChip type="feature" label={false} />);
    expect(screen.queryByText("feature")).toBeNull();
  });
});
