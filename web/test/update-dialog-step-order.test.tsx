/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { UpdateCheck, UpdateJob, UpdateStep, UpdateStepId } from "../src/domain/project.ts";
import type { Studio } from "../src/application/studio.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { UpdateDialog } from "../src/ui/components/update.tsx";
import { setLang, t } from "../src/ui/i18n/index.ts";

const check: UpdateCheck = {
  current: "2.15.9",
  latest: "2.16.0",
  available: true,
  reason: "version",
  behind: 0,
  changes: 0,
  notes: [],
  skills: [],
  ts: 0,
  source: { kind: "index", path: "", index: "https://example.invalid/simple" },
  error: null,
};

const LABEL: Record<UpdateStepId, string> = {
  pull: "ui.pull.changes.from.the.orch.studio",
  skills: "ui.release.skills.that.changed.in.orch",
  install: "ui.install.the.cli.the.studio.and",
  app: "ui.rebuild.the.orch.studio.app",
  mod: "ui.update.the.claude.code.mod",
  files: "ui.update.orch.studio.files.in.the",
  restart: "ui.restart.the.studio",
};

function job(ids: UpdateStepId[], running: UpdateStepId): UpdateJob {
  const at = ids.indexOf(running);
  const steps: UpdateStep[] = ids.map((id, i) => ({
    id,
    status: i < at ? "done" : i === at ? "running" : "pending",
    seconds: i < at ? 1 : 0,
    detail: "",
  }));
  return { state: "running", target: "2.16.0", log: "", steps, projects: ["shop"] };
}

function studioWith(running: UpdateJob): Studio {
  return { api: { updateJob: async () => running } } as unknown as Studio;
}

async function shownOrder(ids: UpdateStepId[], running: UpdateStepId): Promise<string[]> {
  render(
    <StudioProvider studio={studioWith(job(ids, running))}>
      <UpdateDialog check={check} projects={[]} onClose={() => {}} />
    </StudioProvider>,
  );
  await waitFor(() => expect(document.querySelectorAll("ol > li").length).toBe(ids.length));
  return [...document.querySelectorAll("ol > li")].map((li) => li.textContent ?? "");
}

afterEach(cleanup);

describe("UpdateDialog step order", () => {
  for (const lang of ["pt", "en", "es"] as const) {
    it(`lists the steps in the order the job runs them (${lang})`, async () => {
      setLang(lang);
      const ids: UpdateStepId[] = ["install", "mod", "files", "app", "restart"];
      const shown = await shownOrder(ids, "files");
      ids.forEach((id, i) => expect(shown[i]).toContain(t(LABEL[id])));
    });
  }

  it("marks as done only the steps before the running one", async () => {
    setLang("en");
    const ids: UpdateStepId[] = ["install", "mod", "files", "app", "restart"];
    render(
      <StudioProvider studio={studioWith(job(ids, "files"))}>
        <UpdateDialog check={check} projects={[]} onClose={() => {}} />
      </StudioProvider>,
    );
    await waitFor(() => expect(document.querySelectorAll("ol > li").length).toBe(ids.length));
    const rows = [...document.querySelectorAll("ol > li")];
    expect(rows.map((r) => r.textContent?.includes(t("ui.now")))).toEqual([false, false, true, false, false]);
    expect(screen.getByText(t(LABEL.app))).toBeInTheDocument();
  });
});
