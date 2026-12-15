/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { avatarClassName } from "../../src/shared/ui/ds/avatar.tsx";
import { Avatar, AvatarFallback } from "../../src/shared/ui/primitives/avatar.tsx";

afterEach(() => cleanup());

const WHITE_RING = /\bborder-(text|white)\b|border:\s*[\d.]+px solid #(fff|ffffff|f7f8fc)\b/i;

const read = (file: string) => readFileSync(resolve(__dirname, "../..", file), "utf8");

describe("the user avatar", () => {
  it("has no ring and keeps the transparent fill with #c4b5fd initials", () => {
    const cls = avatarClassName("owner size-[26px]");
    expect(cls).not.toMatch(/border|shadow-/);
    expect(cls).toContain("bg-transparent");
    expect(cls).toContain("text-[#c4b5fd]");
  });

  it("renders the shared Avatar primitive without a border", () => {
    const { container } = render(
      <Avatar>
        <AvatarFallback>WL</AvatarFallback>
      </Avatar>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).not.toMatch(/\bborder/);
  });

  it("draws no white ring anywhere the avatar renders", () => {
    const files = [
      "src/shared/ui/ds/avatar.tsx",
      "src/shared/ui/ds/top-actions.tsx",
      "src/shared/ui/primitives/avatar.tsx",
      "src/ui/pages/settings/settings-avatar.tsx",
      "src/ui/pages/settings/SettingsDialog.tsx",
      "src/ui/pages/settings/SettingsMobilePage.tsx",
      "src/ui/shell/mobile-chrome.tsx",
    ];
    for (const file of files) {
      const lines = read(file)
        .split("\n")
        .filter((line) => /rounded-full/.test(line) && /c4b5fd|SettingsAvatar|Avatar\b/.test(line));
      for (const line of lines) expect(line, file).not.toMatch(WHITE_RING);
    }
    const css = read("src/ui/styles.css");
    const kanban = css.slice(css.indexOf(".kanban-card-avatar {"));
    expect(kanban.slice(0, kanban.indexOf("}"))).not.toMatch(/(^|\s)border(-(?!radius|box)[a-z]+)?:/);
  });
});
