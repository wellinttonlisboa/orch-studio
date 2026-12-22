import type { QueryClient } from "@tanstack/react-query";
import type { StudioApi } from "../../application/ports.ts";
import {
  healthQueryOptions,
  profileQueryOptions,
  projectsQueryOptions,
  sessionQueryOptions,
} from "../../infrastructure/query/options.ts";
import { parseRoute, routePid } from "../router/hrefs.ts";
import { t, type I18nKey } from "../i18n/index.ts";
import { isOrchDesktopShell } from "./desktop-handoff.ts";
import { SPLASH_REVEAL_DELAY_MS } from "./steps.ts";
import type { SplashStepKey } from "./steps.ts";

export const CONNECTION_ERROR_STORAGE_KEY = "orch-studio-connection-error";

/** Minimum time each bootstrap step stays on screen when pacing is active (desktop boot / visible splash). */
export const SPLASH_STEP_DWELL_MS = 160;

export type BootstrapContext = {
  pathname: string;
  search: string;
};

export type BootstrapProgress = {
  stepIndex: number;
  stepKey: SplashStepKey;
  version: string;
};

export type SplashBootstrapPacing = {
  /** When false, skip artificial dwell (unit tests, reduced motion). */
  paceSteps?: boolean;
  /** Overrides resolved dwell; use 0 in tests. */
  stepDwellMs?: number;
  /** Epoch ms when bootstrap started (for browser anti-flash pacing). */
  bootStartedAt?: number;
  /** Splash reveal delay at boot start (browser anti-flash). */
  revealDelayMs?: number;
};

/** Yields through the next display frame so a step can paint before the next runs. */
export function yieldForSplashStep(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") {
      queueMicrotask(resolve);
      return;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function desktopBootSplashActive(): boolean {
  return typeof window !== "undefined" && isOrchDesktopShell() && window.__ORCH_DESKTOP_BOOT__ === true;
}

/** Dwell after a step paints: desktop boot always; browser only once the splash would be visible. */
export function resolveSplashStepDwellMs(pacing: SplashBootstrapPacing = {}): number {
  if (pacing.stepDwellMs !== undefined) return pacing.stepDwellMs;
  if (pacing.paceSteps === false) return 0;
  if (desktopBootSplashActive()) return SPLASH_STEP_DWELL_MS;
  const started = pacing.bootStartedAt ?? Date.now();
  const reveal = pacing.revealDelayMs ?? SPLASH_REVEAL_DELAY_MS;
  if (Date.now() - started >= reveal) return SPLASH_STEP_DWELL_MS;
  return 0;
}

export async function yieldForSplashStepProgress(pacing: SplashBootstrapPacing = {}): Promise<void> {
  await yieldForSplashStep();
  await sleep(resolveSplashStepDwellMs(pacing));
}

export async function runSplashBootstrap(
  api: StudioApi,
  queryClient: QueryClient,
  ctx: BootstrapContext,
  onProgress: (p: BootstrapProgress) => void,
  pacing: SplashBootstrapPacing = {},
): Promise<{ version: string }> {
  let version = "";
  const route = parseRoute(ctx.pathname, ctx.search);
  const pid = routePid(route);

  const progress = (stepIndex: number, stepKey: SplashStepKey) => {
    onProgress({ stepIndex, stepKey, version });
  };

  progress(0, "token");
  await yieldForSplashStepProgress(pacing);

  progress(1, "server");
  try {
    const session = await queryClient.fetchQuery(sessionQueryOptions(api));
    version = session.version;
    onProgress({ stepIndex: 1, stepKey: "server", version });
  } catch (e) {
    throw enrichConnectionError(e);
  }
  await yieldForSplashStepProgress(pacing);

  progress(2, "projects");
  const projects = await queryClient.fetchQuery(projectsQueryOptions(api));
  await yieldForSplashStepProgress(pacing);

  progress(3, "profile");
  await queryClient.fetchQuery(profileQueryOptions(api, pid));
  await yieldForSplashStepProgress(pacing);

  const project = pid ? projects.find((p) => p.id === pid) : undefined;
  progress(4, "doctor");
  await yieldForSplashStepProgress(pacing);
  const healthPid = pid && project?.initialized ? pid : projects.find((p) => p.initialized)?.id;
  if (healthPid) {
    try {
      await queryClient.fetchQuery(healthQueryOptions(api, healthPid));
    } catch {
      /* doctor step still completes visually; boot continues without projects */
    }
  }

  return { version };
}

function enrichConnectionError(cause: unknown): Error {
  const base =
    cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "ui.bootstrap.connection.failure";
  const err = new Error(base);
  err.name = "BootstrapConnectionError";
  return err;
}

export function formatBootstrapError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const msg = raw.startsWith("ui.") ? t(raw as I18nKey) : raw;
  return t("ui.bootstrap.error.detail", { msg });
}

export function rememberConnectionErrorDetail(detail: string): void {
  try {
    sessionStorage.setItem(CONNECTION_ERROR_STORAGE_KEY, detail);
  } catch {
    /* storage unavailable */
  }
}

export function takeConnectionErrorDetail(): string | undefined {
  try {
    const value = sessionStorage.getItem(CONNECTION_ERROR_STORAGE_KEY);
    if (value) sessionStorage.removeItem(CONNECTION_ERROR_STORAGE_KEY);
    return value ?? undefined;
  } catch {
    return undefined;
  }
}

export function peekConnectionErrorDetail(): string | undefined {
  try {
    return sessionStorage.getItem(CONNECTION_ERROR_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
