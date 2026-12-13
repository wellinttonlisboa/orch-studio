/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SettingsMobilePage } from "../src/ui/pages/settings/SettingsMobilePage.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

beforeAll(() => setLang("en"));

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: () => "phone" as const,
}));

vi.mock("../src/ui/context.tsx", () => ({
  useProfile: () => ({ name: "Test User", email: "dev@test.com", avatar: null }),
  useSessionVersion: () => "2.13.0",
}));

vi.mock("../src/ui/router/navigation.tsx", async () => {
  const actual = await vi.importActual<typeof import("../src/ui/router/navigation.tsx")>(
    "../src/ui/router/navigation.tsx",
  );
  return {
    ...actual,
    Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
      <a href={to} className={className}>
        {children}
      </a>
    ),
    navigate: vi.fn(),
  };
});

afterEach(() => cleanup());

describe("Settings mobile page", () => {
  it("lists sections with 44px rows", () => {
    render(<SettingsMobilePage section={null} pid={null} />);
    const root = screen.getByTestId("settings-mobile");
    const profile = within(root).getByRole("link", { name: /Profile/i });
    expect(profile).toHaveClass("min-h-11");
    expect(within(root).getByRole("link", { name: /Interface/i })).toBeTruthy();
  });

  it("renders section body when a section is active", () => {
    render(<SettingsMobilePage section="ui" pid={null} />);
    expect(screen.getByTestId("settings-mobile-section")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Interface" })).toBeTruthy();
  });
});
