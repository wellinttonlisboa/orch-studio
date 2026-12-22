/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DsIcon } from "../src/shared/ui/icons/index.ts";
import { countBadgeClassName, shellRailBtnClassName } from "../src/shared/ui/ds/shell-chrome.tsx";
import { setLang, t } from "../src/ui/i18n/index.ts";

afterEach(() => cleanup());

describe("shell count badge", () => {
  it("fills the border with the badge colour instead of a dark rail ring", () => {
    const badge = countBadgeClassName("status");
    expect(badge).toContain("border-[#93c5fd]");
    expect(badge).toContain("bg-[#93c5fd]");
    expect(badge).not.toContain("shadow-[0_0_0_2px_var(--color-rail)]");
    expect(badge).toContain("[a[aria-current=page]_&]:border-white/90");
  });

  it("renders the terminal rail badge without a contrasting outer ring", () => {
    setLang("en");
    render(
      <nav>
        <a href="/terminal" className={shellRailBtnClassName(true)} aria-current="page" aria-label={t("ui.terminal")}>
          <DsIcon name="term" size={20} />
          <span className={countBadgeClassName("status")}>1</span>
        </a>
      </nav>,
    );
    const badge = screen.getByText("1");
    expect(badge.className).toContain("bg-[#93c5fd]");
    expect(badge.className).toContain("border-[#93c5fd]");
    expect(badge.className).not.toContain("shadow-[0_0_0_2px");
  });
});
