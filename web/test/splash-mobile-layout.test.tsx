/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SplashScreen } from "../src/ui/pages/SplashScreen.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "phone" as const }));

describe("SplashScreen mobile layout", () => {
  it("usa shell mobile com ações tocáveis e comando empilhado", () => {
    setLang("en");
    const { container } = render(
      <SplashScreen
        mode="error"
        stepIndex={1}
        stepsDone={false}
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

  it("empilha a URL do token em telas estreitas", () => {
    const { container } = render(
      <SplashScreen mode="token" stepIndex={0} stepsDone={false} version="" reducedMotion replayKey={2} />,
    );
    expect(container.querySelector(".splash-cmd-touch")).toBeTruthy();
    expect(screen.getByText(/#token=/i)).toHaveClass("splash-cmd-url");
  });
});
