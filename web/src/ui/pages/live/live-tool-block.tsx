import { useState } from "react";
import { toolKind, type LiveEvent } from "../../../domain/live.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { href, Link } from "../../router/index.ts";
import { t as tr } from "../../i18n/index.ts";
import { KIND_ICON, KIND_LABEL } from "./live-shared.ts";

/** Ferramentas do agente agrupadas na transcrição (tela ao vivo e sessões). */
export function LiveToolBlock({
  events,
  pid,
  root,
  open,
  compact,
}: {
  events: LiveEvent[];
  pid: string;
  root: string;
  open: boolean;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const show = expanded || open || events.length <= 4 ? events : events.slice(-3);
  const hidden = events.length - show.length;
  const wrap = compact ? "pl-0" : "ml-[46px] border-l-2 border-line-2 pl-3";

  return (
    <div className={`flex flex-col gap-1 ${wrap}`}>
      {hidden > 0 && (
        <Button
          variant="ghost"
          size={32}
          className="h-auto justify-start px-0 py-0.5 text-xs text-faint"
          onClick={() => setExpanded(true)}
        >
          {tr("mais {n} ação(ões)", { n: hidden })}
        </Button>
      )}
      {show.map((e, i) => {
        if (e.event === "tool_error") {
          const text = String(e.text ?? "");
          const permission = /requires approval|permission|not allowed|denied/i.test(text);
          return (
            <div
              key={i}
              className="grid min-h-7 grid-cols-[28px_minmax(0,1fr)] items-start gap-2.5 text-[12.5px] text-text-2"
            >
              <span
                className="grid size-7 place-items-center rounded-lg border border-line bg-rail text-muted"
                style={{ color: permission ? undefined : "var(--bad-ink)" }}
              >
                <DsIcon name={permission ? "lock" : "alert"} size={14} />
              </span>
              <div className="min-w-0 pt-0.5">
                <div className="font-semibold text-text">{permission ? tr("Sem permissão") : tr("Falhou")}</div>
                <div className="text-faint">
                  {permission ? tr("o comando não está liberado para o agente; ele segue por outro caminho") : text}
                </div>
              </div>
            </div>
          );
        }
        const tool = String(e.tool ?? "");
        const kind = toolKind(tool);
        let detail = String(e.detail ?? "");
        if (root && detail.startsWith(root + "/")) detail = detail.slice(root.length + 1);
        const file = (kind === "read" || kind === "edit") && detail && !detail.includes(" ");
        return (
          <div key={i} className="grid min-h-7 grid-cols-[28px_minmax(0,1fr)] items-start gap-2.5 text-[12.5px]">
            <span className="grid size-7 place-items-center rounded-lg border border-line bg-rail text-text-2">
              <DsIcon name={KIND_ICON[kind]} size={14} />
            </span>
            <div className="min-w-0 pt-0.5">
              <div className="font-semibold text-text">{tr(KIND_LABEL[kind])}</div>
              <div className="text-faint">
                {file ? (
                  <Link to={href.files(pid, detail)} className="font-mono text-text-2 hover:underline">
                    {detail}
                  </Link>
                ) : (
                  <span className="font-mono">{detail || tool}</span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
