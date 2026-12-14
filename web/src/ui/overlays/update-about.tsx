import { locale, t } from "../i18n/index.ts";
import { resolveStructuredError } from "../i18n/resolve-api-message.ts";
import { useState } from "react";
import type { UpdateCheck } from "../../domain/project.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { Button } from "../../shared/ui/ds/button.tsx";
import { StatusChip } from "../../shared/ui/ds/status-chip.tsx";
import { useUpdateCheck, UpdateDialog } from "../components/update.tsx";
import { useProjects, useSessionVersion } from "../context.tsx";

export function UpdateAboutPanel({ onInstall }: { onInstall?: () => void }) {
  const [check, recheck] = useUpdateCheck();
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const projects = useProjects();
  const version = useSessionVersion();

  const again = async () => {
    setChecking(true);
    try {
      await recheck(true);
    } finally {
      setChecking(false);
    }
  };

  if (installing && check) {
    return <UpdateDialog check={check} projects={projects} onClose={() => setInstalling(false)} />;
  }

  const current = check?.current || version;
  const target = check?.latest && check.latest !== check.current ? check.latest : null;
  const from = formatSource(check);

  return (
    <div className="flex flex-col gap-3 p-1 text-text-2">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl border border-line-2 bg-raised text-text-2">
          <DsIcon name="update" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block text-sm text-text">
            {target
              ? t("overlay.update.newVersion", { v: target })
              : check?.error
                ? t("overlay.update.checkFailed")
                : check?.available
                  ? t("overlay.update.changesAvailable")
                  : t("overlay.update.upToDate")}
          </b>
          <span className="font-mono text-xs text-faint">
            {t("overlay.update.youAreOn", { v: current })}
            {check?.error ? ` · ${resolveStructuredError(check.error)}` : ""}
          </span>
        </div>
        {check?.available && target ? (
          <StatusChip tone="agent" noBar>
            {t("overlay.update.badge.new")}
          </StatusChip>
        ) : check?.error ? (
          <StatusChip tone="bad" noBar>
            {t("overlay.update.badge.error")}
          </StatusChip>
        ) : null}
      </div>

      {check?.available && check.notes.length > 0 && (
        <div className="rounded-xl border border-line bg-panel px-3.5 py-2">
          <p className="mb-1 text-xs font-semibold tracking-wide text-faint uppercase">
            {t("overlay.update.whatsNew")}
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {check.notes.slice(0, 5).map((n) => (
              <li key={n} className="flex min-h-7 min-w-0 items-start gap-2 text-[13px] leading-snug">
                <DsIcon name="check" size={14} className="mt-[3px] shrink-0 text-ok-ink" />
                <span className="min-w-0 break-words">{n}</span>
              </li>
            ))}
            {check.notes.length > 5 && (
              <li className="min-h-7 pl-[22px] text-[12.5px] leading-snug text-faint">
                {t("ui.and.n.more.changes", { n: check.notes.length - 5 })}
              </li>
            )}
          </ul>
        </div>
      )}

      {check && check.ts > 0 && (
        <p className="text-[12.5px] leading-snug text-faint">
          {t("overlay.update.lastCheck", {
            when: new Date(check.ts * 1000).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }),
            from,
          })}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="neutral" size={36} icon="refresh" disabled={checking} onClick={() => void again()}>
          {checking ? t("overlay.update.checking") : t("overlay.update.checkNow")}
        </Button>
        {check?.available && (
          <Button
            variant="primary"
            size={36}
            icon="update"
            onClick={() => {
              onInstall?.();
              setInstalling(true);
            }}
          >
            {target ? t("overlay.update.upgradeTo", { v: target }) : t("overlay.update.upgradeNow")}
          </Button>
        )}
      </div>
    </div>
  );
}

function formatSource(check: UpdateCheck | null): string {
  if (!check) return "";
  if (check.source.kind === "checkout") return t("overlay.update.source.checkout", { path: check.source.path });
  if (check.source.kind === "index") return t("overlay.update.source.pypi", { index: check.source.index });
  return t("overlay.update.source.local");
}
