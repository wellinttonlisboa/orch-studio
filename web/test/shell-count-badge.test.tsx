/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DsIcon } from "../src/shared/ui/icons/index.ts";
import { countBadgeClassName, shellRailBtnClassName } from "../src/shared/ui/ds/shell-chrome.tsx";
import { setLang, t } from "../src/ui/i18n/index.ts";

afterEach(() => cleanup());

describe("shell count badge", () => {
  it("uses a borderless filled circle with tone background", () => {
    const badge = countBadgeClassName("status");
    expect(badge).toContain("border-0");
    expect(badge).toContain("bg-[#93c5fd]");
    expect(badge).not.toContain("border-2");
    expect(badge).not.toContain("[a[aria-current=page]_&]:border-white/90");
    expect(badge).toContain("min-w-[18px]");
    expect(badge).toContain("h-[18px]");
  });

  it("renders the terminal rail running count with dark amber needs tone", () => {
    setLang("en");
    render(
      <nav>
        <a href="/terminal" className={shellRailBtnClassName(true)} aria-current="page" aria-label={t("ui.terminal")}>
          <DsIcon name="term" size={20} />
          <span className={countBadgeClassName("needs")}>1</span>
        </a>
      </nav>,
    );
    const badge = screen.getByText("1");
    expect(badge.className).toContain("bg-you");
    expect(badge.className).toContain("border-0");
    expect(badge.className).not.toContain("border-you");
  });
});
