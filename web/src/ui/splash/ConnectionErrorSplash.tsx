import { useCallback, useState } from "react";
import { SplashScreen, usePrefersReducedMotion } from "../pages/SplashScreen.tsx";
import { peekConnectionErrorDetail } from "./run-bootstrap.ts";

/** Full-screen connection error (bootstrap failure or `/connection-error`), without app chrome. */
export function ConnectionErrorSplash({ initialDetail }: { initialDetail?: string }) {
  const reducedMotion = usePrefersReducedMotion();
  const [replayKey, setReplayKey] = useState(0);
  const [errorDetail] = useState(() => initialDetail ?? peekConnectionErrorDetail());

  const onRetry = useCallback(() => {
    setReplayKey((k) => k + 1);
    window.location.reload();
  }, []);

  return (
    <SplashScreen
      mode="error"
      stepIndex={1}
      stepsDone={false}
      version=""
      reducedMotion={reducedMotion}
      replayKey={replayKey}
      errorDetail={errorDetail}
      onRetry={onRetry}
    />
  );
}
