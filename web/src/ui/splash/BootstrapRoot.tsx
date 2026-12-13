import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Studio } from "../../application/studio.ts";
import { createStudioQueryClient } from "../../infrastructure/query/client.ts";
import { HttpStudioApi, SseLiveEvents } from "../../infrastructure/http.ts";
import { StudioProvider } from "../context.tsx";
import { SplashScreen } from "../pages/SplashScreen.tsx";
import { lang } from "../i18n/index.ts";
import { router } from "../router/tanstack-tree.tsx";
import { formatBootstrapError, rememberConnectionErrorDetail, runSplashBootstrap } from "./run-bootstrap.ts";
import { SPLASH_STEPS } from "./steps.ts";

type Phase = "token" | "booting" | "error" | "ready";

export function BootstrapRoot({ token }: { token: string | null }) {
  const [phase, setPhase] = useState<Phase>(token ? "booting" : "token");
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
    if (!token) return;
    const queryClient = createStudioQueryClient();
    const studio = new Studio(new HttpStudioApi(token, "", lang), new SseLiveEvents(token), queryClient);
    setRuntime({ studio, queryClient });
    void startBoot(studio, queryClient);
    // replayKey dispara nova tentativa; startBoot segue reducedMotion atual
  }, [token, replayKey, startBoot]);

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

  if (!token) return splash;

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
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <RouterProvider router={router} />
      </StudioProvider>
    </QueryClientProvider>
  );
}
