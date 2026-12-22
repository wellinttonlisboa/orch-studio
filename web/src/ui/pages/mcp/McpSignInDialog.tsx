// Signing in to an MCP server. Orch Studio signs in itself when the service lets it (it registers as "Orch Studio",
// and the browser comes back to Orch's own loopback address); otherwise, or when the developer asks, Claude Code does
// (`claude mcp login`). Signing in on another computer gives a link to open there and asks for the address that
// browser ended on.
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { McpLogin, McpServer } from "../../../domain/mcp.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogField } from "../../../shared/ui/ds/dialog.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { inputClassName } from "../../../shared/ui/ds/input.tsx";
import { BrandIcon, DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { PLAIN } from "./AddMcpDialog.tsx";

type Step = "done" | "now" | "todo";
const POLL_MS = 1500;

function StepLine({ state, title, sub, extra }: { state: Step; title: string; sub?: string; extra?: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5" data-step={state}>
      <span className="grid w-5 flex-none place-items-center pt-0.5">
        {state === "done" ? (
          <DsIcon name="check" size={16} className="text-ok-ink" />
        ) : state === "now" ? (
          <DsIcon name="spinner" size={16} className="animate-spin text-[#a5b4fc] motion-reduce:animate-none" />
        ) : (
          <span className="size-2 rounded-full bg-line-2" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className={state === "now" ? "text-[13.5px] font-semibold text-text" : "text-[13.5px] text-muted"}>
          {title}
        </div>
        {sub && <div className="text-xs text-faint">{sub}</div>}
      </div>
      {extra}
    </div>
  );
}

export function McpSignInDialog({
  pid,
  server,
  logo,
  onClose,
}: {
  pid: string | null;
  server: McpServer;
  logo?: { icon?: string; iconData?: string };
  onClose: () => void;
}) {
  const studio = useStudio();
  const [login, setLogin] = useState<McpLogin | null>(null);
  const [other, setOther] = useState(false);
  const [address, setAddress] = useState("");
  const started = useRef(false);

  const [asking, setAsking] = useState(false);
  const start = (mode: "browser" | "link", via: "" | "claude" = "") => {
    setAsking(true);
    void studio
      .mcpLogin(pid, server.name, "", via ? { mode, via } : { mode })
      .then((l) => l && setLogin(l))
      .finally(() => setAsking(false));
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start("browser");
  }, []);

  const live = !!login && ["starting", "waiting", "checking"].includes(login.state);
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(
      () => void studio.mcpLogin(pid, server.name, "state").then((l) => l && setLogin(l)),
      POLL_MS,
    );
    return () => window.clearInterval(timer);
  }, [live, pid, server.name, studio]);

  const state = login?.state ?? "starting";
  const done = state === "done";
  const steps: [Step, Step, Step] = done
    ? ["done", "done", "done"]
    : state === "checking"
      ? ["done", "done", "now"]
      : state === "waiting"
        ? ["done", "now", "todo"]
        : ["now", "todo", "todo"];
  const cancel = () => {
    if (live) void studio.mcpLogin(pid, server.name, "cancel");
    onClose();
  };
  const link = login?.link ?? "";
  const orch = login?.by === "orch";

  return (
    <Dialog
      title={t("ui.mcp.signin.title", { name: server.name })}
      subtitle={server.address}
      icon={
        <BrandIcon
          name={server.name.split(":").at(-1) || server.name}
          slug={logo?.icon}
          image={logo?.iconData}
          size={32}
        />
      }
      size={480}
      onClose={cancel}
      footer={
        <>
          <IconButton
            icon="copy"
            size={32}
            label={t("ui.mcp.signin.copy")}
            disabled={!link}
            onClick={() => void navigator.clipboard?.writeText(link)}
          />
          {orch && !done && (
            <>
              <span className="text-xs text-faint">{t("ui.mcp.signin.trouble")}</span>
              <button
                type="button"
                className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-[#a5b4fc] hover:underline"
                onClick={() => start(login?.mode ?? "browser", "claude")}
              >
                {t("ui.mcp.signin.via.claude")}
              </button>
            </>
          )}
          <span className="flex-1" />
          {done ? (
            <Button variant="primary" size={36} onClick={onClose}>
              {t("ui.mcp.signin.ready")}
            </Button>
          ) : (
            <Button variant="ghost" size={36} onClick={cancel}>
              {t("ui.cancel")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3.5" data-testid="mcp-signin">
        <StepLine
          state={steps[0]}
          title={t("ui.mcp.signin.opened")}
          sub={orch ? t("ui.mcp.signin.as.orch") : undefined}
          extra={
            steps[0] === "done" && !done ? (
              link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[12.5px] text-muted no-underline hover:text-text"
                >
                  {t("ui.mcp.signin.open.again")}
                  <DsIcon name="ext" size={16} />
                </a>
              ) : (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12.5px] text-muted hover:text-text"
                  onClick={() => start("browser")}
                >
                  {t("ui.mcp.signin.open.again")}
                  <DsIcon name="ext" size={16} />
                </button>
              )
            ) : null
          }
        />
        <StepLine state={steps[1]} title={t("ui.mcp.signin.allow")} sub={t("ui.mcp.signin.allow.sub")} />
        <StepLine
          state={steps[2]}
          title={t(orch ? "ui.mcp.signin.back.orch" : "ui.mcp.signin.back")}
          sub={t(orch ? "ui.mcp.signin.back.orch.sub" : "ui.mcp.signin.back.sub")}
        />
        {orch && login?.redirect && !done && (
          <div className="flex items-center gap-2 rounded-[10px] border border-line bg-panel-2 px-2.5 py-2 text-xs text-faint">
            <DsIcon name="lock" size={16} />
            <span className="min-w-0 flex-1">
              {t("ui.mcp.signin.redirect")} <code className="break-all text-muted">{login.redirect}</code>
            </span>
          </div>
        )}
      </div>
      {done && (
        <Banner
          tone="ok"
          icon="check"
          title={t("ui.mcp.signin.done")}
          sub={
            server.tools.length
              ? t("ui.mcp.signin.done.tools", { n: server.tools.length })
              : t("ui.mcp.signin.done.sub")
          }
        />
      )}
      {(state === "failed" || state === "cancelled") && (
        <Banner
          tone="bad"
          icon="alert"
          title={t(state === "failed" ? "ui.mcp.signin.failed" : "ui.mcp.signin.cancelled")}
          sub={login?.error || t("ui.mcp.signin.failed.sub")}
          actions={
            <Button variant="neutral" size={32} icon="refresh" onClick={() => start(login?.mode ?? "browser")}>
              {t("ui.mcp.signin.retry")}
            </Button>
          }
        />
      )}
      {!done && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <button
            type="button"
            aria-expanded={other}
            className="inline-flex items-center gap-1.5 self-start border-0 bg-transparent p-0 text-[13px] font-semibold text-text"
            onClick={() => setOther(!other)}
          >
            <DsIcon name={other ? "chevdown" : "chev"} size={16} />
            {t("ui.mcp.signin.other")}
          </button>
          {other && (
            <>
              <p className="m-0 text-[12.5px] text-muted">{t("ui.mcp.signin.other.sub")}</p>
              {login?.mode === "link" && link ? (
                <>
                  <DialogField group label={t("ui.mcp.signin.link")}>
                    <div className="flex items-center gap-2">
                      <input
                        readOnly
                        className={inputClassName("font-mono text-xs")}
                        value={link}
                        aria-label={t("ui.mcp.signin.link")}
                      />
                      <IconButton
                        icon="copy"
                        size={32}
                        label={t("ui.mcp.signin.copy")}
                        onClick={() => void navigator.clipboard?.writeText(link)}
                      />
                    </div>
                  </DialogField>
                  <DialogField
                    group
                    label={t("ui.mcp.signin.paste")}
                    hint={
                      login?.hint === "again"
                        ? t("ui.mcp.signin.paste.again")
                        : login?.hint || t("ui.mcp.signin.paste.hint")
                    }
                  >
                    <div className="flex items-center gap-2">
                      <input
                        {...PLAIN}
                        className={inputClassName("font-mono text-xs")}
                        aria-label={t("ui.mcp.signin.paste")}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                      />
                      <Button
                        variant="primary"
                        size={36}
                        disabled={!/^https?:\/\//.test(address.trim())}
                        onClick={() =>
                          void studio
                            .mcpLogin(pid, server.name, "paste", { url: address.trim() })
                            .then((l) => l && setLogin(l))
                        }
                      >
                        {t("ui.mcp.signin.finish")}
                      </Button>
                    </div>
                  </DialogField>
                </>
              ) : (
                <Button
                  variant="neutral"
                  size={32}
                  className="self-start"
                  disabled={asking || login?.mode === "link"}
                  onClick={() => start("link")}
                >
                  {t(asking || login?.mode === "link" ? "ui.mcp.signin.getting.link" : "ui.mcp.signin.get.link")}
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
