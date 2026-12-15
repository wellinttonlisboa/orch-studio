import { useEffect, useState } from "react";
import { locale, t } from "../i18n/index.ts";
import { resolveStructuredError } from "../i18n/resolve-api-message.ts";
import { shortPath, updateTarget, updateView, type UpdateView } from "../../domain/update.ts";
import type { UpdateCheck } from "../../domain/project.ts";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";
import { Banner } from "../../shared/ui/ds/banner.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { IconButton } from "../../shared/ui/ds/icon-button.tsx";
import { StatusBadge } from "../../shared/ui/ds/status-badge.tsx";
import type { StatusTone } from "../../shared/ui/ds/tones.ts";
import { DialogFooter } from "../../shared/ui/ds/dialog.tsx";
import {
  updateMetaLabelClassName,
  updateMetaListClassName,
  updateMetaRowClassName,
  updateMetaValueClassName,
  updateNotesItemClassName,
  updateNotesListClassName,
  updateSectionLabelClassName,
  updateStateMarkClassName,
} from "../../shared/ui/ds/update-flow.tsx";
import { useChromeStore } from "../chrome-store.ts";
import { useSessionVersion } from "../context.tsx";
import { useUpdateCheck } from "../components/update.tsx";

const NOTES_SHOWN = 5;

const LOOK: Record<UpdateView, { tone: StatusTone; icon: DsIconName }> = {
  checking: { tone: "agent", icon: "spinner" },
  upToDate: { tone: "ok", icon: "check" },
  available: { tone: "agent", icon: "update" },
  changes: { tone: "agent", icon: "update" },
  error: { tone: "bad", icon: "alert" },
};

/** What the popover and the dialog share: the last check, a check on demand, and the way into the update dialog. */
export function useUpdateAbout() {
  const [check, recheck] = useUpdateCheck();
  const [checking, setChecking] = useState(false);
  const version = useSessionVersion();
  const openUpdate = useChromeStore((s) => s.openUpdate);

  const again = async () => {
    setChecking(true);
    try {
      await recheck(true);
    } finally {
      setChecking(false);
    }
  };

  // opened before the first answer arrived (or after it failed): ask now, so the panel never shows a guess
  useEffect(() => {
    if (!check) void again();
  }, []);

  const view = updateView(check, checking);
  return {
    check,
    view,
    checking,
    again,
    current: check?.current || version,
    target: updateTarget(check),
    install: () => openUpdate(),
  };
}
export type UpdateAbout = ReturnType<typeof useUpdateAbout>;

function stateTitle(view: UpdateView, target: string | null): string {
  if (view === "checking") return t("overlay.update.checkingTitle");
  if (view === "error") return t("overlay.update.checkFailed");
  if (view === "available") return t("overlay.update.newVersion", { v: target ?? "" });
  if (view === "changes") return t("overlay.update.changesAvailable");
  return t("overlay.update.upToDate");
}

const BADGE: Record<UpdateView, string> = {
  checking: "overlay.update.badge.checking",
  upToDate: "overlay.update.badge.upToDate",
  available: "overlay.update.badge.new",
  changes: "overlay.update.badge.changes",
  error: "overlay.update.badge.error",
};

function Origin({ check }: { check: UpdateCheck }) {
  const [copied, setCopied] = useState(false);
  const { kind, path, index } = check.source;
  const where = kind === "checkout" ? path : kind === "index" ? index : "";
  const copy = () => {
    void navigator.clipboard?.writeText(where).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <dd className={updateMetaValueClassName("flex-col items-stretch gap-0")}>
      <span>
        {kind === "checkout"
          ? t("overlay.update.source.checkout")
          : kind === "index"
            ? t("overlay.update.source.pypi")
            : t("overlay.update.source.local")}
      </span>
      {where && (
        <span className="flex min-w-0 items-center gap-1">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-faint" title={where}>
            {kind === "checkout" ? shortPath(where) : where}
          </span>
          <IconButton
            icon={copied ? "check" : "copy"}
            label={copied ? t("overlay.update.pathCopied") : t("overlay.update.copyPath")}
            onClick={copy}
          />
        </span>
      )}
    </dd>
  );
}

export function UpdateAboutBody({ about }: { about: UpdateAbout }) {
  const { check, view, current, target } = about;
  const look = LOOK[view];
  const notes = check?.available ? check.notes : [];
  // the title already says the check failed: the alert adds the reason, or that the source was out of reach
  const reason = check?.error ? resolveStructuredError(check.error) : "";
  const failure = reason && reason !== t("overlay.update.checkFailed") ? reason : t("overlay.update.offline");
  return (
    <div className="flex flex-col gap-4 text-text-2">
      <div className="flex items-center gap-3">
        <span className={updateStateMarkClassName(look.tone)}>
          <DsIcon name={look.icon} size={20} className={view === "checking" ? "animate-spin" : undefined} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-sm text-text">{stateTitle(view, target)}</b>
            <StatusBadge tone={look.tone}>{t(BADGE[view])}</StatusBadge>
          </div>
          <div className="mt-0.5 text-[12.5px] text-faint">
            {target
              ? t("overlay.update.versionTo", { from: current, to: target })
              : t("overlay.update.version", { v: current })}
          </div>
        </div>
      </div>

      {notes.length > 0 && (
        <section className="flex flex-col gap-2">
          <span className={updateSectionLabelClassName()}>{t("overlay.update.whatsNew")}</span>
          <ul className={updateNotesListClassName()}>
            {notes.slice(0, NOTES_SHOWN).map((n) => (
              <li key={n} className={updateNotesItemClassName()}>
                <span className="min-w-0 break-words">{n}</span>
              </li>
            ))}
            {notes.length > NOTES_SHOWN && (
              <li className="pl-[11px] text-[12.5px] text-faint">
                {t("ui.and.n.more.changes", { n: notes.length - NOTES_SHOWN })}
              </li>
            )}
          </ul>
        </section>
      )}

      {view === "error" && (
        <Banner tone="bad" icon="alert" className="min-h-0">
          <span className="break-words">{failure}</span>
        </Banner>
      )}

      {check && (
        <dl className={updateMetaListClassName()}>
          {check.ts > 0 && (
            <div className={updateMetaRowClassName()}>
              <dt className={updateMetaLabelClassName()}>{t("overlay.update.lastCheck")}</dt>
              <dd className={updateMetaValueClassName()}>
                {new Date(check.ts * 1000).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}
              </dd>
            </div>
          )}
          <div className={updateMetaRowClassName()}>
            <dt className={updateMetaLabelClassName()}>{t("overlay.update.autoCheck")}</dt>
            <dd className={updateMetaValueClassName()}>{t("overlay.update.autoCheckValue")}</dd>
          </div>
          <div className={updateMetaRowClassName("items-start")}>
            <dt className={updateMetaLabelClassName("pt-2.5")}>{t("overlay.update.origin")}</dt>
            <Origin check={check} />
          </div>
        </dl>
      )}
    </div>
  );
}

/** The footer: Check now (neutral outline) and, when something new is there, the primary update. */
export function UpdateAboutActions({ about, onInstall }: { about: UpdateAbout; onInstall?: () => void }) {
  const { view, checking, target } = about;
  const update = view === "available" || view === "changes";
  return (
    <DialogFooter>
      <Button variant="neutral" size={36} icon="refresh" disabled={checking} onClick={() => void about.again()}>
        {checking ? t("overlay.update.checking") : view === "error" ? t("ui.try.again") : t("overlay.update.checkNow")}
      </Button>
      {update && (
        <Button
          variant="primary"
          size={36}
          icon="update"
          onClick={() => {
            onInstall?.();
            about.install();
          }}
        >
          {target ? t("overlay.update.upgradeTo", { v: target }) : t("overlay.update.upgradeNow")}
        </Button>
      )}
    </DialogFooter>
  );
}
