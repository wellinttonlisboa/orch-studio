/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioApi } from "../src/application/ports.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import * as schema from "../src/infrastructure/schemas.ts";
import { SplashScreen } from "../src/ui/pages/SplashScreen.tsx";
import { RING_DESKTOP, RING_TOUCH, ringClearance, ringPercent } from "../src/ui/splash/ring.ts";
import {
  splashRevealDelayMs,
  SPLASH_REVEAL_DELAY_MS,
  SPLASH_SLOW_AFTER_MS,
  SPLASH_STEPS,
} from "../src/ui/splash/steps.ts";
import {
  formatBootstrapError,
  resolveSplashStepDwellMs,
  runSplashBootstrap,
  SPLASH_STEP_DWELL_MS,
  yieldForSplashStepProgress,
} from "../src/ui/splash/run-bootstrap.ts";
import { notifyDesktopSplashStep, resetDesktopSplashMirror } from "../src/ui/splash/desktop-handoff.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const project = {
  id: "demo",
  name: "demo",
  path: "/tmp/demo",
  initialized: true,
  exists: true,
  git: true,
  owner: "dev@test",
  ownerName: "Dev",
};

const profile = {
  owner: "dev@test",
  name: "Dev",
  email: "dev@test",
  avatar: "",
  shortcuts: {},
};

function emittedStepSequence(indices: number[]): number[] {
  return indices.reduce<number[]>((acc, n) => {
    if (acc.length === 0 || acc[acc.length - 1] !== n) acc.push(n);
    return acc;
  }, []);
}

const server = setupServer(
  http.get("http://localhost/api/session", () =>
    HttpResponse.json({ version: "2.13.0", port: 4317, editor: "cursor" }),
  ),
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "cursor" })),
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

describe("SplashScreen", () => {
  beforeEach(() => {
    setLang("en");
    try {
      localStorage.setItem("orch-studio-lang", "en");
    } catch {
      /* jsdom */
    }
  });

  it("shows missing session key state", () => {
    render(<SplashScreen mode="token" stepIndex={0} version="" reducedMotion replayKey={1} />);
    expect(screen.getByText(/link.*orch serve/i)).toBeInTheDocument();
    expect(screen.getByText(/#token=/i)).toBeInTheDocument();
  });

  it("shows server error with retry and details", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <SplashScreen
        mode="error"
        stepIndex={1}
        version=""
        reducedMotion
        replayKey={2}
        errorDetail="GET /api/session → falhou"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/could not reach orch serve/i);
    await user.click(screen.getByRole("button", { name: /Try again/i }));
    expect(onRetry).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: /Show details/i }));
    expect(screen.getByText(/GET \/api\/session → falhou/i)).toBeInTheDocument();
  });

  it("shows boot progress", () => {
    render(
      <SplashScreen mode="booting" stepIndex={2} version="2.13.0" reducedMotion replayKey={3} revealDelayMs={0} />,
    );
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "60");
    expect(screen.getByText(/loading your projects/i)).toBeInTheDocument();
    expect(screen.getByText(/orch 2\.13\.0/i)).toBeInTheDocument();
  });

  it("honors reduced motion via static class", () => {
    const { container } = render(
      <SplashScreen mode="booting" stepIndex={0} version="" reducedMotion replayKey={4} revealDelayMs={0} />,
    );
    expect(container.querySelector(".splash-static")).toBeTruthy();
  });
});

describe("SplashScreen progress ring", () => {
  beforeEach(() => setLang("en"));

  it("fills 20% of the ring per boot step and moves the dots with it", () => {
    const { rerender } = render(
      <SplashScreen mode="booting" stepIndex={0} version="" reducedMotion replayKey={1} revealDelayMs={0} />,
    );
    const fill = () => screen.getByTestId("splash-ring-fill");
    const expected = [20, 40, 60, 80, 100];
    expect(SPLASH_STEPS).toHaveLength(expected.length);
    expected.forEach((pct, index) => {
      rerender(
        <SplashScreen mode="booting" stepIndex={index} version="" reducedMotion replayKey={1} revealDelayMs={0} />,
      );
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", String(pct));
      expect(fill()).toHaveAttribute("data-pct", String(pct));
      const circumference = 2 * Math.PI * Number(fill().getAttribute("r"));
      expect(Number(fill().getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference * (1 - pct / 100), 3);
      const dots = Array.from(document.querySelectorAll(".splash-dot")).map((d) => d.getAttribute("data-state"));
      expect(dots.filter((d) => d === "done")).toHaveLength(index);
      expect(dots[index]).toBe("active");
      expect(dots).toHaveLength(5);
    });
  });

  it("counts only finished steps on a failure", () => {
    expect(ringPercent(1, true)).toBe(20);
    expect(ringPercent(1, false)).toBe(40);
    expect(ringPercent(9, false)).toBe(100);
    expect(ringPercent(0, true)).toBe(0);
  });

  it("keeps a clear gap between the icon and the ring on whole pixels", () => {
    for (const size of [RING_DESKTOP, RING_TOUCH]) {
      expect(Number.isInteger(size.ring)).toBe(true);
      expect(Number.isInteger(size.mark)).toBe(true);
      expect(ringClearance(size)).toBeGreaterThanOrEqual(12);
      expect(ringClearance(size)).toBeLessThanOrEqual(16);
    }
    render(<SplashScreen mode="booting" stepIndex={1} version="" reducedMotion replayKey={1} revealDelayMs={0} />);
    expect(document.querySelector(".splash-ring")).toHaveStyle({ width: "152px", height: "152px" });
  });

  it("turns the ring red and names the step it stopped at on error", () => {
    render(
      <SplashScreen
        mode="error"
        stepIndex={1}
        version=""
        reducedMotion
        replayKey={2}
        errorDetail="x"
        onRetry={() => {}}
      />,
    );
    const fill = screen.getByTestId("splash-ring-fill");
    expect(fill).toHaveAttribute("data-failed", "true");
    expect(fill).toHaveAttribute("data-pct", "20");
    expect(fill.getAttribute("style")).toContain("--color-bad-ink");
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(/Stopped at “Connecting to orch serve”\./);
    expect(screen.getByRole("button", { name: /Try again/i }).className).toMatch(/from-violet/);
    expect(screen.getByRole("button", { name: /Show details/i }).className).toMatch(/border-line-2/);
  });

  it("styles the missing session key card like the error card", () => {
    render(<SplashScreen mode="token" stepIndex={0} version="" reducedMotion replayKey={1} />);
    expect(screen.getByTestId("splash-ring-fill")).toHaveAttribute("data-pct", "0");
    expect(document.querySelector(".splash-card")).toBeTruthy();
  });
});

describe("SplashScreen timing", () => {
  beforeEach(() => {
    setLang("en");
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("says a step is slow after 8 seconds and resets on the next step", () => {
    const props = { mode: "booting" as const, version: "", reducedMotion: true, replayKey: 1, revealDelayMs: 0 };
    const { rerender } = render(<SplashScreen {...props} stepIndex={2} />);
    act(() => {
      vi.advanceTimersByTime(SPLASH_SLOW_AFTER_MS - 1);
    });
    expect(screen.queryByText("Taking longer than usual…")).toBeNull();
    expect(screen.getByText(/loading your projects/i)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText("Taking longer than usual…")).toBeInTheDocument();
    rerender(<SplashScreen {...props} stepIndex={3} />);
    expect(screen.queryByText("Taking longer than usual…")).toBeNull();
    expect(screen.getByText(/reading your profile/i)).toBeInTheDocument();
  });

  it("stays visible after the desktop boot flag clears and the reveal delay would rise", () => {
    window.__ORCH_DESKTOP__ = true;
    window.__ORCH_DESKTOP_BOOT__ = true;
    const view = render(
      <SplashScreen mode="booting" stepIndex={1} version="" reducedMotion replayKey={1} revealDelayMs={0} />,
    );
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    window.__ORCH_DESKTOP_BOOT__ = false;
    view.rerender(
      <SplashScreen mode="booting" stepIndex={2} version="" reducedMotion replayKey={1} revealDelayMs={300} />,
    );
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.getByText(/loading your projects/i)).toBeInTheDocument();
    delete window.__ORCH_DESKTOP__;
    delete window.__ORCH_DESKTOP_BOOT__;
  });

  it("shows boot progress immediately only during the native-overlay boot handoff", () => {
    window.__ORCH_DESKTOP__ = true;
    window.__ORCH_DESKTOP_BOOT__ = true;
    expect(splashRevealDelayMs()).toBe(0);
    render(<SplashScreen mode="booting" stepIndex={0} version="" reducedMotion replayKey={9} revealDelayMs={0} />);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    window.__ORCH_DESKTOP_BOOT__ = false;
    expect(splashRevealDelayMs()).toBe(SPLASH_REVEAL_DELAY_MS);
    delete window.__ORCH_DESKTOP__;
    delete window.__ORCH_DESKTOP_BOOT__;
  });

  it("stays invisible for the first 300ms of a boot, then shows the progress", () => {
    render(<SplashScreen mode="booting" stepIndex={0} version="" reducedMotion replayKey={1} />);
    expect(SPLASH_REVEAL_DELAY_MS).toBe(300);
    expect(screen.queryByRole("progressbar")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(SPLASH_REVEAL_DELAY_MS - 1);
    });
    expect(screen.queryByRole("progressbar")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("never delays an error or the missing key card", () => {
    render(<SplashScreen mode="error" stepIndex={1} version="" reducedMotion replayKey={1} onRetry={() => {}} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

describe("runSplashBootstrap", () => {
  it("reports step 0 before step 1 across a display frame", async () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => cb(0));
      return 1;
    });
    const parsedProjects = schema.project.array().parse([project]);
    const api = {
      session: vi.fn(async () => ({ version: "2.13.0", port: 4317, editor: "" })),
      projects: vi.fn(async () => parsedProjects),
      profile: vi.fn(async () => profile),
      health: vi.fn(async () => ({ ok: true, checks: [], pending: [] })),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    const steps: number[] = [];
    const noPace = { paceSteps: false, stepDwellMs: 0 };
    const boot = runSplashBootstrap(
      api,
      queryClient,
      { pathname: "/", search: "" },
      (p) => steps.push(p.stepIndex),
      noPace,
    );
    expect(steps).toEqual([0]);
    await yieldForSplashStepProgress({ stepDwellMs: 0 });
    expect(steps.slice(0, 2)).toEqual([0, 1]);
    await boot;
    vi.unstubAllGlobals();
  });

  it("loads session, projects, and profile with Zod", async () => {
    const parsedProjects = schema.project.array().parse([project]);
    const api = {
      session: vi.fn(async () => ({ version: "2.13.0", port: 4317, editor: "" })),
      projects: vi.fn(async () => parsedProjects),
      profile: vi.fn(async () => profile),
      health: vi.fn(async () => ({ ok: true, checks: [], pending: [] })),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    const steps: number[] = [];
    const result = await runSplashBootstrap(
      api,
      queryClient,
      { pathname: "/p/demo", search: "" },
      (p) => steps.push(p.stepIndex),
      { paceSteps: false, stepDwellMs: 0 },
    );
    expect(result.version).toBe("2.13.0");
    expect(api.session).toHaveBeenCalled();
    expect(api.projects).toHaveBeenCalled();
    expect(api.profile).toHaveBeenCalled();
    expect(api.health).toHaveBeenCalled();
    expect(steps.length).toBeGreaterThan(0);
  });

  it("fails when session does not respond", async () => {
    server.use(http.get("/api/session", () => HttpResponse.error()));
    const api = {
      session: async () => {
        const res = await fetch("/api/session");
        if (!res.ok) throw new Error("Network");
        return res.json();
      },
      projects: vi.fn(),
      profile: vi.fn(),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    await expect(runSplashBootstrap(api, queryClient, { pathname: "/", search: "" }, () => {})).rejects.toThrow();
    expect(formatBootstrapError(new Error("Network"))).toMatch(/GET \/api\/session → Network/);
    expect(formatBootstrapError(new Error("Network"))).toMatch(/orch serve/i);
  });

  it("uses MSW on /api/session route", async () => {
    const res = await fetch("http://localhost/api/session");
    const data = (await res.json()) as { version: string };
    expect(data.version).toBe("2.13.0");
  });

  it("emits steps 0–4 in order when booting at root without a project id", async () => {
    const parsedProjects = schema.project.array().parse([project]);
    const api = {
      session: vi.fn(async () => ({ version: "2.13.0", port: 4317, editor: "" })),
      projects: vi.fn(async () => parsedProjects),
      profile: vi.fn(async () => profile),
      health: vi.fn(async () => ({ ok: true, checks: [], pending: [] })),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    const steps: number[] = [];
    await runSplashBootstrap(api, queryClient, { pathname: "/", search: "" }, (p) => steps.push(p.stepIndex), {
      paceSteps: false,
      stepDwellMs: 0,
    });
    expect(emittedStepSequence(steps)).toEqual([0, 1, 2, 3, 4]);
    expect(api.health).toHaveBeenCalled();
  });

  it("emits steps 0–4 with zero projects and skips health fetch", async () => {
    const api = {
      session: vi.fn(async () => ({ version: "2.13.0", port: 4317, editor: "" })),
      projects: vi.fn(async () => []),
      profile: vi.fn(async () => profile),
      health: vi.fn(async () => ({ ok: true, checks: [], pending: [] })),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    const steps: number[] = [];
    await runSplashBootstrap(api, queryClient, { pathname: "/", search: "" }, (p) => steps.push(p.stepIndex), {
      paceSteps: false,
      stepDwellMs: 0,
    });
    expect(emittedStepSequence(steps)).toEqual([0, 1, 2, 3, 4]);
    expect(api.health).not.toHaveBeenCalled();
  });

  it("mirrors steps 0–4 monotonically during desktop boot handoff", async () => {
    const postMessage = vi.fn();
    window.__ORCH_DESKTOP__ = true;
    window.__ORCH_DESKTOP_BOOT__ = true;
    window.webkit = { messageHandlers: { orchDesktop: { postMessage } } };
    resetDesktopSplashMirror();
    const parsedProjects = schema.project.array().parse([project]);
    const api = {
      session: vi.fn(async () => ({ version: "2.13.0", port: 4317, editor: "" })),
      projects: vi.fn(async () => parsedProjects),
      profile: vi.fn(async () => profile),
      health: vi.fn(async () => ({ ok: true, checks: [], pending: [] })),
    } as unknown as StudioApi;
    const queryClient = createStudioQueryClient();
    const mirrored: number[] = [];
    await runSplashBootstrap(
      api,
      queryClient,
      { pathname: "/", search: "" },
      (p) => {
        notifyDesktopSplashStep(p.stepIndex);
        mirrored.push(p.stepIndex);
      },
      { paceSteps: false, stepDwellMs: 0 },
    );
    expect(emittedStepSequence(mirrored)).toEqual([0, 1, 2, 3, 4]);
    const progressCalls = postMessage.mock.calls
      .map((c) => c[0])
      .filter((m: { type?: string }) => m.type === "splash-progress")
      .map((m: { stepIndex: number }) => m.stepIndex);
    expect(emittedStepSequence(progressCalls)).toEqual([0, 1, 2, 3, 4]);
    delete window.__ORCH_DESKTOP__;
    delete window.__ORCH_DESKTOP_BOOT__;
    delete window.webkit;
  });
});

describe("splash bootstrap pacing", () => {
  afterEach(() => {
    delete window.__ORCH_DESKTOP__;
    delete window.__ORCH_DESKTOP_BOOT__;
  });

  it("skips dwell when pacing is disabled or stepDwellMs is 0", () => {
    expect(resolveSplashStepDwellMs({ paceSteps: false })).toBe(0);
    expect(resolveSplashStepDwellMs({ stepDwellMs: 0 })).toBe(0);
  });

  it("dwells on desktop boot handoff", () => {
    window.__ORCH_DESKTOP__ = true;
    window.__ORCH_DESKTOP_BOOT__ = true;
    expect(resolveSplashStepDwellMs({ paceSteps: true })).toBe(SPLASH_STEP_DWELL_MS);
  });

  it("skips dwell in browser before the splash reveal delay elapses", () => {
    window.__ORCH_DESKTOP__ = false;
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now);
    expect(
      resolveSplashStepDwellMs({
        paceSteps: true,
        bootStartedAt: now,
        revealDelayMs: 300,
      }),
    ).toBe(0);
    vi.spyOn(Date, "now").mockReturnValue(now + 301);
    expect(
      resolveSplashStepDwellMs({
        paceSteps: true,
        bootStartedAt: now,
        revealDelayMs: 300,
      }),
    ).toBe(SPLASH_STEP_DWELL_MS);
    vi.restoreAllMocks();
  });

  it("yieldForSplashStepProgress respects zero dwell in tests", async () => {
    vi.useFakeTimers();
    const p = yieldForSplashStepProgress({ stepDwellMs: 0 });
    await vi.runAllTimersAsync();
    await p;
    vi.useRealTimers();
  });
});
