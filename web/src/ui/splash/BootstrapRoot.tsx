import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Studio } from "../../application/studio.ts";
import { createStudioQueryClient } from "../../infrastructure/query/client.ts";
import { hadDeviceSession, HttpStudioApi, SseLiveEvents } from "../../infrastructure/http.ts";
import { StudioProvider } from "../context.tsx";
import { SplashScreen } from "../pages/SplashScreen.tsx";
import { lang } from "../i18n/index.ts";
import { router } from "../router/tanstack-tree.tsx";
import { PairingMobileFlow, type PairingMobileMode } from "../pairing/PairingMobileFlow.tsx";
import { formatBootstrapError, rememberConnectionErrorDetail, runSplashBootstrap } from "./run-bootstrap.ts";
import { SPLASH_STEPS } from "./steps.ts";
import { registerConnectionMonitor } from "../../infrastructure/connection/connection-monitor.ts";
import { syncWebUiFromSession } from "../../infrastructure/connection/connection-store.ts";
import { sessionQueryOptions } from "../../infrastructure/query/options.ts";

type AuthKind = "studio" | "device";

type Phase = "auth-loading" | "token" | "pair-gate" | "pair-gate-expired" | "pair-code" | "booting" | "error" | "ready";

function isPairPath(): boolean {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  return path === "/pair";
}

function isTouchClient(): boolean {
  return typeof window !== "undefined" && window.innerWidth < 1024;
}

export function BootstrapRoot({ token: initialToken }: { token: string | null }) {
  const [phase, setPhase] = useState<Phase>(initialToken ? "booting" : "auth-loading");
  const [auth, setAuth] = useState<{ kind: AuthKind; token: string | null } | null>(
    initialToken ? { kind: "studio", token: initialToken } : null,
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [stepsDone, setStepsDone] = useState(false);
  const [version, setVersion] = useState("");
  const [replayKey, setReplayKey] = useState(0);
  const [errorDetail, setErrorDetail] = useState<string | undefined>();
  const [runtime, setRuntime] = useState<{
    studio: Studio;
    queryClient: ReturnType<typeof createStudioQueryClient>;
  } | null>(null);

  const reducedMotion =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

  useEffect(() => {
    if (initialToken) return;
    let cancelled = false;
    void (async () => {
      if (isPairPath()) {
        if (!cancelled) setPhase("pair-code");
        return;
      }
      const probe = await HttpStudioApi.probeSession(lang, null);
      if (cancelled) return;
      if (probe === "ok") {
        setAuth({ kind: "device", token: null });
        setPhase("booting");
        return;
      }
      if (isTouchClient()) {
        setPhase(hadDeviceSession() ? "pair-gate-expired" : "pair-gate");
        return;
      }
      setPhase("token");
    })();
    return () => {
      cancelled = true;
    };
  }, [initialToken]);

  const startBoot = useCallback(
    async (studio: Studio, queryClient: ReturnType<typeof createStudioQueryClient>) => {
      setPhase("booting");
      setStepIndex(0);
      setStepsDone(false);
      setErrorDetail(undefined);
      try {
        queryClient.clear();
        const { version: v } = await runSplashBootstrap(
          studio.api,
          queryClient,
          {
            pathname: window.location.pathname,
            search: window.location.search,
            reducedMotion,
          },
          (p) => {
            setStepIndex(p.stepIndex);
            setVersion(p.version);
          },
        );
        const session =
          queryClient.getQueryData(sessionQueryOptions(studio.api).queryKey) ??
          (await queryClient.fetchQuery(sessionQueryOptions(studio.api)));
        syncWebUiFromSession(session.webUi);
        setVersion(v);
        setStepIndex(SPLASH_STEPS.length);
        setStepsDone(true);
        await new Promise((r) => setTimeout(r, reducedMotion ? 120 : 450));
        setPhase("ready");
      } catch (e) {
        const detail = formatBootstrapError(e);
        setErrorDetail(detail);
        rememberConnectionErrorDetail(detail);
        setPhase("error");
      }
    },
    [reducedMotion],
  );

  useEffect(() => {
    if (!auth || phase === "auth-loading" || phase === "token" || phase.startsWith("pair")) return;
    const queryClient = createStudioQueryClient();
    const httpToken = auth.kind === "studio" ? auth.token : null;
    const studio = new Studio(
      new HttpStudioApi(httpToken, "", lang, auth.kind === "studio" ? "studio" : "device"),
      new SseLiveEvents(auth.token ?? ""),
      queryClient,
    );
    setRuntime({ studio, queryClient });
    void startBoot(studio, queryClient);
  }, [auth, phase, replayKey, startBoot]);

  const onPaired = useCallback(() => {
    setAuth({ kind: "device", token: null });
    setPhase("booting");
    setReplayKey((k) => k + 1);
  }, []);

  const retry = useCallback(() => {
    setReplayKey((k) => k + 1);
  }, []);

  const splash = useMemo(() => {
    const mode = phase === "token" ? "token" : phase === "error" ? "error" : "booting";
    return (
      <SplashScreen
        mode={mode}
        stepIndex={stepIndex}
        stepsDone={stepsDone}
        version={version}
        reducedMotion={reducedMotion}
        replayKey={replayKey}
        errorDetail={errorDetail}
        onRetry={phase === "error" ? retry : undefined}
      />
    );
  }, [phase, stepIndex, stepsDone, version, reducedMotion, replayKey, errorDetail, retry]);

  if (phase === "auth-loading") return splash;

  if (phase === "pair-gate" || phase === "pair-gate-expired" || phase === "pair-code") {
    const mode: PairingMobileMode =
      phase === "pair-code" ? "code" : phase === "pair-gate-expired" ? "gate-expired" : "gate";
    return <PairingMobileFlow mode={mode} onPaired={onPaired} onEnterCode={() => setPhase("pair-code")} />;
  }

  if (phase === "token") return splash;

  if (phase !== "ready" || !runtime) return splash;

  return <AppShell studio={runtime.studio} queryClient={runtime.queryClient} />;
}

function AppShell({
  studio,
  queryClient,
}: {
  studio: Studio;
  queryClient: ReturnType<typeof createStudioQueryClient>;
}) {
  useEffect(() => registerConnectionMonitor(queryClient, studio.api), [queryClient, studio.api]);
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <RouterProvider router={router} />
      </StudioProvider>
    </QueryClientProvider>
  );
}
