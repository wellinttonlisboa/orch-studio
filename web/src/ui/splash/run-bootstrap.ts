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
import type { SplashStepKey } from "./steps.ts";

export const CONNECTION_ERROR_STORAGE_KEY = "orch-studio-connection-error";

export type BootstrapContext = {
  pathname: string;
  search: string;
  reducedMotion: boolean;
};

export type BootstrapProgress = {
  stepIndex: number;
  stepKey: SplashStepKey;
  version: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pace(stepIndex: number, reduced: boolean): Promise<void> {
  if (reduced) {
    await sleep(40);
    return;
  }
  const wait = stepIndex === 0 ? 1150 : 95;
  await sleep(wait);
}

export async function runSplashBootstrap(
  api: StudioApi,
  queryClient: QueryClient,
  ctx: BootstrapContext,
  onProgress: (p: BootstrapProgress) => void,
): Promise<{ version: string }> {
  let version = "";
  const route = parseRoute(ctx.pathname, ctx.search);
  const pid = routePid(route);

  onProgress({ stepIndex: 0, stepKey: "token", version });
  await pace(0, ctx.reducedMotion);

  onProgress({ stepIndex: 1, stepKey: "server", version });
  try {
    const session = await queryClient.fetchQuery(sessionQueryOptions(api));
    version = session.version;
    onProgress({ stepIndex: 1, stepKey: "server", version });
  } catch (e) {
    throw enrichConnectionError(e);
  }
  await pace(1, ctx.reducedMotion);

  onProgress({ stepIndex: 2, stepKey: "projects", version });
  await queryClient.fetchQuery(projectsQueryOptions(api));
  await pace(2, ctx.reducedMotion);

  const profilePid = pid;
  onProgress({ stepIndex: 3, stepKey: "profile", version });
  await queryClient.fetchQuery(profileQueryOptions(api, profilePid));
  await pace(3, ctx.reducedMotion);

  const projects = await queryClient.fetchQuery(projectsQueryOptions(api));
  const project = pid ? projects.find((p) => p.id === pid) : undefined;
  if (pid && project?.initialized) {
    onProgress({ stepIndex: 4, stepKey: "doctor", version });
    await queryClient.fetchQuery(healthQueryOptions(api, pid));
    await pace(4, ctx.reducedMotion);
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
