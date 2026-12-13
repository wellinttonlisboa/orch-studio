import { useState } from "react";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { t as tr } from "../../i18n/index.ts";

const CMD = "orch doctor --fix";

export function DoctorTerminalHint() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-faint">
      <DsIcon name="term" size={14} className="text-muted" />
      <span>
        {tr("ou rode")} <code className="rounded-md border border-line-2 px-2 py-0.5 font-mono text-text-2">{CMD}</code>{" "}
        {tr("no terminal")}
      </span>
      <Button
        variant="ghost"
        size={32}
        icon={copied ? "check" : "copy"}
        onClick={() => {
          void navigator.clipboard?.writeText(CMD);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {tr("Copiar")}
      </Button>
    </div>
  );
}
