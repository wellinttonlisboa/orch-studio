/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import {
  jdHeadClassName,
  journalColumnHeadShellClassName,
  journalRowHeadClassName,
} from "../src/shared/ui/ds/terminal-ui.tsx";

describe("journal column headers", () => {
  it("uses a shared head shell on the table header row and the detail drawer header", () => {
    const shell = journalColumnHeadShellClassName();
    for (const token of ["box-border", "min-h-10", "border-b", "border-line", "py-0"]) {
      expect(shell).toContain(token);
    }
    expect(journalRowHeadClassName()).toContain(shell);
    expect(jdHeadClassName()).toContain(shell);
    expect(journalRowHeadClassName()).toContain("journal-table-head-row");
    expect(jdHeadClassName()).toContain("journal-detail-head");
  });
});
