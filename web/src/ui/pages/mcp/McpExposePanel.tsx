import { useEffect, useState } from "react";
import type { RagExposeView } from "../../../domain/rag.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { cardClassName } from "../../../shared/ui/ds/surface.tsx";
import { FieldSelect } from "../../../shared/ui/ds/form-controls.tsx";
import { inputClassName } from "../../../shared/ui/ds/input.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { Toggle } from "../../../shared/ui/ds/toggle.tsx";
import { t } from "../../i18n/index.ts";
import { useStudio, useStudioState } from "../../context.tsx";

function CopyBlock({ label, value, testId }: { label: string; value: string; testId: string }) {
  const studio = useStudio();
  const copy = () => {
    void navigator.clipboard.writeText(value);
    studio.toast("ok", "mcp.expose.copied");
  };
  return (
    <div className="flex flex-col gap-1" data-testid={testId}>
      <p className="m-0 text-xs font-semibold text-muted">{label}</p>
      <pre className="m-0 max-h-48 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-[11px] text-text">
        {value}
      </pre>
      <Button variant="neutral" size={32} icon="copy" onClick={copy}>
        {t("mcp.expose.copy")}
      </Button>
    </div>
  );
}

export function McpExposePanel({ pid }: { pid: string }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [view, setView] = useState<RagExposeView | null>(null);
  const [port, setPort] = useState(8765);

  const load = () => {
    void studio.ragExpose(pid).then((data) => {
      if (data) {
        setView(data);
        setPort(data.expose.port || 8765);
      }
    });
  };

  useEffect(() => {
    load();
  }, [pid]);

  if (!view) return null;
  if (view.internalRagEnabled === false) {
    return (
      <div className="flex flex-col gap-4" data-testid="mcp-expose-panel">
        <Banner
          tone="neutral"
          icon="info"
          title={t("mcp.expose.rag.disabled.title")}
          sub={t("mcp.expose.rag.disabled.sub")}
        />
        <Button
          variant="primary"
          size={36}
          className="w-fit self-start"
          disabled={!!busy}
          onClick={() => void studio.ragEnable(pid).then(load)}
        >
          {t("mcp.expose.rag.disabled.enable")}
        </Button>
      </div>
    );
  }
  const expose = view.expose;
  const doctor = view.doctorCheck;

  const save = (patch: Record<string, unknown>) => {
    void studio.ragExposeUpdate(pid, patch).then((data) => {
      if (data) setView(data);
    });
  };

  const stdioSnippet = JSON.stringify(view.snippets.claudeCodeStdio, null, 2);
  const httpSnippet = JSON.stringify(view.snippets.claudeCodeHttp, null, 2);

  return (
    <div className="flex flex-col gap-4" data-testid="mcp-expose-panel">
      <Banner tone="neutral" icon="info" title={t("mcp.expose.intro.title")} sub={t("mcp.expose.intro.sub")} />
      <section className={cardClassName({ pad: true })}>
        <MotionFields
          enabled={expose.enabled}
          transport={expose.transport}
          port={port}
          tokenEnv={view.tokenEnv}
          tokenSet={view.tokenSet}
          tokenStored={view.tokenStored}
          busy={!!busy}
          onEnabled={(on) => save({ enabled: on })}
          onTransport={(tr) => save({ transport: tr })}
          onPort={(p) => setPort(p)}
          onPortBlur={() => save({ port })}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="neutral"
            size={32}
            disabled={!!busy || expose.transport !== "http"}
            onClick={() => save({ rotateToken: true })}
          >
            {t("mcp.expose.rotate")}
          </Button>
        </div>
        {view.rotatedToken ? (
          <p className="mt-2 text-xs text-you-ink" data-testid="mcp-expose-rotated">
            {t("mcp.expose.rotated.hint")}
          </p>
        ) : null}
      </section>
      {doctor ? (
        <section className={cardClassName({ pad: true })} data-testid="mcp-expose-doctor">
          <h3 className="m-0 text-sm font-bold text-text">{t("mcp.expose.doctor.title")}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
            <StatusChip tone={doctor.ok ? "ok" : "bad"}>
              {doctor.ok ? t("rag.doctor.ok") : t("rag.doctor.issue")}
            </StatusChip>
            <span>{doctor.detail}</span>
          </div>
        </section>
      ) : null}
      <CopyBlock label={t("mcp.expose.snippet.stdio")} value={stdioSnippet} testId="mcp-expose-snippet-stdio" />
      <CopyBlock label={t("mcp.expose.snippet.http")} value={httpSnippet} testId="mcp-expose-snippet-http" />
    </div>
  );
}

function MotionFields({
  enabled,
  transport,
  port,
  tokenEnv,
  tokenSet,
  tokenStored,
  busy,
  onEnabled,
  onTransport,
  onPort,
  onPortBlur,
}: {
  enabled: boolean;
  transport: "stdio" | "http";
  port: number;
  tokenEnv: string;
  tokenSet: boolean;
  tokenStored: boolean;
  busy: boolean;
  onEnabled: (on: boolean) => void;
  onTransport: (t: "stdio" | "http") => void;
  onPort: (n: number) => void;
  onPortBlur: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-center gap-2">
        <Toggle checked={enabled} label={t("mcp.expose.rag.overMcp")} disabled={busy} onCheckedChange={onEnabled} />
        <span className="text-[13px] font-semibold text-text">{t("mcp.expose.rag.overMcp")}</span>
      </label>
      <label className="flex max-w-xs flex-col gap-1">
        <span className="text-xs font-semibold text-muted">{t("mcp.expose.transport")}</span>
        <FieldSelect
          value={transport}
          disabled={busy}
          onChange={(e) => onTransport(e.target.value as "stdio" | "http")}
        >
          <option value="stdio">{t("mcp.expose.transport.stdio")}</option>
          <option value="http">{t("mcp.expose.transport.http")}</option>
        </FieldSelect>
      </label>
      {transport === "http" ? (
        <>
          <label className="flex max-w-xs flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("mcp.expose.port")}</span>
            <input
              type="number"
              className={inputClassName()}
              value={port}
              disabled={busy}
              onChange={(e) => onPort(Number(e.target.value) || 8765)}
              onBlur={onPortBlur}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">{t("mcp.expose.token.env")}</span>
            <code className="rounded bg-canvas px-1 font-mono text-xs">{tokenEnv || "—"}</code>
            <StatusChip tone={tokenSet ? "ok" : "you"}>
              {tokenSet ? t("mcp.expose.token.set") : t("mcp.expose.token.missing")}
            </StatusChip>
            {tokenStored ? <span className="text-xs text-faint">{t("mcp.expose.token.keychain")}</span> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
