import type { Story } from "@ladle/react";
import { useState } from "react";
import { SegGroup } from "../src/shared/ui/ds/seg-group.tsx";
import { Button } from "../src/shared/ui/ds/button.tsx";
import { SplashScreen, type SplashScreenMode } from "../src/ui/pages/SplashScreen.tsx";

export const SplashIniciando: Story = () => (
  <div className="color-scheme-dark bg-bg">
    <SplashScreen mode="booting" stepIndex={2} stepsDone={false} version="2.13.0" reducedMotion replayKey={1} />
  </div>
);

export const SplashErro: Story = () => (
  <div className="color-scheme-dark bg-bg">
    <SplashScreen
      mode="error"
      stepIndex={1}
      stepsDone={false}
      version=""
      reducedMotion
      replayKey={2}
      errorDetail={
        "GET /api/session → net::ERR_CONNECTION_REFUSED\ntentativas: 3 · última às 15:36 (UTC-3)\n\nNo terminal do projeto, rode:\n  orch serve\ne abra o link que ele mostrar."
      }
      onRetry={() => {}}
    />
  </div>
);

export const SplashSemChave: Story = () => (
  <div className="color-scheme-dark bg-bg">
    <SplashScreen mode="token" stepIndex={0} stepsDone={false} version="" reducedMotion replayKey={3} />
  </div>
);

export const SplashMovimentoReduzido: Story = () => (
  <div className="color-scheme-dark bg-bg">
    <SplashScreen mode="booting" stepIndex={1} stepsDone={false} version="2.13.0" reducedMotion replayKey={4} />
  </div>
);

export const SplashStates: Story = () => {
  const [mode, setMode] = useState<SplashScreenMode>("booting");
  const [motion, setMotion] = useState<"normal" | "reduced">("normal");
  const [run, setRun] = useState(0);
  const reduced = motion === "reduced";
  return (
    <div className="min-h-dvh bg-bg p-4 color-scheme-dark">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SegGroup<SplashScreenMode>
          label="Estado"
          value={mode}
          onChange={(v) => {
            setMode(v);
            setRun((r) => r + 1);
          }}
          items={[
            { k: "booting", label: "Iniciando" },
            { k: "error", label: "Servidor não responde" },
            { k: "token", label: "Sem a chave" },
          ]}
        />
        <SegGroup<"normal" | "reduced">
          label="Movimento"
          value={motion}
          onChange={(v) => {
            setMotion(v);
            setRun((r) => r + 1);
          }}
          items={[
            { k: "normal", label: "Movimento normal" },
            { k: "reduced", label: "Movimento reduzido" },
          ]}
        />
        <Button variant="neutral" size={36} icon="play" type="button" onClick={() => setRun((r) => r + 1)}>
          Reproduzir
        </Button>
      </div>
      <SplashScreen
        mode={mode}
        stepIndex={mode === "booting" ? 1 : 0}
        stepsDone={false}
        version="2.13.0"
        reducedMotion={reduced}
        replayKey={run}
        errorDetail={
          mode === "error"
            ? "GET /api/session → net::ERR_CONNECTION_REFUSED\ntentativas: 3 · última às 15:36 (UTC-3)\n\nNo terminal do projeto, rode:\n  orch serve\ne abra o link que ele mostrar."
            : undefined
        }
        onRetry={() => {
          setMode("booting");
          setRun((r) => r + 1);
        }}
      />
    </div>
  );
};
