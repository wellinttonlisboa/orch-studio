/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SplashScreen } from "../src/ui/pages/SplashScreen.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "phone" as const }));

describe("SplashScreen mobile layout", () => {
  it("uses touch shell with stacked command on mobile", () => {
    setLang("en");
    const { container } = render(
      <SplashScreen
        mode="error"
        stepIndex={1}
        version="2.13.0"
        reducedMotion
        replayKey={1}
        errorDetail="GET /api/session failed"
        onRetry={() => {}}
      />,
    );
    expect(screen.getByTestId("splash-mobile")).toBeInTheDocument();
    expect(container.querySelector(".splash-screen-touch")).toBeTruthy();
    expect(container.querySelector(".splash-actions-touch")).toBeTruthy();
    const retry = screen.getByRole("button", { name: /Try again/i });
    expect(retry.className).toMatch(/min-h-11/);
  });

  it("uses the smaller ring on a phone", () => {
    render(<SplashScreen mode="booting" stepIndex={1} version="" reducedMotion replayKey={3} revealDelayMs={0} />);
    expect(document.querySelector(".splash-ring")).toHaveStyle({ width: "132px", height: "132px" });
  });

  it("stacks token URL on narrow viewports", () => {
    const { container } = render(<SplashScreen mode="token" stepIndex={0} version="" reducedMotion replayKey={2} />);
    expect(container.querySelector(".splash-cmd-touch")).toBeTruthy();
    expect(screen.getByText(/#token=/i)).toHaveClass("splash-cmd-url");
  });
});
